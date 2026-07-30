import * as THREE from 'three/webgpu'

export type Corners = {
  topLeft: number
  topRight: number
  bottomLeft: number
  bottomRight: number
}

export function roundedRectShape(
  width: number,
  height: number,
  r: Corners,
): THREE.Shape {
  const x = -width / 2
  const y = -height / 2
  const lim = (v: number) => Math.max(1e-5, Math.min(v, width / 2, height / 2))
  const tl = lim(r.topLeft)
  const tr = lim(r.topRight)
  const bl = lim(r.bottomLeft)
  const br = lim(r.bottomRight)

  const s = new THREE.Shape()
  s.moveTo(x + width - br, y)
  s.quadraticCurveTo(x + width, y, x + width, y + br)
  s.lineTo(x + width, y + height - tr)
  s.quadraticCurveTo(x + width, y + height, x + width - tr, y + height)
  s.lineTo(x + tl, y + height)
  s.quadraticCurveTo(x, y + height, x, y + height - tl)
  s.lineTo(x, y + bl)
  s.quadraticCurveTo(x, y, x + bl, y)
  return s
}

/** ShapeGeometry produces world-space UVs; remap them to a 0..1 box. */
function remapUv(geo: THREE.BufferGeometry, width: number, height: number) {
  const uv = geo.attributes.uv
  const pos = geo.attributes.position
  for (let i = 0; i < uv.count; i++) {
    const px = pos.getX(i)
    const py = pos.getY(i)
    uv.setXY(
      i,
      Math.max(0, Math.min(1, (px + width / 2) / width)),
      Math.max(0, Math.min(1, (py + height / 2) / height)),
    )
  }
  uv.needsUpdate = true
}

export function roundedRectGeometry(
  width: number,
  height: number,
  radius: number | Corners,
  curveSegments = 24,
) {
  const r: Corners =
    typeof radius === 'number'
      ? {
          topLeft: radius,
          topRight: radius,
          bottomLeft: radius,
          bottomRight: radius,
        }
      : radius
  const shape = roundedRectShape(width, height, r)
  const geo = new THREE.ShapeGeometry(shape, curveSegments)
  remapUv(geo, width, height)
  geo.computeVertexNormals()
  return geo
}
