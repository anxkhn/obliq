let musicEl: HTMLAudioElement | null = null
let decoded: AudioBuffer | null = null

export function getMusicElement() {
  return musicEl
}

export function getDecodedMusic() {
  return decoded
}

export async function loadMusic(file: File) {
  disposeMusic()
  const url = URL.createObjectURL(file)
  const el = new Audio()
  el.src = url
  el.preload = 'auto'
  el.crossOrigin = 'anonymous'

  await new Promise<void>((res, rej) => {
    const ok = () => {
      cleanup()
      res()
    }
    const bad = () => {
      cleanup()
      rej(new Error('Could not load the audio file'))
    }
    const cleanup = () => {
      el.removeEventListener('loadedmetadata', ok)
      el.removeEventListener('error', bad)
    }
    el.addEventListener('loadedmetadata', ok)
    el.addEventListener('error', bad)
    el.load()
  })

  musicEl = el

  const buf = await file.arrayBuffer()
  const ctx = new OfflineAudioContext(1, 1, 44100)
  decoded = await ctx.decodeAudioData(buf.slice(0))

  return {
    name: file.name,
    url,
    duration: Math.round((decoded.duration || el.duration || 0) * 1000),
    volume: 80,
    offset: 0,
    beats: detectBeats(decoded),
  }
}

export function disposeMusic() {
  if (musicEl) {
    musicEl.pause()
    URL.revokeObjectURL(musicEl.src)
    musicEl.removeAttribute('src')
  }
  musicEl = null
  decoded = null
}

/**
 * Onset detection via spectral-flux-lite: computes a short-window energy
 * envelope, then keeps local peaks that stand well above a moving average.
 * Returns beat positions in milliseconds.
 */
export function detectBeats(buffer: AudioBuffer): number[] {
  const sr = buffer.sampleRate
  const data = buffer.getChannelData(0)
  const hop = Math.floor(sr / 100) // 10 ms resolution
  const frames = Math.floor(data.length / hop)
  if (frames < 8) return []

  const energy = new Float32Array(frames)
  for (let i = 0; i < frames; i++) {
    let sum = 0
    const start = i * hop
    const end = Math.min(data.length, start + hop)
    for (let j = start; j < end; j++) sum += data[j] * data[j]
    energy[i] = Math.sqrt(sum / Math.max(1, end - start))
  }

  // Positive-only difference emphasises attacks.
  const flux = new Float32Array(frames)
  for (let i = 1; i < frames; i++) {
    flux[i] = Math.max(0, energy[i] - energy[i - 1])
  }

  const win = 40 // 400 ms moving average
  const beats: number[] = []
  let lastBeat = -Infinity

  for (let i = 1; i < frames - 1; i++) {
    const from = Math.max(0, i - win)
    const to = Math.min(frames, i + win)
    let mean = 0
    for (let j = from; j < to; j++) mean += flux[j]
    mean /= to - from

    const isPeak = flux[i] > flux[i - 1] && flux[i] >= flux[i + 1]
    const time = (i * hop * 1000) / sr
    if (isPeak && flux[i] > mean * 1.7 && flux[i] > 0.0015) {
      if (time - lastBeat > 180) {
        beats.push(Math.round(time))
        lastBeat = time
      }
    }
  }
  return beats
}

export function nearestBeat(beats: number[], t: number, tolerance = 220) {
  let best = -1
  let dist = Infinity
  for (const b of beats) {
    const d = Math.abs(b - t)
    if (d < dist) {
      dist = d
      best = b
    }
  }
  return dist <= tolerance ? best : -1
}
