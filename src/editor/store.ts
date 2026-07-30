import { create } from 'zustand'
import type { Shot, ShotPreset, Vec3 } from './presets'
import { GRADIENTS } from './gradients'

export type MediaKind = 'image' | 'video'

export type MediaClip = {
  uid: string
  kind: MediaKind
  name: string
  url: string
  width: number
  height: number
  /** natural duration for video, chosen duration for image (ms) */
  duration: number
  /** ms trimmed from the head of the source */
  trimStart: number
  /** natural source duration in ms (video only) */
  sourceDuration: number
}

export type FrameStyle = 'standard' | 'browser' | 'none'

export type Music = {
  name: string
  url: string
  duration: number
  volume: number
  offset: number
  beats: number[]
}

export type Project = {
  media: MediaClip[]
  shots: Shot[]
  music: Music | null

  canvas: { width: number; height: number }

  frame: {
    style: FrameStyle
    cornerRadius: number
    borderWidth: number
    borderColor: string
    browserTheme: 'light' | 'dark'
    browserTitle: string
    browserUrl: string
  }

  background: {
    mode: 'color' | 'gradient' | 'image'
    color: string
    gradientId: string
    imageUrl: string | null
    imageSize: number
    imagePosition: [number, number]
    imageStrength: number
    blurStrength: number
    overlay: 'none' | 'noise' | 'dots'
    overlayStrength: number
  }

  shadow: {
    enabled: boolean
    color: string
    blur: number
    x: number
    y: number
    opacity: number
  }

  reflections: {
    enabled: boolean
    envId: string
    roughness: number
    reflectivity: number
    ambientLightStrength: number
    directLightStrength: number
    rotation: number
  }

  shake: { enabled: boolean; smoothness: number; strength: number }

  dof: { enabled: boolean; blurStrength: number; focalRadius: number }

  effects: {
    toneEnabled: boolean
    toneBrightness: number
    toneContrast: number
    toneHue: number
    toneSaturation: number
    vignetteEnabled: boolean
    vignetteBlur: number
    vignetteDarkness: number
    vignetteOpacity: number
    noiseEnabled: boolean
    noiseOpacity: number
    aberrationEnabled: boolean
    aberrationOffset: number
  }
}

export const DEFAULT_PROJECT: Project = {
  media: [],
  shots: [],
  music: null,
  canvas: { width: 1920, height: 1080 },
  frame: {
    style: 'standard',
    cornerRadius: 12,
    borderWidth: 0,
    borderColor: '#ffffff88',
    browserTheme: 'light',
    browserTitle: 'Obliq',
    browserUrl: 'obliq.app',
  },
  background: {
    mode: 'gradient',
    color: '#0a0a0c',
    gradientId: GRADIENTS[0].id,
    imageUrl: null,
    imageSize: 1,
    imagePosition: [0, 0],
    imageStrength: 100,
    blurStrength: 0,
    overlay: 'none',
    overlayStrength: 0,
  },
  shadow: {
    enabled: false,
    color: '#000000',
    blur: 10,
    x: 0,
    y: 2,
    opacity: 25,
  },
  reflections: {
    enabled: false,
    envId: 'studio',
    roughness: 5,
    reflectivity: 25,
    ambientLightStrength: 2,
    directLightStrength: 15,
    rotation: 20,
  },
  shake: { enabled: false, smoothness: 50, strength: 50 },
  dof: { enabled: false, blurStrength: 25, focalRadius: 2 },
  effects: {
    toneEnabled: false,
    toneBrightness: 0,
    toneContrast: 10,
    toneHue: 0,
    toneSaturation: 5,
    vignetteEnabled: false,
    vignetteBlur: 90,
    vignetteDarkness: 20,
    vignetteOpacity: 100,
    noiseEnabled: false,
    noiseOpacity: 10,
    aberrationEnabled: false,
    aberrationOffset: 10,
  },
}

export type Selection =
  | { type: 'shot'; uid: string }
  | { type: 'media'; uid: string }
  | null

export type Tab = 'design' | 'animations' | 'effects'

type Ui = {
  tab: Tab
  selection: Selection
  inspecting: boolean
  isPlaying: boolean
  currentTime: number
  zoom: number
  exportOpen: boolean
  exportProgress: number | null
  exportLabel: string
  toast: { id: number; text: string; kind: 'info' | 'error' } | null
  gpuBackend: 'webgpu' | 'webgl2' | 'unknown'
}

type Store = Ui & {
  project: Project
  past: Project[]
  future: Project[]

  // history-aware mutation
  commit: (recipe: (p: Project) => void, opts?: { merge?: string }) => void
  undo: () => void
  redo: () => void

  setTab: (t: Tab) => void
  select: (s: Selection, inspect?: boolean) => void
  setPlaying: (v: boolean) => void
  seek: (ms: number) => void
  setZoom: (z: number) => void
  setExportOpen: (v: boolean) => void
  setExportProgress: (p: number | null, label?: string) => void
  notify: (text: string, kind?: 'info' | 'error') => void
  setGpuBackend: (b: 'webgpu' | 'webgl2' | 'unknown') => void

  addShot: (preset: ShotPreset, index?: number) => void
  removeShot: (uid: string) => void
  duplicateShot: (uid: string) => void
  moveShot: (uid: string, toIndex: number) => void
  updateShot: (uid: string, patch: Partial<Shot>, merge?: string) => void
  flipShot: (uid: string, axis: 'x' | 'y') => void
  reverseShot: (uid: string) => void
  setShotDelta: (uid: string, delta: Vec3) => void

  addMedia: (clips: MediaClip[]) => void
  removeMedia: (uid: string) => void
  moveMedia: (uid: string, toIndex: number) => void
  updateMedia: (uid: string, patch: Partial<MediaClip>, merge?: string) => void

  splitAtPlayhead: () => void
}

const HISTORY_LIMIT = 100

let mergeKey: string | null = null
let mergeStamp = 0

export const uid = () => Math.random().toString(36).slice(2, 11)

function clone<T>(v: T): T {
  return structuredClone(v)
}

export const useStore = create<Store>()((set, get) => ({
  project: clone(DEFAULT_PROJECT),
  past: [],
  future: [],

  tab: 'design',
  selection: null,
  inspecting: false,
  isPlaying: false,
  currentTime: 0,
  zoom: 1,
  exportOpen: false,
  exportProgress: null,
  exportLabel: '',
  toast: null,
  gpuBackend: 'unknown',

  commit: (recipe, opts) => {
    const { project, past } = get()
    const next = clone(project)
    recipe(next)

    const now = performance.now()
    const canMerge =
      !!opts?.merge && mergeKey === opts.merge && now - mergeStamp < 900

    mergeKey = opts?.merge ?? null
    mergeStamp = now

    set({
      project: next,
      past: canMerge ? past : [...past, project].slice(-HISTORY_LIMIT),
      future: [],
    })
  },

  undo: () => {
    const { past, project, future } = get()
    if (!past.length) return
    mergeKey = null
    set({
      project: past[past.length - 1],
      past: past.slice(0, -1),
      future: [project, ...future].slice(0, HISTORY_LIMIT),
    })
  },

  redo: () => {
    const { future, project, past } = get()
    if (!future.length) return
    mergeKey = null
    set({
      project: future[0],
      future: future.slice(1),
      past: [...past, project].slice(-HISTORY_LIMIT),
    })
  },

  setTab: (tab) => set({ tab, inspecting: false }),
  select: (selection, inspect = true) =>
    set({ selection, inspecting: inspect && selection !== null }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  seek: (currentTime) => set({ currentTime: Math.max(0, currentTime) }),
  setZoom: (zoom) => set({ zoom: Math.min(8, Math.max(0.25, zoom)) }),
  setExportOpen: (exportOpen) => set({ exportOpen }),
  setExportProgress: (exportProgress, exportLabel = '') =>
    set({ exportProgress, exportLabel }),
  notify: (text, kind = 'info') =>
    set({ toast: { id: Date.now(), text, kind } }),
  setGpuBackend: (gpuBackend) => set({ gpuBackend }),

  addShot: (preset, index) => {
    const shot: Shot = {
      ...clone(preset),
      uid: uid(),
      offset: 0,
      fadeIn: 0,
      fadeOut: 0,
      delta: { x: 0, y: 0, z: 0 },
    }
    get().commit((p) => {
      const at = index ?? p.shots.length
      p.shots.splice(at, 0, shot)
      reflow(p)
    })
    set({ selection: { type: 'shot', uid: shot.uid }, inspecting: false })
  },

  removeShot: (id) => {
    get().commit((p) => {
      p.shots = p.shots.filter((s) => s.uid !== id)
      reflow(p)
    })
    if (get().selection?.uid === id) set({ selection: null, inspecting: false })
  },

  duplicateShot: (id) => {
    const newUid = uid()
    get().commit((p) => {
      const i = p.shots.findIndex((s) => s.uid === id)
      if (i < 0) return
      p.shots.splice(i + 1, 0, { ...clone(p.shots[i]), uid: newUid })
      reflow(p)
    })
    set({ selection: { type: 'shot', uid: newUid }, inspecting: true })
  },

  moveShot: (id, toIndex) =>
    get().commit((p) => {
      const i = p.shots.findIndex((s) => s.uid === id)
      if (i < 0) return
      const [it] = p.shots.splice(i, 1)
      p.shots.splice(Math.max(0, Math.min(p.shots.length, toIndex)), 0, it)
      reflow(p)
    }),

  updateShot: (id, patch, merge) =>
    get().commit((p) => {
      const s = p.shots.find((x) => x.uid === id)
      if (!s) return
      Object.assign(s, patch)
      reflow(p)
    }, merge ? { merge: `${merge}:${id}` } : undefined),

  flipShot: (id, axis) =>
    get().commit((p) => {
      const s = p.shots.find((x) => x.uid === id)
      if (!s) return
      for (const k of ['from', 'to'] as const) {
        const kf = s[k]
        if (axis === 'x') {
          kf.position.x *= -1
          kf.rotation.y *= -1
          kf.rotation.z *= -1
        } else {
          kf.position.y *= -1
          kf.rotation.x *= -1
          kf.rotation.z *= -1
        }
      }
    }),

  reverseShot: (id) =>
    get().commit((p) => {
      const s = p.shots.find((x) => x.uid === id)
      if (!s) return
      const from = s.from
      s.from = { ...s.to, hold: from.hold }
      s.to = { ...from, hold: s.to.hold }
    }),

  setShotDelta: (id, delta) =>
    get().commit(
      (p) => {
        const s = p.shots.find((x) => x.uid === id)
        if (s) s.delta = delta
      },
      { merge: `delta:${id}` },
    ),

  addMedia: (clips) => {
    get().commit((p) => {
      p.media.push(...clips)
      reflow(p)
    })
    const last = clips[clips.length - 1]
    if (last) {
      set({ selection: { type: 'media', uid: last.uid }, inspecting: false })
    }
  },

  removeMedia: (id) => {
    get().commit((p) => {
      p.media = p.media.filter((m) => m.uid !== id)
      reflow(p)
    })
    if (get().selection?.uid === id) set({ selection: null, inspecting: false })
  },

  moveMedia: (id, toIndex) =>
    get().commit((p) => {
      const i = p.media.findIndex((m) => m.uid === id)
      if (i < 0) return
      const [it] = p.media.splice(i, 1)
      p.media.splice(Math.max(0, Math.min(p.media.length, toIndex)), 0, it)
      reflow(p)
    }),

  updateMedia: (id, patch, merge) =>
    get().commit((p) => {
      const m = p.media.find((x) => x.uid === id)
      if (!m) return
      Object.assign(m, patch)
      reflow(p)
    }, merge ? { merge: `${merge}:${id}` } : undefined),

  splitAtPlayhead: () => {
    const t = get().currentTime
    const newUid = uid()
    get().commit((p) => {
      const i = p.shots.findIndex(
        (s) => t > s.offset + 40 && t < s.offset + s.duration - 40,
      )
      if (i < 0) return
      const s = p.shots[i]
      const local = t - s.offset
      const mid = keyframeAt(s, local / s.duration)
      const a: Shot = {
        ...clone(s),
        duration: local,
        to: { hold: 0, position: mid.position, rotation: mid.rotation },
        fadeOut: 0,
      }
      const b: Shot = {
        ...clone(s),
        uid: newUid,
        duration: s.duration - local,
        from: { hold: 0, position: mid.position, rotation: mid.rotation },
        fadeIn: 0,
      }
      p.shots.splice(i, 1, a, b)
      reflow(p)
    })
  },
}))

/** Recompute sequential offsets for both tracks. */
export function reflow(p: Project) {
  let t = 0
  for (const s of p.shots) {
    s.offset = t
    s.duration = Math.max(100, Math.round(s.duration))
    s.from.hold = Math.max(0, Math.min(s.from.hold, s.duration - 50))
    s.to.hold = Math.max(
      0,
      Math.min(s.to.hold, s.duration - s.from.hold - 50),
    )
    t += s.duration
  }
}

export function shotTrackDuration(p: Project) {
  return p.shots.reduce((a, s) => a + s.duration, 0)
}
export function mediaTrackDuration(p: Project) {
  return p.media.reduce((a, m) => a + m.duration, 0)
}
export function projectDuration(p: Project) {
  return Math.max(shotTrackDuration(p), mediaTrackDuration(p), 0)
}

export function easeFn(kind: string, t: number) {
  switch (kind) {
    case 'easeInOut':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
    case 'easeOut':
      return 1 - Math.pow(1 - t, 3)
    case 'easeIn':
      return t * t * t
    default:
      return t
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Interpolate a shot's camera at normalised progress (0..1), honouring holds. */
export function keyframeAt(shot: Shot, progress: number) {
  const dur = shot.duration
  const t = Math.max(0, Math.min(1, progress)) * dur
  const head = shot.from.hold
  const tail = shot.to.hold
  const span = Math.max(1, dur - head - tail)
  let k = (t - head) / span
  k = Math.max(0, Math.min(1, k))
  const eased = head > 0 || tail > 0 ? easeFn('easeInOut', k) : easeFn(shot.easing, k)
  const d = shot.delta
  return {
    position: {
      x: lerp(shot.from.position.x, shot.to.position.x, eased) + d.x,
      y: lerp(shot.from.position.y, shot.to.position.y, eased) + d.y,
      z: lerp(shot.from.position.z, shot.to.position.z, eased) + d.z,
    },
    rotation: {
      x: lerp(shot.from.rotation.x, shot.to.rotation.x, eased),
      y: lerp(shot.from.rotation.y, shot.to.rotation.y, eased),
      z: lerp(shot.from.rotation.z, shot.to.rotation.z, eased),
    },
  }
}

export const DEFAULT_CAMERA = {
  position: { x: 0, y: 0, z: 1.3 },
  rotation: { x: 0, y: 0, z: 0 },
  opacity: 1,
}

/** Resolve camera transform + opacity at an absolute timeline position. */
export function cameraAt(p: Project, timeMs: number) {
  if (!p.shots.length) return DEFAULT_CAMERA

  let shot = p.shots[0]
  for (const s of p.shots) {
    if (timeMs >= s.offset) shot = s
    else break
  }
  const last = p.shots[p.shots.length - 1]
  if (timeMs >= last.offset + last.duration) shot = last

  const local = Math.max(0, Math.min(shot.duration, timeMs - shot.offset))
  const kf = keyframeAt(shot, local / shot.duration)

  let opacity = 1
  if (shot.fadeIn > 0 && local < shot.fadeIn) opacity = local / shot.fadeIn
  if (shot.fadeOut > 0 && local > shot.duration - shot.fadeOut) {
    opacity = Math.min(
      opacity,
      Math.max(0, (shot.duration - local) / shot.fadeOut),
    )
  }
  return { ...kf, opacity }
}

/** Resolve which media clip is visible at an absolute timeline position. */
export function mediaAt(p: Project, timeMs: number) {
  if (!p.media.length) return null
  let acc = 0
  for (const m of p.media) {
    if (timeMs < acc + m.duration) {
      return { clip: m, local: timeMs - acc }
    }
    acc += m.duration
  }
  const last = p.media[p.media.length - 1]
  return { clip: last, local: last.duration }
}
