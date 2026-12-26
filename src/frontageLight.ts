import type { curbFixtures } from './curbFixtures'
import * as T from 'three'
import type { Building } from './buildings'

export const frontageSpan = 240
const radius = frontageSpan / 2
// 30 m is exactly 96 texels. Re-centering preserves subpixel alignment.
const step = 30
type Pane = {
  x: number
  y: number
  z: number
  dx: number
  dz: number
  tile: number
  house: boolean
  door: boolean
}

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
    const door = !house && uv[2 * l + 1] < 0.6875
    windows.push({
      x: x + 0.5 * dx,
      y: positions[3 * l + 1],
      z: z + 0.5 * dz,
      dx,
      dz,
      tile,
      house,
      door,
    })
    j += 3
  }
  return windows.length ? windows : undefined
}

export function frontageLight(buildings: Building[], plan?: ReturnType<typeof curbFixtures>) {
  const bins = new Map<number, Building[]>()
  const key = (x: number, z: number) => z * 65536 + x
  for (const b of buildings) {
    const k = key(Math.floor(b.x / radius), Math.floor(b.z / radius))
    const bin = bins.get(k) ?? []
    bin.push(b)
    bins.set(k, bin)
  }
  const props = new Map<number, { x: number; z: number; r: number }[]>()
  if (plan)
    for (const group of [plan.lamps, plan.hydrants, plan.crossings, plan.bins]) {
      const r = group === plan.bins ? 0.47 : group === plan.crossings ? 0.21 : 0.32
      for (const { x, z } of group) {
        const k = key(Math.floor(x / radius), Math.floor(z / radius))
        const list = props.get(k) ?? []
        list.push({ x, z, r })
        props.set(k, list)
      }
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
    const overhead: { x: number; z: number }[] = []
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
          if (b.passage?.lights && b.hp === 3) overhead.push(...b.passage.lights)
          for (const wall of b.passage?.supports ?? [b.ring]) {
            c.moveTo(wall[0].x, wall[0].z)
            for (const p of wall) c.lineTo(p.x, p.z)
            c.closePath()
          }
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
    // A broad penumbra and a tight core under each base at pavement level.
    for (const spread of [2.7, 1]) {
      c.beginPath()
      for (let i = ix - 1; i <= ix + 1; i++)
        for (let j = iz - 1; j <= iz + 1; j++) {
          const cell = props.get(key(i, j))
          if (cell)
            for (const p of cell) {
              c.moveTo(p.x + p.r * spread, p.z)
              c.arc(p.x, p.z, p.r * spread, 0, Math.PI * 2)
            }
        }
      c.fillStyle = spread === 1 ? '#0000ce' : '#00002c'
      c.fill()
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
    for (const { x, z } of overhead) {
      const gradient = c.createRadialGradient(x, z, 0, x, z, 7.5)
      gradient.addColorStop(0, '#545600')
      gradient.addColorStop(0.52, '#272000')
      gradient.addColorStop(1, '#000000')
      c.fillStyle = gradient
      c.fillRect(x - 7.5, z - 7.5, 15, 15)
    }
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
