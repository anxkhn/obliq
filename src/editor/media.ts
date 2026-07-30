import type { MediaClip } from './store'
import { uid } from './store'

export type LoadedMedia = {
  clip: MediaClip
  element: HTMLImageElement | HTMLVideoElement
  aspect: number
}

const registry = new Map<string, LoadedMedia>()

export const IMAGE_DEFAULT_DURATION = 4000

export function getLoaded(uidKey: string) {
  return registry.get(uidKey) ?? null
}

export function allLoaded() {
  return [...registry.values()]
}

export function forget(uidKey: string) {
  const m = registry.get(uidKey)
  if (!m) return
  if (m.element instanceof HTMLVideoElement) {
    m.element.pause()
    m.element.removeAttribute('src')
    m.element.load()
  }
  URL.revokeObjectURL(m.clip.url)
  registry.delete(uidKey)
}

export function kindOf(type: string): 'image' | 'video' | null {
  if (type.startsWith('image/')) return 'image'
  if (type.startsWith('video/')) return 'video'
  return null
}

export async function loadFile(file: File): Promise<MediaClip> {
  const kind = kindOf(file.type)
  if (!kind) throw new Error(`Unsupported file type: ${file.type || 'unknown'}`)
  const url = URL.createObjectURL(file)
  return loadUrl(url, kind, file.name)
}

export async function loadUrl(
  url: string,
  kind: 'image' | 'video',
  name: string,
): Promise<MediaClip> {
  if (kind === 'image') {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    await new Promise<void>((res, rej) => {
      img.onload = () => res()
      img.onerror = () => rej(new Error('Could not load the image'))
      img.src = url
    })
    const clip: MediaClip = {
      uid: uid(),
      kind: 'image',
      name,
      url,
      width: img.naturalWidth,
      height: img.naturalHeight,
      duration: IMAGE_DEFAULT_DURATION,
      trimStart: 0,
      sourceDuration: IMAGE_DEFAULT_DURATION,
    }
    registry.set(clip.uid, {
      clip,
      element: img,
      aspect: img.naturalWidth / Math.max(1, img.naturalHeight),
    })
    return clip
  }

  const video = document.createElement('video')
  video.crossOrigin = 'anonymous'
  video.playsInline = true
  video.muted = true
  video.preload = 'auto'
  video.loop = false

  await new Promise<void>((res, rej) => {
    const done = () => {
      cleanup()
      res()
    }
    const fail = () => {
      cleanup()
      rej(new Error('Could not load the video'))
    }
    const cleanup = () => {
      video.removeEventListener('loadeddata', done)
      video.removeEventListener('error', fail)
    }
    video.addEventListener('loadeddata', done)
    video.addEventListener('error', fail)
    video.src = url
    video.load()
  })

  // Some containers report Infinity until a seek forces a duration probe.
  let duration = video.duration
  if (!isFinite(duration) || duration === 0) {
    duration = await probeDuration(video)
  }

  const clip: MediaClip = {
    uid: uid(),
    kind: 'video',
    name,
    url,
    width: video.videoWidth,
    height: video.videoHeight,
    duration: Math.max(100, Math.round(duration * 1000)),
    trimStart: 0,
    sourceDuration: Math.max(100, Math.round(duration * 1000)),
  }
  registry.set(clip.uid, {
    clip,
    element: video,
    aspect: video.videoWidth / Math.max(1, video.videoHeight),
  })
  return clip
}

function probeDuration(video: HTMLVideoElement): Promise<number> {
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('timeupdate', onSeeked)
      const d = video.duration
      video.currentTime = 0
      resolve(isFinite(d) && d > 0 ? d : 5)
    }
    video.addEventListener('timeupdate', onSeeked)
    video.currentTime = 1e6
    setTimeout(() => {
      video.removeEventListener('timeupdate', onSeeked)
      resolve(isFinite(video.duration) && video.duration > 0 ? video.duration : 5)
    }, 1500)
  })
}

/** Seek a video element and resolve once the frame is actually decoded. */
export function seekVideo(video: HTMLVideoElement, seconds: number) {
  return new Promise<void>((resolve) => {
    const clamped = Math.max(
      0,
      Math.min(seconds, Math.max(0, (video.duration || 0) - 0.001)),
    )
    if (Math.abs(video.currentTime - clamped) < 0.001 && video.readyState >= 2) {
      resolve()
      return
    }
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      video.removeEventListener('seeked', done)
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(done, 800)
    video.addEventListener('seeked', done)
    video.currentTime = clamped
  })
}

export async function startScreenRecording(): Promise<MediaBlobResult> {
  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 60 },
    audio: false,
  })
  const mimeType = pickRecorderMime()
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const chunks: Blob[] = []
  recorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data)
  }

  const finished = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      resolve(new Blob(chunks, { type: mimeType || 'video/webm' }))
    }
  })

  stream.getVideoTracks()[0].addEventListener('ended', () => {
    if (recorder.state !== 'inactive') recorder.stop()
  })

  recorder.start(200)

  return {
    stop: () => {
      if (recorder.state !== 'inactive') recorder.stop()
      return finished
    },
    finished,
  }
}

export type MediaBlobResult = {
  stop: () => Promise<Blob>
  finished: Promise<Blob>
}

function pickRecorderMime() {
  const candidates = [
    'video/mp4;codecs=avc1',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ]
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c
  }
  return ''
}
