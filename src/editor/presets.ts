export type Vec3 = { x: number; y: number; z: number }

export type Keyframe = {
  /** milliseconds the camera stays parked on this keyframe */
  hold: number
  position: Vec3
  rotation: Vec3
}

export type Easing = 'linear' | 'easeInOut' | 'easeOut' | 'easeIn'

export type ShotPreset = {
  id: string
  name: string
  description: string
  category: CategoryId
  /** default duration in milliseconds */
  duration: number
  from: Keyframe
  to: Keyframe
  easing: Easing
}

/** A shot placed on the timeline. */
export type Shot = ShotPreset & {
  uid: string
  offset: number
  fadeIn: number
  fadeOut: number
  /** interactive offset applied to both keyframes */
  delta: Vec3
}

export type CategoryId =
  | 'closeups'
  | 'reveals'
  | 'pans'
  | 'orbits'
  | 'punches'
  | 'statics'

export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'closeups', label: 'Close-ups' },
  { id: 'reveals', label: 'Reveals' },
  { id: 'pans', label: 'Pans' },
  { id: 'orbits', label: 'Orbits' },
  { id: 'punches', label: 'Punches' },
  { id: 'statics', label: 'Statics' },
]

const D = Math.PI / 180

type Raw = {
  n: string
  d: string
  ms: number
  f: [number, number, number]
  fr: [number, number, number]
  t: [number, number, number]
  tr: [number, number, number]
  e?: Easing
  hold?: [number, number]
}

function build(category: CategoryId, rows: Raw[]): ShotPreset[] {
  return rows.map((r) => ({
    id: `${category}-${slug(r.n)}`,
    name: r.n,
    description: r.d,
    category,
    duration: r.ms,
    easing: r.e ?? 'linear',
    from: {
      hold: r.hold?.[0] ?? 0,
      position: { x: r.f[0], y: r.f[1], z: r.f[2] },
      rotation: { x: r.fr[0] * D, y: r.fr[1] * D, z: r.fr[2] * D },
    },
    to: {
      hold: r.hold?.[1] ?? 0,
      position: { x: r.t[0], y: r.t[1], z: r.t[2] },
      rotation: { x: r.tr[0] * D, y: r.tr[1] * D, z: r.tr[2] * D },
    },
  }))
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

const closeups = build('closeups', [
  { n: 'Close up 1', d: 'Subtle close-up on top', ms: 3000, f: [-0.043, 0.249, 0.85], fr: [0, 0, 8.6], t: [0.113, 0.215, 0.85], tr: [0, 0, 8.6] },
  { n: 'Close up 2', d: 'Tilted close-up on a side', ms: 3000, f: [-0.516, 0.06, 1.007], fr: [0, -20, 0], t: [-0.516, -0.06, 1.007], tr: [0, -20, 0] },
  { n: 'Close up 3', d: 'Subtle motion at corner', ms: 3000, f: [-0.312, 0.14, 1.042], fr: [0, -0.4, 0], t: [-0.265, 0.05, 1.055], tr: [0, -3, 0] },
  { n: 'Close up 4', d: 'Very subtle motion at center', ms: 2000, f: [-0.165, -0.008, 0.634], fr: [0, -19.66, 0], t: [-0.17, -0.002, 0.63], tr: [0, -18.07, 0] },
  { n: 'Close up 5', d: 'Top to bottom at center', ms: 4000, f: [0, 0.141, 0.479], fr: [16.39, 0, 0], t: [0, -0.146, 0.564], tr: [16.39, 0, 0] },
  { n: 'Close up 6', d: 'Extreme tilt close-up on top', ms: 8000, f: [0.074, 0.125, 0.365], fr: [28.2, 39.36, 58.39], t: [0.109, -0.032, 0.527], tr: [28.2, 39.36, 58.39] },
  { n: 'Close up 7', d: 'Zoomed-in close-up on a side', ms: 3000, f: [-0.375, 0.256, 0.79], fr: [6.91, -26.39, 3.09], t: [-0.375, 0.087, 0.809], tr: [6.91, -26.39, 3.09] },
  { n: 'Close up 8', d: 'Extreme top to bottom tilt', ms: 8000, f: [-0.19, -0.022, 0.57], fr: [16.13, -47.19, -68.47], t: [0.153, -0.061, 0.619], tr: [16.13, -47.19, -68.47] },
  { n: 'Close up 9', d: 'Extreme tilt close-up on bottom', ms: 8000, f: [-0.329, -0.012, 0.561], fr: [29.52, 34.89, 56.37], t: [-0.229, -0.162, 0.687], tr: [29.52, 34.89, 56.37] },
  { n: 'Close up 10', d: 'Subtle rotation at center', ms: 4000, f: [-0.269, 0.067, 0.821], fr: [-14.42, -16.02, -4.06], t: [-0.127, 0.041, 0.937], tr: [-8.09, -8.95, -1.27] },
  { n: 'Close up 11', d: 'Very subtle motion at center', ms: 3000, f: [0.077, -0.032, 0.655], fr: [12.32, 15.25, -2.3], t: [0.077, -0.058, 0.651], tr: [10.91, 15.3, -1.93] },
  { n: 'Close up 12', d: 'Subtle rotation around center', ms: 2000, f: [-0.01, 0.102, 0.77], fr: [-1.69, -31.17, -1.19], t: [-0.023, 0.028, 0.857], tr: [-1.59, -26.83, -1.14] },
  { n: 'Close up 13', d: 'Top to bottom at a side', ms: 2000, f: [-0.731, 0.326, 0.194], fr: [16.39, 0, 0], t: [-0.731, 0.078, 0.267], tr: [16.39, 0, 0] },
  { n: 'Close up 14', d: 'Extreme tilt at a side', ms: 2500, f: [0.2, 0.392, 0.009], fr: [3.17, -31.04, -23.41], t: [0.242, 0.301, 0.014], tr: [3.17, -31.04, -23.41] },
  { n: 'Close up 15', d: 'Vertical motion at corner', ms: 3000, f: [0.605, 0.242, 0.733], fr: [28.61, 23.92, -6.78], t: [0.577, 0.148, 0.77], tr: [28.61, 23.92, -6.78] },
  { n: 'Close up 16', d: 'Horizontal motion at corner', ms: 1500, f: [0.222, 0.112, 0.515], fr: [19.72, -21.78, 7.58], t: [0.26, 0.104, 0.524], tr: [18.88, -20.2, 6.74] },
])

const reveals = build('reveals', [
  { n: 'Reveal 1', d: 'Complete reveal from center', ms: 4000, f: [0, 0, 0.9], fr: [0, 0, 0], t: [0, 0, 1.05], tr: [0, 0, 0] },
  { n: 'Reveal 2', d: 'Rotated reveal from top', ms: 5000, f: [0.016, 0.125, 0.72], fr: [0, 0, -11], t: [0.038, 0.023, 0.96], tr: [0, 0, -5] },
  { n: 'Reveal 3', d: 'Reveal to focus on center', ms: 1000, f: [0, 0, 1.3], fr: [0, 0, 0], t: [0, 0, 0.87], tr: [0, 0, 0] },
  { n: 'Reveal 4', d: 'Subtle downwards motion', ms: 2000, f: [0, -0.0312, 1.15], fr: [0, 0, 0], t: [0, -0.073, 1.15], tr: [0.61, 0, 0] },
  { n: 'Reveal 5', d: 'Signature oblique reveal', ms: 2000, f: [0, 0.1, 1.2], fr: [0, 0, 0], t: [0, 0.113, 1.094], tr: [8, 0, 0] },
  { n: 'Reveal 6', d: 'Bottom tilt to complete reveal', ms: 5000, f: [0, -0.309, 1.159], fr: [-14, 0, 0], t: [0, 0, 0.9], tr: [0, 0, 0] },
  { n: 'Reveal 7', d: 'Rotated focus at top to reveal', ms: 5000, f: [0.039, 0.135, 0.562], fr: [30.09, 5.75, -3.32], t: [0.079, -0.048, 1], tr: [8.78, 6.7, -1.03] },
  { n: 'Reveal 8', d: 'Tilted plane uplifted', ms: 2000, f: [0, 0.08, 1.222], fr: [15.47, 0, 0], t: [0, -0.034, 1.109], tr: [6, 0, 0] },
  { n: 'Reveal 9', d: 'Deep dolly out to full frame', ms: 3000, f: [0.06, 0.02, 0.42], fr: [12, -22, 4], t: [0, 0, 1.3], tr: [0, 0, 0], e: 'easeOut' },
  { n: 'Reveal 10', d: 'Corner unfold to straight on', ms: 3500, f: [-0.62, 0.28, 0.52], fr: [24, -28, -18], t: [0, 0, 1.26], tr: [0, 0, 0], e: 'easeInOut' },
  { n: 'Reveal 11', d: 'Rise from below the fold', ms: 2500, f: [0, -0.42, 0.96], fr: [-22, 0, 0], t: [0, -0.02, 1.18], tr: [-2, 0, 0], e: 'easeOut' },
  { n: 'Reveal 12', d: 'Swing in from the right', ms: 3000, f: [0.58, 0.04, 0.74], fr: [4, 30, 6], t: [0.02, 0, 1.22], tr: [0, 2, 0], e: 'easeInOut' },
])

const pans = build('pans', [
  { n: 'Pan 1', d: 'Top-left to bottom-right', ms: 10000, f: [-0.358, 0.057, 0.871], fr: [5.8, 0, -11.6], t: [0.241, 0.018, 0.887], tr: [5.8, 0, -11.6] },
  { n: 'Pan 2', d: 'Center to a corner', ms: 2000, f: [0, 0, 0.87], fr: [0, 0, 0], t: [-0.32, 0.18, 0.78], tr: [0, 0, 0] },
  { n: 'Pan 3', d: 'Rotate from left to right', ms: 4000, f: [-0.479, -0.005, 1.288], fr: [3.6, -10.2, 0], t: [-0.032, -0.005, 1.189], tr: [3.6, -4.2, 0] },
  { n: 'Pan 4', d: 'Top to bottom at center', ms: 5500, f: [-0.015, 0.07, 0.728], fr: [6.6, 15.4, -0.79], t: [-0.01, -0.19, 0.726], tr: [6.6, 15.4, -0.79] },
  { n: 'Pan 5', d: 'Left to right rotating pan', ms: 3000, f: [0.035, -0.039, 0.925], fr: [12.27, 20.27, -4.31], t: [0.296, -0.002, 0.967], tr: [20.99, 19.25, -7.21] },
  { n: 'Pan 6', d: 'Left to right at bottom', ms: 5000, f: [-0.225, -0.159, 0.869], fr: [-0.74, -16.76, -1.24], t: [0.37, -0.192, 0.946], tr: [-3.29, -4.72, -1.3] },
  { n: 'Pan 7', d: 'Top to bottom on side', ms: 3000, f: [-0.359, 0.24, 1.014], fr: [0, -11.31, 0], t: [-0.3217, -0.2143, 0.9239], tr: [0, 0, 0] },
  { n: 'Pan 8', d: 'Diagonal drift on a side', ms: 3000, f: [-0.493, 0.124, 0.593], fr: [20, 0, -8], t: [-0.243, -0.001, 0.813], tr: [17.87, -14.79, -8.28] },
  { n: 'Pan 9', d: 'Slow drift across the top', ms: 6000, f: [-0.44, 0.24, 0.94], fr: [10, -8, -4], t: [0.44, 0.24, 0.94], tr: [10, 8, 4] },
  { n: 'Pan 10', d: 'Rise from bottom-left', ms: 4500, f: [-0.4, -0.26, 0.72], fr: [-12, -14, -6], t: [-0.06, 0.16, 0.98], tr: [8, -4, -2], e: 'easeInOut' },
  { n: 'Pan 11', d: 'Push in while sliding right', ms: 4000, f: [-0.28, 0.02, 1.12], fr: [2, -12, 0], t: [0.22, 0.02, 0.66], tr: [2, 12, 0], e: 'easeInOut' },
  { n: 'Pan 12', d: 'Wide sweep bottom to top', ms: 7000, f: [0.18, -0.3, 0.84], fr: [-16, 12, 5], t: [-0.18, 0.3, 0.84], tr: [16, -12, -5] },
])

const orbits = build('orbits', [
  { n: 'Orbit 1', d: 'Quarter turn around the center', ms: 5000, f: [-0.42, 0.02, 0.9], fr: [0, -26, 0], t: [0.42, 0.02, 0.9], tr: [0, 26, 0], e: 'easeInOut' },
  { n: 'Orbit 2', d: 'Low orbit rising to eye level', ms: 6000, f: [-0.36, -0.24, 0.78], fr: [-18, -24, -6], t: [0.36, 0.1, 0.86], tr: [8, 22, 6], e: 'easeInOut' },
  { n: 'Orbit 3', d: 'Tight arc across the corner', ms: 3500, f: [0.34, 0.26, 0.6], fr: [22, 24, 9], t: [-0.1, 0.14, 0.72], tr: [14, -8, -3], e: 'easeInOut' },
  { n: 'Orbit 4', d: 'Overhead swing to a side', ms: 4500, f: [0, 0.38, 0.62], fr: [34, 0, 0], t: [-0.44, 0.06, 0.78], tr: [6, -30, -8], e: 'easeInOut' },
  { n: 'Orbit 5', d: 'Roll around the diagonal', ms: 5000, f: [-0.3, 0.2, 0.7], fr: [16, -18, -22], t: [0.3, -0.2, 0.7], tr: [-16, 18, 22], e: 'easeInOut' },
  { n: 'Orbit 6', d: 'Half arc with a slow pull back', ms: 6500, f: [0.5, -0.08, 0.56], fr: [-6, 32, 10], t: [-0.24, 0.12, 1.06], tr: [10, -16, -5], e: 'easeInOut' },
])

const punches = build('punches', [
  { n: 'Punch 1', d: 'Snappy push into the center', ms: 700, f: [0, 0, 1.3], fr: [0, 0, 0], t: [0, 0, 0.82], tr: [0, 0, 0], e: 'easeOut' },
  { n: 'Punch 2', d: 'Quick snap to the top-left', ms: 800, f: [0, 0, 1.16], fr: [0, 0, 0], t: [-0.34, 0.2, 0.7], tr: [10, -14, -4], e: 'easeOut' },
  { n: 'Punch 3', d: 'Fast pull back to full view', ms: 900, f: [0.12, -0.06, 0.62], fr: [8, 16, 3], t: [0, 0, 1.32], tr: [0, 0, 0], e: 'easeOut' },
  { n: 'Punch 4', d: 'Whip tilt with a hold', ms: 1200, f: [-0.2, 0.16, 0.94], fr: [0, 0, -14], t: [0.06, -0.02, 1.14], tr: [4, 6, 2], e: 'easeOut', hold: [0, 400] },
])

const statics = build('statics', [
  { n: 'Static 1', d: 'Full view', ms: 1000, f: [0, 0, 1.3], fr: [0, 0, 0], t: [0, 0, 1.3], tr: [0, 0, 0] },
  { n: 'Static 2', d: 'Rotated by an angle', ms: 1000, f: [0, 0, 1.4], fr: [0, 0, -9], t: [0, 0, 1.4], tr: [0, 0, -9] },
  { n: 'Static 3', d: 'Tilted at corner', ms: 1000, f: [-0.688, 0.047, 0.576], fr: [23.71, -16.44, -17.32], t: [-0.688, 0.047, 0.576], tr: [23.71, -16.44, -17.32] },
  { n: 'Static 4', d: 'Tilted and focused at center', ms: 1000, f: [0, 0.049, 1.171], fr: [14.13, 0, 0], t: [0, 0.049, 1.171], tr: [14.13, 0, 0] },
  { n: 'Static 5', d: 'Angled from the left', ms: 1000, f: [-0.329, -0.051, 0.791], fr: [5.14, -26.91, 2.33], t: [-0.329, -0.051, 0.791], tr: [5.14, -26.91, 2.33] },
  { n: 'Static 6', d: 'Angled from the right', ms: 1000, f: [0.329, -0.051, 0.791], fr: [5.14, 26.91, -2.33], t: [0.329, -0.051, 0.791], tr: [5.14, 26.91, -2.33] },
  { n: 'Static 7', d: 'Hero shot from below', ms: 1000, f: [0, -0.2, 1.02], fr: [-18, 0, 0], t: [0, -0.2, 1.02], tr: [-18, 0, 0] },
  { n: 'Static 8', d: 'Isometric corner', ms: 1000, f: [-0.46, 0.3, 0.78], fr: [22, -22, -10], t: [-0.46, 0.3, 0.78], tr: [22, -22, -10] },
  { n: 'Static 9', d: 'Tight crop on the middle', ms: 1000, f: [0, 0, 0.6], fr: [0, 0, 0], t: [0, 0, 0.6], tr: [0, 0, 0] },
  { n: 'Static 10', d: 'Dutch angle wide', ms: 1000, f: [0, 0, 1.44], fr: [0, 0, 14], t: [0, 0, 1.44], tr: [0, 0, 14] },
])

export const SHOT_LIBRARY: Record<CategoryId, ShotPreset[]> = {
  closeups,
  reveals,
  pans,
  orbits,
  punches,
  statics,
}

export const ALL_PRESETS: ShotPreset[] = CATEGORIES.flatMap(
  (c) => SHOT_LIBRARY[c.id],
)

export const PRESET_COUNT = ALL_PRESETS.length
