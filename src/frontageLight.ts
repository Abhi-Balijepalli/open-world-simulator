import * as T from 'three'
import type { Building } from './buildings'

export const frontageSpan = 240
const radius = frontageSpan / 2
// 30 m is exactly 96 texels. Re-centering preserves subpixel alignment.
const step = 30
type Pane = { x: number; z: number; dx: number; dz: number; tile: number; house: boolean }

// Read the display windows once from the same ranges as the façade mesh.
// Mask coordinates exclude signs, awnings and painted frames. The two
// bottom corners give both the exact span and the outward normal.
export function displayWindows(faces: number[], first: number, positions: number[], uv: number[]) {
  const windows: Pane[] = []
  for (let j = first; j < faces.length; j += 3) {
    const l = faces[j],
      r = faces[j + 1]
    if (uv[2 * l + 1] < 0.375 || faces[j + 3] !== l || faces[j + 4] !== faces[j + 2]) continue
    const x = positions[3 * l],
      z = positions[3 * l + 2]
    const dx = positions[3 * r] - x,
      dz = positions[3 * r + 2] - z
    const tile = Math.floor(uv[2 * l] * 8)
    const house = tile === 6 && uv[2 * l + 1] < 0.6875
    windows.push({ x: x + 0.5 * dx, z: z + 0.5 * dz, dx, dz, tile, house })
    j += 3
  }
  return windows.length ? windows : undefined
}

export function frontageLight(buildings: Building[]) {
  const bins = new Map<number, Building[]>()
  const key = (x: number, z: number) => z * 65536 + x
  for (const b of buildings) {
    const k = key(Math.floor(b.x / radius), Math.floor(b.z / radius))
    const bin = bins.get(k) ?? []
    bin.push(b)
    bins.set(k, bin)
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 768
  const c = canvas.getContext('2d', { alpha: false })!
  const origin = new T.Vector2(Infinity, Infinity)
  const map = new T.CanvasTexture(canvas)
  map.name = 'Shop light and foundation contact'
  map.flipY = false
  const scale = canvas.width / frontageSpan
  const heightMap = buildings[0]?.wall.userData.skyline?.map
  let revision = -1
  function update(eye: T.Vector3) {
    const x = step * Math.round(eye.x / step),
      z = step * Math.round(eye.z / step)
    if (origin.x === x && origin.y === z && heightMap?.userData.frontageRevision === revision)
      return
    revision = heightMap?.userData.frontageRevision
    origin.set(x, z)
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.globalCompositeOperation = 'copy'
    c.fillStyle = '#000'
    c.fillRect(0, 0, canvas.width, canvas.height)
    c.globalCompositeOperation = 'lighter'
    c.scale(scale, scale)
    c.translate(radius - x, radius - z)
    // Red and green carry warm and cool irradiance. Blue holds the
    // narrow contact shadow, independent of the baked terrain occlusion.
    c.beginPath()
    const lights: Pane[] = []
    const ix = Math.floor(x / radius),
      iz = Math.floor(z / radius)
    for (let i = ix - 2; i <= ix + 2; i++)
      for (let j = iz - 2; j <= iz + 2; j++) {
        const block = bins.get(key(i, j))
        if (!block) continue
        for (const b of block) {
          if (
            !b.hp ||
            Math.abs(x - b.x) > radius + 8 + b.w / 2 ||
            Math.abs(z - b.z) > radius + 8 + b.d / 2
          )
            continue
          c.moveTo(b.ring[0].x, b.ring[0].z)
          for (const p of b.ring) c.lineTo(p.x, p.z)
          c.closePath()
          if (b.windows && b.hp === 3)
            for (const w of b.windows) {
              if (Math.abs(x - w.x) < radius + 6 && Math.abs(z - w.z) < radius + 6) lights.push(w)
            }
        }
      }
    c.lineJoin = 'round'
    for (const [w, color] of [
      [3.6, '#000026'],
      [1.49, '#000042'],
      [0.56, '#00007b'],
    ] as const) {
      c.lineWidth = w
      c.strokeStyle = color
      c.stroke()
    }
    // Reserve eight counts in both light channels for the paved apron.
    // This keeps foundation shadows independent of sidewalk coverage.
    c.beginPath()
    for (const { x, z, dx, dz, house } of lights) {
      const w = Math.hypot(dx, dz)
      if (house || w < 0.07) continue
      c.save()
      c.transform(dx / w, dz / w, -dz / w, dx / w, x, z)
      c.rect(-w * 0.5 - 0.94, -0.84, w + 1.88, 7.2)
      c.restore()
    }
    c.fillStyle = '#080800'
    c.fill()
    for (const pane of lights) {
      const { x, z, dx, dz, tile } = pane
      const w = Math.hypot(dx, dz)
      if (w < 0.07) continue
      c.save()
      c.transform(dx / w, dz / w, -dz / w, dx / w, x, z)
      c.scale(w * 0.67 + 1.08, 5.1)
      const color = tile === 1 || tile >= 5 ? '0,255,0' : '255,0,0'
      const gradient = c.createRadialGradient(0, 0.13, 0, 0, 0.13, 1)
      c.globalAlpha = pane.house ? 0.065 : tile === 6 ? 0.17 : tile === 7 ? 0.5 : 1
      for (const [r, a] of [
        [0, 0.66],
        [0.24, 0.48],
        [0.57, 0.17],
        [1, 0],
      ]) {
        gradient.addColorStop(r, 'rgba(' + color + ',' + a + ')')
      }
      c.fillStyle = gradient
      c.fillRect(-1, -0.07, 2, 1.21)
      c.restore()
    }
    map.needsUpdate = true
  }
  return { map, origin, span: frontageSpan, update }
}
