// KOMO Plaza's two street fronts. Keep custom panels, roofs and lighting in
// the same district buffer and destruction range as the mapped wall.
import { ShapeUtils, Vector2 } from 'three'
import { storefronts } from './storefronts.ts'
import type { Point } from './world.ts'
type Batch = { positions: number[]; colors: number[]; uv: number[]; faces: number[][] }
type Tone = [number, number, number]
const stone: Tone = [0.61, 0.59, 0.525],
  zinc: Tone = [0.31, 0.36, 0.37],
  rail: Tone = [0.069, 0.085, 0.094],
  dark: Tone = [0.034, 0.047, 0.054],
  glass: Tone = [0.29, 1.18, 0.83],
  soffit: Tone = [0.145, 0.254, 0.24],
  strip: Tone = [1, 0.67, 0.31]
const cube = [
  [0, 3, 2, 1],
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [3, 7, 6, 2],
  [0, 4, 7, 3],
  [1, 2, 6, 5],
]
const cos = Math.sqrt(0.75)
const northGrid = (x: number, z: number) => [cos * x + z * 0.5, cos * z - x * 0.5]

export function plazaDistrict(x: number, z: number, h: number) {
  if (h < 17 || h > 32) return
  if (Math.hypot(x - 13.42, z - 160.82) < 5) return 'rotunda'
  if (Math.hypot(x - 63.17, z - 92.7) < 4) return 'annex'
}

export function plazaDetails(
  g: Batch,
  ring: Point[],
  x: number,
  z: number,
  base: number,
  h: number,
  bottom: number,
) {
  const site = plazaDistrict(x, z, h)
  if (!site) return false
  const points = ring.map((p) => new Vector2(p.x, p.z))
  if (!ShapeUtils.isClockWise(points)) points.reverse()
  const roof = g.positions.length / 3
  function vertex(a: number, y: number, b: number, t: Tone, u = 0, v = 0) {
    g.positions.push(a, y, b)
    g.colors.push(...t)
    g.uv.push(u, v)
  }
  for (const p of points) vertex(p.x, base + h, p.y, [0.62, 0.65, 0.68], p.x, p.y)
  for (const [a, b, c] of ShapeUtils.triangulateShape(points, []))
    g.faces[4].push(roof + a, roof + c, roof + b)
  // Facade frame. Local Z faces the pavement, local X follows the wall.
  let ox = 0,
    oz = 0,
    ux = 0,
    uz = 0
  function detail(
    dx: number,
    y: number,
    dz: number,
    w: number,
    t: number,
    d: number,
    tone: Tone,
    material = 5,
  ) {
    const start = g.positions.length / 3
    for (const k of [-1, 1])
      for (const j of [0, 1, 2, 3]) {
        const u = dx + (j === 0 || j === 3 ? -0.5 : 0.5) * w,
          v = dz + k * d * 0.5
        vertex(
          ox + ux * u - uz * v,
          base + y + (j < 2 ? -0.5 : 0.5) * t,
          oz + uz * u + ux * v,
          tone,
        )
      }
    for (const [a, b, c, d] of cube)
      g.faces[material].push(start + a, start + b, start + c, start + a, start + c, start + d)
  }
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length]
    const w = a.distanceTo(b)
    if (w < 0.001) continue
    ux = (b.x - a.x) / w
    uz = (b.y - a.y) / w
    ox = (a.x + b.x) * 0.5
    oz = (a.y + b.y) * 0.5
    const [east, south] = northGrid(ox, oz)
    const drum = site === 'rotunda' && east < 48.4 && south < 112.3
    const arcade = drum || (south < 96 && site === 'rotunda') || east < 81
    const start = g.positions.length / 3
    const floors = site === 'rotunda' ? 5 : 6
    const bayCount = Math.max(1, Math.round(w / 1.65))
    const curtain = drum || site === 'annex'
    // Bend the grid around the rotunda. All window interiors share the
    // district's parallax, varied blinds and evening occupancy shader.
    const tint: Tone = curtain ? glass : [0.64, 1.04, 0.85]
    const u0 = drum ? i * 1.6 : 0,
      u1 = u0 + bayCount * 1.6
    for (const [p, u, v] of [
      [a, u0, bottom - base],
      [b, u1, bottom - base],
      [b, u1, h],
      [a, u0, h],
    ] as const)
      vertex(p.x, base + v, p.y, tint, u, (v / h) * 4 * floors)
    g.faces[0].push(start, start + 1, start + 2, start, start + 2, start + 3)
    const step = h / floors
    const span = w / bayCount
    for (let k = 1; k <= floors; k++) {
      const y = step * k,
        tone = curtain ? zinc : stone
      detail(0, y - 0.28, 0.06, w + 0.11, curtain ? 0.33 : 0.79, 0.34, tone)
      detail(0, y - 0.54, 0.112, w + 0.105, 0.079, 0.349, rail)
      if (curtain && k < floors) detail(0, y + step * 0.39, 0.072, w + 0.058, 0.085, 0.17, zinc)
    }
    for (let k = 0; k < bayCount; k++) {
      const dx = k * span - w * 0.5
      const pier = !curtain && k % 3 === 0
      detail(dx, h * 0.5, 0.08, pier ? 0.82 : 0.084, h, pier ? 0.61 : 0.19, pier ? stone : zinc)
      if (pier) {
        detail(dx - 0.28, h * 0.51, 0.394, 0.025, h * 0.97, 0.019, rail)
        for (let j = 1; j < floors; j++) detail(dx, step * j, 0.39, 0.82, 0.035, 0.032, zinc)
      }
      if (!arcade) continue
      detail(dx, 3.89, 1.17, 0.115, 0.168, 2.62, rail)
      detail(dx + span * 0.5, 3.924, 1.12, span - 0.07, 0.079, 2.39, soffit)
      if (k % 3 === 0) {
        detail(dx, 1.93, 0.23, 0.47, 3.86, 0.52, zinc)
        detail(dx, 2.75, 0.57, 0.24, 0.56, 0.172, dark)
        detail(dx, 2.75, 0.66, 0.18, 0.4, 0.045, strip, 6)
      }
    }
    if (arcade) {
      detail(0, 3.95, 2.41, w + (drum ? 0.84 : 0.07), 0.228, 0.21, rail)
      detail(0, 3.66, 0.24, w + 0.082, 0.15, 0.55, rail)
      detail(0, 0.19, 0.24, w + 0.07, 0.39, 0.49, rail)
      if (w > 12) {
        if (g.faces[7])
          storefronts(g, ox, oz, ux, uz, w, base + 3.79, 14917 * (i + 5), 2.5, 'arcade')
        for (const k of [-1, 1]) {
          detail(k * 1.33, 1.53, 0.44, 0.132, 3.12, 0.35, zinc)
          detail(k * 0.165, 1.47, 0.44, 0.062, 0.89, 0.097, stone)
          detail(k * 1.43, 3.22, 1.27, 0.105, 0.196, 2.63, dark)
        }
        detail(0, 3.29, 1.41, 3.19, 0.134, 2.8, zinc)
        detail(0, 3.2, 1.74, 2.36, 0.042, 0.19, strip, 6)
      }
    }
    detail(0, h + 0.32, 0, w + 0.13, 0.69, 0.39, zinc)
    detail(0, h + 0.64, 0.02, w + 0.14, 0.089, 0.6, stone)
  }
  function align(east: number, south: number, angle = 0) {
    ox = cos * east - 0.5 * south
    oz = 0.5 * east + cos * south
    ux = Math.cos(angle + Math.PI / 6)
    uz = Math.sin(angle + Math.PI / 6)
  }
  if (site === 'rotunda') {
    // Elliptical metal sunshade, clerestory and radio link above the drum.
    for (let i = 0; i < 36; i++) {
      const theta = (i * Math.PI) / 18
      align(48.15, 104.52, theta)
      detail(0, h + 1.49, 7.91, 1.44, 2.96, 0.57, soffit)
      detail(0, h + 1.63, 8.238, 0.123, 2.98, 0.17, zinc)
      detail(0, h + 3.02, 4.13, 1.497, 0.242, 8.29, rail)
      detail(0, h + 3.138, 9.11, 1.91, 0.159, 2.06, zinc)
      detail(0, h + 3.227, 10.12, 1.825, 0.18, 0.13, stone)
      if (i % 3 === 0) detail(0, h + 0.9, 8.24, 1.23, 0.096, 0.08, strip, 6)
    }
    align(48.15, 104.52)
    detail(0, h + 5, 0, 0.22, 4.7, 0.22, rail)
    detail(0, h + 6.35, 0, 2.14, 0.086, 0.106, zinc)
  }
  // The south block has two equipment banks. The north wedge has one.
  for (const s of site === 'annex' ? [58.3] : [110, 148]) {
    align(95, s)
    detail(0, h + 1.88, 0, 17.3, 3.8, 15.72, zinc)
    detail(0, h + 3.86, 0, 17.63, 0.23, 16.12, rail)
    for (let k = -2; k <= 2; k++) {
      detail(k * 3.2, h + 4.31, 0, 2.94, 0.91, 11.32, stone)
      for (let j = -1; j <= 1; j++) detail(k * 3.2, h + 4.78, j * 3.47, 2.35, 0.095, 2.47, dark)
    }
    for (let k = 0; k < 7; k++) detail(-8.67, h + 0.46 * k + 0.52, 0, 0.217, 0.142, 15.65, rail)
  }
  return true
}
