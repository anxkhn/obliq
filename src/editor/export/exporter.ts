import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
} from 'mediabunny'
import type { Engine } from '../engine/Engine'
import { getLoaded } from '../media'
import { mediaAt, projectDuration, type Project } from '../store'
import { getDecodedMusic } from '../audio'

export type ImageFormat = 'png' | 'jpg'
export type VideoFormat = 'mp4' | 'webm'

export type ExportProgress = (fraction: number, label: string) => void

const MAX_DIM = 3840

/* -------------------------------------------------------------------------- */

function clampSize(w: number, h: number) {
  const scale = Math.min(1, MAX_DIM / Math.max(w, h))
  // Encoders universally want even dimensions.
  const cw = Math.max(2, Math.round((w * scale) / 2) * 2)
  const ch = Math.max(2, Math.round((h * scale) / 2) * 2)
  return { w: cw, h: ch }
}

/**
 * Renders one frame at full output resolution. The engine canvas is resized
 * for the duration of the export and restored by the caller.
 */
async function renderAt(engine: Engine, project: Project, timeMs: number) {
  const at = mediaAt(project, timeMs)
  if (at) {
    const loaded = getLoaded(at.clip.uid)
    if (loaded) {
      engine.setActiveMedia({
        uid: at.clip.uid,
        kind: at.clip.kind,
        aspect: loaded.aspect,
        element: loaded.element,
      })
      if (loaded.element instanceof HTMLVideoElement) {
        await seekExact(loaded.element, (at.clip.trimStart + at.local) / 1000)
      }
    }
  } else {
    engine.setActiveMedia(null)
  }
  engine.apply(project)
  engine.renderFrame(project, timeMs)
}

function seekExact(video: HTMLVideoElement, seconds: number) {
  return new Promise<void>((resolve) => {
    const dur = isFinite(video.duration) ? video.duration : seconds + 1
    const t = Math.max(0, Math.min(seconds, Math.max(0, dur - 0.02)))
    if (!video.paused) video.pause()
    if (Math.abs(video.currentTime - t) < 0.0005 && video.readyState >= 2) {
      resolve()
      return
    }
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      video.removeEventListener('seeked', done)
      // Give the decoder a beat to publish the frame to the texture.
      requestAnimationFrame(() => resolve())
    }
    const timer = setTimeout(done, 1200)
    video.addEventListener('seeked', done)
    video.currentTime = t
  })
}

/* -------------------------------------------------------------------------- */

export async function exportImage(
  engine: Engine,
  project: Project,
  timeMs: number,
  format: ImageFormat,
  quality = 0.95,
): Promise<Blob> {
  const prev = engine.getSize()
  const { w, h } = clampSize(project.canvas.width, project.canvas.height)
  engine.locked = true
  engine.setSize(w, h, 1)
  try {
    await renderAt(engine, project, timeMs)
    // A second pass guarantees late-arriving textures made it in.
    await renderAt(engine, project, timeMs)
    const canvas = engine.renderer.domElement as HTMLCanvasElement
    const copy = copyCanvas(canvas, w, h, format === 'jpg')
    return await new Promise<Blob>((resolve, reject) => {
      copy.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Could not encode image'))),
        format === 'png' ? 'image/png' : 'image/jpeg',
        quality,
      )
    })
  } finally {
    engine.setSize(prev.w, prev.h, Math.min(2, window.devicePixelRatio || 1))
    engine.locked = false
  }
}

function copyCanvas(
  src: HTMLCanvasElement,
  w: number,
  h: number,
  opaque: boolean,
) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  if (opaque) {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.drawImage(src, 0, 0, w, h)
  return c
}

/* -------------------------------------------------------------------------- */

export async function exportVideo(
  engine: Engine,
  project: Project,
  opts: {
    format: VideoFormat
    fps: number
    signal: AbortSignal
    onProgress: ExportProgress
  },
): Promise<Blob> {
  const { format, fps, signal, onProgress } = opts
  const duration = projectDuration(project)
  if (duration <= 0) throw new Error('Add something to the timeline first')

  const prev = engine.getSize()
  const { w, h } = clampSize(project.canvas.width, project.canvas.height)

  const target = new BufferTarget()
  const output = new Output({
    format: format === 'mp4' ? new Mp4OutputFormat() : new WebMOutputFormat(),
    target,
  })

  const videoCodec = await getFirstEncodableVideoCodec(
    format === 'mp4' ? ['avc', 'hevc', 'av1', 'vp9'] : ['vp9', 'vp8', 'av1'],
    { width: w, height: h },
  )
  if (!videoCodec) {
    throw new Error('This browser cannot encode video in the chosen format')
  }

  // A scratch 2D canvas decouples encoding from the live WebGPU surface.
  const scratch = document.createElement('canvas')
  scratch.width = w
  scratch.height = h
  const sctx = scratch.getContext('2d', { alpha: false })!

  const videoSource = new CanvasSource(scratch, {
    codec: videoCodec,
    bitrate: QUALITY_HIGH,
  })
  output.addVideoTrack(videoSource, { frameRate: fps })

  let audioSource: AudioBufferSource | null = null
  const music = getDecodedMusic()
  if (project.music && music) {
    try {
      const audioCodec = await getFirstEncodableAudioCodec(
        format === 'mp4' ? ['aac', 'opus'] : ['opus', 'vorbis'],
        { numberOfChannels: music.numberOfChannels, sampleRate: music.sampleRate },
      )
      if (audioCodec) {
        audioSource = new AudioBufferSource({
          codec: audioCodec,
          bitrate: QUALITY_HIGH,
        })
        output.addAudioTrack(audioSource)
      }
    } catch (err) {
      console.warn('[obliq] audio track skipped', err)
      audioSource = null
    }
  }

  engine.locked = true
  engine.setSize(w, h, 1)

  try {
    onProgress(0, 'Initializing render')
    await output.start()

    if (audioSource && music) {
      onProgress(0.01, 'Encoding audio')
      await audioSource.add(sliceAudio(music, project, duration))
      audioSource.close()
    }

    const frameCount = Math.max(1, Math.round((duration / 1000) * fps))
    const frameDur = 1 / fps

    for (let i = 0; i < frameCount; i++) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
      const t = (i / fps) * 1000
      await renderAt(engine, project, t)

      sctx.clearRect(0, 0, w, h)
      sctx.drawImage(engine.renderer.domElement as HTMLCanvasElement, 0, 0, w, h)

      await videoSource.add(i * frameDur, frameDur)

      if (i % 3 === 0 || i === frameCount - 1) {
        onProgress(
          Math.min(0.98, (i + 1) / frameCount),
          `Rendering the video · frame ${i + 1} of ${frameCount}`,
        )
        // Yield so the progress UI can paint.
        await new Promise((r) => setTimeout(r, 0))
      }
    }

    videoSource.close()
    onProgress(0.99, `Processing video as ${format.toUpperCase()}`)
    await output.finalize()

    const buffer = target.buffer
    if (!buffer) throw new Error('Encoding produced no output')
    onProgress(1, 'Done')
    return new Blob([buffer], {
      type: format === 'mp4' ? 'video/mp4' : 'video/webm',
    })
  } catch (err) {
    try {
      await output.cancel()
    } catch {
      /* already torn down */
    }
    throw err
  } finally {
    engine.setSize(prev.w, prev.h, Math.min(2, window.devicePixelRatio || 1))
    engine.locked = false
  }
}

/**
 * Trims/pads the decoded music to exactly cover the timeline, honouring the
 * music offset so the export matches what the preview plays.
 */
function sliceAudio(
  music: AudioBuffer,
  project: Project,
  durationMs: number,
): AudioBuffer {
  const sr = music.sampleRate
  const channels = music.numberOfChannels
  const total = Math.max(1, Math.round((durationMs / 1000) * sr))
  const offsetSamples = Math.round(((project.music?.offset ?? 0) / 1000) * sr)
  const gain = Math.max(0, Math.min(1, (project.music?.volume ?? 80) / 100))

  const AudioBufferCtor =
    typeof AudioBuffer !== 'undefined'
      ? AudioBuffer
      : (window as unknown as { AudioBuffer: typeof AudioBuffer }).AudioBuffer
  const out = new AudioBufferCtor({
    length: total,
    numberOfChannels: channels,
    sampleRate: sr,
  })

  for (let c = 0; c < channels; c++) {
    const src = music.getChannelData(c)
    const dst = out.getChannelData(c)
    for (let i = 0; i < total; i++) {
      const s = i - offsetSamples
      dst[i] = s >= 0 && s < src.length ? src[s] * gain : 0
    }
  }
  return out
}

/* -------------------------------------------------------------------------- */

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
