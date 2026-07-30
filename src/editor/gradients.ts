export type GradientStop = { color: string; at: number }

export type Gradient = {
  id: string
  name: string
  /** angle in degrees for linear gradients */
  angle: number
  stops: GradientStop[]
  /** optional soft colour blobs layered on top, in canvas UV space */
  blobs?: { color: string; x: number; y: number; r: number }[]
}

export const GRADIENTS: Gradient[] = [
  {
    id: 'aurora',
    name: 'Aurora',
    angle: 135,
    stops: [
      { color: '#1e0b3c', at: 0 },
      { color: '#3b1178', at: 0.55 },
      { color: '#0b1e3c', at: 1 },
    ],
    blobs: [
      { color: '#7c3aed', x: 0.28, y: 0.3, r: 0.62 },
      { color: '#06b6d4', x: 0.82, y: 0.78, r: 0.5 },
    ],
  },
  {
    id: 'sunset',
    name: 'Sunset',
    angle: 160,
    stops: [
      { color: '#3b0764', at: 0 },
      { color: '#9d174d', at: 0.6 },
      { color: '#f97316', at: 1 },
    ],
    blobs: [{ color: '#fb7185', x: 0.7, y: 0.25, r: 0.55 }],
  },
  {
    id: 'mesh-violet',
    name: 'Mesh Violet',
    angle: 90,
    stops: [
      { color: '#120a26', at: 0 },
      { color: '#241046', at: 1 },
    ],
    blobs: [
      { color: '#8b5cf6', x: 0.2, y: 0.75, r: 0.7 },
      { color: '#ec4899', x: 0.78, y: 0.22, r: 0.6 },
      { color: '#22d3ee', x: 0.55, y: 0.6, r: 0.4 },
    ],
  },
  {
    id: 'midnight',
    name: 'Midnight',
    angle: 180,
    stops: [
      { color: '#020617', at: 0 },
      { color: '#0f172a', at: 0.6 },
      { color: '#1e293b', at: 1 },
    ],
  },
  {
    id: 'candy',
    name: 'Candy',
    angle: 120,
    stops: [
      { color: '#fda4af', at: 0 },
      { color: '#a78bfa', at: 0.5 },
      { color: '#67e8f9', at: 1 },
    ],
  },
  {
    id: 'forest',
    name: 'Forest',
    angle: 145,
    stops: [
      { color: '#052e16', at: 0 },
      { color: '#065f46', at: 0.6 },
      { color: '#0f766e', at: 1 },
    ],
    blobs: [{ color: '#4ade80', x: 0.25, y: 0.3, r: 0.5 }],
  },
  {
    id: 'ember',
    name: 'Ember',
    angle: 200,
    stops: [
      { color: '#1c0701', at: 0 },
      { color: '#7c2d12', at: 0.65 },
      { color: '#f59e0b', at: 1 },
    ],
  },
  {
    id: 'ocean',
    name: 'Ocean',
    angle: 150,
    stops: [
      { color: '#082f49', at: 0 },
      { color: '#0369a1', at: 0.55 },
      { color: '#06b6d4', at: 1 },
    ],
  },
  {
    id: 'graphite',
    name: 'Graphite',
    angle: 135,
    stops: [
      { color: '#18181b', at: 0 },
      { color: '#3f3f46', at: 1 },
    ],
  },
  {
    id: 'peach',
    name: 'Peach',
    angle: 115,
    stops: [
      { color: '#fff1f2', at: 0 },
      { color: '#fecdd3', at: 0.5 },
      { color: '#fdba74', at: 1 },
    ],
  },
  {
    id: 'cyber',
    name: 'Cyber',
    angle: 45,
    stops: [
      { color: '#0b0417', at: 0 },
      { color: '#2e1065', at: 1 },
    ],
    blobs: [
      { color: '#d946ef', x: 0.15, y: 0.15, r: 0.55 },
      { color: '#22d3ee', x: 0.85, y: 0.85, r: 0.55 },
    ],
  },
  {
    id: 'linen',
    name: 'Linen',
    angle: 160,
    stops: [
      { color: '#fafaf9', at: 0 },
      { color: '#e7e5e4', at: 1 },
    ],
  },
  {
    id: 'ph-orange',
    name: 'Product Hunt',
    angle: 135,
    stops: [
      { color: '#431407', at: 0 },
      { color: '#da552f', at: 1 },
    ],
  },
  {
    id: 'indigo-night',
    name: 'Indigo Night',
    angle: 170,
    stops: [
      { color: '#0b1020', at: 0 },
      { color: '#1e1b4b', at: 0.7 },
      { color: '#312e81', at: 1 },
    ],
    blobs: [{ color: '#6366f1', x: 0.5, y: 0.85, r: 0.65 }],
  },
  {
    id: 'lime',
    name: 'Lime',
    angle: 130,
    stops: [
      { color: '#14532d', at: 0 },
      { color: '#65a30d', at: 0.6 },
      { color: '#bef264', at: 1 },
    ],
  },
  {
    id: 'slate-glow',
    name: 'Slate Glow',
    angle: 90,
    stops: [
      { color: '#0f0f14', at: 0 },
      { color: '#1c1c25', at: 1 },
    ],
    blobs: [{ color: '#94a3b8', x: 0.5, y: 1.05, r: 0.75 }],
  },
]

export function gradientCss(g: Gradient) {
  const base = `linear-gradient(${g.angle}deg, ${g.stops
    .map((s) => `${s.color} ${Math.round(s.at * 100)}%`)
    .join(', ')})`
  if (!g.blobs?.length) return base
  const blobs = g.blobs
    .map(
      (b) =>
        `radial-gradient(circle at ${b.x * 100}% ${b.y * 100}%, ${b.color}cc 0%, transparent ${Math.round(b.r * 100)}%)`,
    )
    .join(', ')
  return `${blobs}, ${base}`
}

export const CANVAS_PLATFORMS: Record<
  string,
  { width: number; height: number }
> = {
  'YouTube video': { width: 1920, height: 1080 },
  'Twitter Post': { width: 1200, height: 675 },
  'Product Hunt Gallery': { width: 2540, height: 1520 },
  'Instagram Post': { width: 1080, height: 1080 },
  'Instagram Reel': { width: 1080, height: 1920 },
  'Facebook Post': { width: 1200, height: 630 },
  'Facebook Story': { width: 1080, height: 1920 },
  'Dribbble Shot': { width: 1600, height: 1200 },
  'Appstore iPad': { width: 2048, height: 2732 },
  'Appstore iPhone': { width: 1284, height: 2778 },
}

export const ASPECT_RATIOS: Record<string, { w: number; h: number }> = {
  Wide: { w: 16, h: 9 },
  Standard: { w: 4, h: 3 },
  Square: { w: 1, h: 1 },
  Tall: { w: 3, h: 4 },
  Narrow: { w: 9, h: 16 },
}

export const RESOLUTIONS: Record<string, number> = {
  SD: 640,
  '720p': 1280,
  '1080p': 1920,
  '2k': 2560,
  '4k': 3840,
}

export const ENVIRONMENTS: {
  id: string
  name: string
  sky: string
  ground: string
  lights: { u: number; v: number; size: number; intensity: number }[]
}[] = [
  {
    id: 'studio',
    name: 'Photo Studio',
    sky: '#e8e8ef',
    ground: '#2a2a30',
    lights: [
      { u: 0.25, v: 0.3, size: 0.22, intensity: 3.2 },
      { u: 0.72, v: 0.36, size: 0.16, intensity: 2.1 },
    ],
  },
  {
    id: 'small-room',
    name: 'Small Room',
    sky: '#b9bcc6',
    ground: '#1b1b21',
    lights: [{ u: 0.5, v: 0.18, size: 0.3, intensity: 2.4 }],
  },
  {
    id: 'veranda',
    name: 'Veranda',
    sky: '#cfe3f2',
    ground: '#3a3128',
    lights: [
      { u: 0.15, v: 0.42, size: 0.28, intensity: 2.8 },
      { u: 0.88, v: 0.5, size: 0.2, intensity: 1.4 },
    ],
  },
  {
    id: 'park',
    name: 'Park',
    sky: '#9fd0f0',
    ground: '#2c3a1e',
    lights: [{ u: 0.62, v: 0.24, size: 0.18, intensity: 3.6 }],
  },
  {
    id: 'neon',
    name: 'Neon Bar',
    sky: '#150a24',
    ground: '#0a0410',
    lights: [
      { u: 0.2, v: 0.45, size: 0.24, intensity: 2.6 },
      { u: 0.78, v: 0.55, size: 0.24, intensity: 2.2 },
    ],
  },
]
