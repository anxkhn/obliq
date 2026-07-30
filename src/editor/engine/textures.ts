import * as THREE from 'three/webgpu'
import { ENVIRONMENTS, GRADIENTS, type Gradient } from '../gradients'

/* -------------------------------------------------------------------------- */
/*  Background canvas                                                          */
/* -------------------------------------------------------------------------- */

const BG_SIZE = 1024

export type BackgroundInput = {
  mode: 'color' | 'gradient' | 'image'
  color: string
  gradientId: string
  image: HTMLImageElement | null
  imageSize: number
  imagePosition: [number, number]
  imageStrength: number
  blurStrength: number
  aspect: number
}

/**
 * Paints the background layer to a 2D canvas. Gradients, mesh blobs, user
 * images and blur all resolve on the CPU so the GPU side stays a single
 * texture fetch.
 */
export function paintBackground(
  canvas: HTMLCanvasElement,
  input: BackgroundInput,
) {
  const aspect = Math.max(0.2, Math.min(5, input.aspect || 16 / 9))
  const w = aspect >= 1 ? BG_SIZE : Math.round(BG_SIZE * aspect)
  const h = aspect >= 1 ? Math.round(BG_SIZE / aspect) : BG_SIZE
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h

  const ctx = canvas.getContext('2d')!
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.filter = 'none'
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, w, h)

  if (input.mode === 'color') {
    ctx.fillStyle = input.color
    ctx.fillRect(0, 0, w, h)
    applyBlur(ctx, canvas, input.blurStrength)
    return
  }

  if (input.mode === 'image') {
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, w, h)
    const img = input.image
    if (img && img.naturalWidth) {
      const scale =
        Math.max(w / img.naturalWidth, h / img.naturalHeight) *
        Math.max(0.1, input.imageSize)
      const dw = img.naturalWidth * scale
      const dh = img.naturalHeight * scale
      const dx = (w - dw) / 2 + (input.imagePosition[0] / 100) * w
      const dy = (h - dh) / 2 - (input.imagePosition[1] / 100) * h
      ctx.globalAlpha = Math.max(0, Math.min(1, input.imageStrength / 100))
      ctx.drawImage(img, dx, dy, dw, dh)
      ctx.globalAlpha = 1
    }
    applyBlur(ctx, canvas, input.blurStrength)
    return
  }

  const g = GRADIENTS.find((x) => x.id === input.gradientId) ?? GRADIENTS[0]
  paintGradient(ctx, w, h, g)
  applyBlur(ctx, canvas, input.blurStrength)
}

function paintGradient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  g: Gradient,
) {
  const rad = ((g.angle - 90) * Math.PI) / 180
  const cx = w / 2
  const cy = h / 2
  const len = (Math.abs(Math.cos(rad)) * w + Math.abs(Math.sin(rad)) * h) / 2
  const grad = ctx.createLinearGradient(
    cx - Math.cos(rad) * len,
    cy - Math.sin(rad) * len,
    cx + Math.cos(rad) * len,
    cy + Math.sin(rad) * len,
  )
  for (const s of g.stops) grad.addColorStop(clamp01(s.at), s.color)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  if (!g.blobs) return
  const prev = ctx.globalCompositeOperation
  ctx.globalCompositeOperation = 'lighter'
  for (const b of g.blobs) {
    const r = b.r * Math.max(w, h)
    const rg = ctx.createRadialGradient(b.x * w, b.y * h, 0, b.x * w, b.y * h, r)
    rg.addColorStop(0, hexToRgba(b.color, 0.85))
    rg.addColorStop(0.55, hexToRgba(b.color, 0.28))
    rg.addColorStop(1, hexToRgba(b.color, 0))
    ctx.fillStyle = rg
    ctx.fillRect(0, 0, w, h)
  }
  ctx.globalCompositeOperation = prev
}

function applyBlur(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  strength: number,
) {
  if (strength <= 0) return
  const px = (strength / 100) * 90
  const snapshot = document.createElement('canvas')
  snapshot.width = canvas.width
  snapshot.height = canvas.height
  snapshot.getContext('2d')!.drawImage(canvas, 0, 0)
  ctx.filter = `blur(${px}px)`
  // Overdraw so the blur does not pull transparent pixels in from the edges.
  const o = px * 2
  ctx.drawImage(
    snapshot,
    -o,
    -o,
    canvas.width + o * 2,
    canvas.height + o * 2,
  )
  ctx.filter = 'none'
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

function hexToRgba(hex: string, alpha: number) {
  const c = hex.replace('#', '')
  const full =
    c.length === 3
      ? c
          .split('')
          .map((x) => x + x)
          .join('')
      : c.slice(0, 6)
  const n = parseInt(full, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`
}

/* -------------------------------------------------------------------------- */
/*  Procedural environment map                                                 */
/* -------------------------------------------------------------------------- */

const ENV_W = 1024
const ENV_H = 512

/**
 * Builds an equirectangular studio environment on a canvas. Avoids shipping
 * multi-megabyte HDR files while still giving believable reflections.
 */
export function buildEnvTexture(envId: string): THREE.Texture {
  const env = ENVIRONMENTS.find((e) => e.id === envId) ?? ENVIRONMENTS[0]
  const canvas = document.createElement('canvas')
  canvas.width = ENV_W
  canvas.height = ENV_H
  const ctx = canvas.getContext('2d')!

  const grad = ctx.createLinearGradient(0, 0, 0, ENV_H)
  grad.addColorStop(0, env.sky)
  grad.addColorStop(0.48, mixHex(env.sky, env.ground, 0.35))
  grad.addColorStop(0.52, mixHex(env.sky, env.ground, 0.75))
  grad.addColorStop(1, env.ground)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, ENV_W, ENV_H)

  ctx.globalCompositeOperation = 'lighter'
  for (const l of env.lights) {
    const cx = l.u * ENV_W
    const cy = l.v * ENV_H
    const r = l.size * ENV_W
    const rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    const a = Math.min(1, l.intensity / 4)
    rg.addColorStop(0, `rgba(255,255,255,${a})`)
    rg.addColorStop(0.4, `rgba(255,255,255,${a * 0.4})`)
    rg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = rg
    ctx.beginPath()
    ctx.ellipse(cx, cy, r, r * 0.65, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'

  const tex = new THREE.CanvasTexture(canvas)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function mixHex(a: string, b: string, t: number) {
  const pa = parseInt(a.replace('#', ''), 16)
  const pb = parseInt(b.replace('#', ''), 16)
  const m = (sa: number, sb: number) => Math.round(sa + (sb - sa) * t)
  const r = m((pa >> 16) & 255, (pb >> 16) & 255)
  const g = m((pa >> 8) & 255, (pb >> 8) & 255)
  const bl = m(pa & 255, pb & 255)
  return `rgb(${r}, ${g}, ${bl})`
}

/* -------------------------------------------------------------------------- */
/*  Browser chrome                                                             */
/* -------------------------------------------------------------------------- */

const BAR_W = 1600
const BAR_H = 96

export function paintBrowserBar(
  canvas: HTMLCanvasElement,
  theme: 'light' | 'dark',
  url: string,
) {
  canvas.width = BAR_W
  canvas.height = BAR_H
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, BAR_W, BAR_H)

  const bg = theme === 'light' ? '#e9e9ee' : '#2b2b33'
  const pill = theme === 'light' ? '#ffffff' : '#1c1c22'
  const text = theme === 'light' ? '#6b6b78' : '#9a9aa8'

  ctx.fillStyle = bg
  ctx.fillRect(0, 0, BAR_W, BAR_H)

  const dots = ['#ff5f57', '#febc2e', '#28c840']
  dots.forEach((c, i) => {
    ctx.beginPath()
    ctx.arc(38 + i * 34, BAR_H / 2, 11, 0, Math.PI * 2)
    ctx.fillStyle = c
    ctx.fill()
  })

  const pw = Math.min(720, BAR_W * 0.46)
  const px = (BAR_W - pw) / 2
  const py = (BAR_H - 48) / 2
  roundRectPath(ctx, px, py, pw, 48, 24)
  ctx.fillStyle = pill
  ctx.fill()

  ctx.fillStyle = text
  ctx.font = '500 26px Mulish, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(truncate(ctx, url || '', pw - 48), BAR_W / 2, BAR_H / 2 + 1)
}

function truncate(ctx: CanvasRenderingContext2D, s: string, maxWidth: number) {
  if (ctx.measureText(s).width <= maxWidth) return s
  let out = s
  while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) {
    out = out.slice(0, -1)
  }
  return out + '…'
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Placeholder shown until the user drops in their own media. */
export function paintPlaceholder(canvas: HTMLCanvasElement) {
  const w = 1920
  const h = 1080
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, '#22d3ee')
  g.addColorStop(0.35, '#6366f1')
  g.addColorStop(0.7, '#a855f7')
  g.addColorStop(1, '#f43f5e')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)

  const rg = ctx.createRadialGradient(w * 0.45, h * 0.55, 0, w * 0.45, h * 0.55, h * 0.72)
  rg.addColorStop(0, 'rgba(124,58,237,0.95)')
  rg.addColorStop(1, 'rgba(124,58,237,0)')
  ctx.fillStyle = rg
  ctx.fillRect(0, 0, w, h)

  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '800 104px "Work Sans", Mulish, system-ui, sans-serif'
  ctx.fillText('Your media here', w / 2, h / 2)

  ctx.font = '700 34px Mulish, system-ui, sans-serif'
  ctx.fillStyle = 'rgba(255,255,255,0.72)'
  ctx.fillText('TOP', w / 2, h * 0.09)
  ctx.fillText('BOTTOM', w / 2, h * 0.91)
  ctx.save()
  ctx.translate(w * 0.045, h / 2)
  ctx.fillText('LEFT', 0, 0)
  ctx.restore()
  ctx.save()
  ctx.translate(w * 0.955, h / 2)
  ctx.fillText('RIGHT', 0, 0)
  ctx.restore()
}
