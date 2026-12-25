import records from '../data/passages.json' with { type: 'json' }
import { terrainHeight, inside, type Point } from './world.ts'

type Record = (typeof records)[number]
type Batch = { positions: number[]; colors: number[]; faces: number[][]; uv: number[] }
export type Passage = { underside: number; supports: Point[][]; lights?: Point[] }

const sources = records.map((row) => ({
  ...row,
  rings: row.supports.map((points) => points.map(([x, z]) => ({ x, z }))),
}))
// Several mapped parts may belong to a single podium. Match all clearances
// over the common lane so the road sees one contiguous ceiling.
const highestGrade = new Map<number, number>()
for (const source of sources) {
  for (const [x, z] of source.probes)
    for (const section of source.sections)
      highestGrade.set(
        section,
        Math.max(terrainHeight(x, z), highestGrade.get(section) ?? -Infinity),
      )
}
const bySource = [false, true].map(
  (north) => new Map(sources.filter((r) => r.north === north).map((r) => [r.index, r])),
)

// Source index plus original coordinate guard. A user replacement layer never
// inherits an opening merely because it occupies the same array position.
export function streetEnvelope(index: number, north: boolean, anchor: number[]) {
  const r = bySource[Number(north)].get(index)
  if (!r || r.anchor[0] !== anchor[0] || r.anchor[1] !== anchor[1]) return
  if (!r.probes.length) return { ring: r.rings[0] }
  const highest = Math.max(...r.sections.map((id) => highestGrade.get(id)!))
  const passage: Passage = { underside: highest + 5.75, supports: r.rings }
  return { passage, probes: r.probes }
}

// The overhead slab, board-formed walls, dark joints, rub strip and recessed
// soffit lights all live in the building batch, so damage removes them too.
export function passageWalls(
  g: Batch,
  opening: Passage,
  points: { x: number; y: number }[],
  triangles: number[][],
  bottom: number,
  probes: Record['probes'],
) {
  const y = opening.underside
  const v = (x: number, h: number, z: number, tone: number, blue = 1) => {
    g.positions.push(x, h, z)
    g.uv.push(x, z)
    g.colors.push(tone, tone * (0.72 + 0.28 * blue), tone * blue)
  }
  const first = g.positions.length / 3
  for (const p of points) v(p.x, y, p.y, 0.25, 0.91)
  for (const [a, b, c] of triangles) g.faces[5].push(first + a, first + b, first + c)
  for (const ring of opening.supports) {
    const clockwise =
      ring.reduce((sum, a, i) => {
        const b = ring[(i + 1) % ring.length]
        return sum + a.x * b.z - b.x * a.z
      }, 0) < 0
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length]
      const x = b.x - a.x,
        z = b.z - a.z
      const w = Math.hypot(x, z)
      if (w < 0.01) continue
      const steps = Math.ceil(w / 3.1)
      for (let j = 0; j < steps; j++) {
        const t = j / steps,
          u = (j + 1) / steps
        const x0 = a.x + x * t,
          z0 = a.z + z * t,
          x1 = a.x + x * u,
          z1 = a.z + z * u
        const tone = 0.186 + 0.017 * Math.cos(x0 * 0.71 + z0 * 1.9)
        const panel = (l: number, r: number, h0: number, h1: number, color: number) => {
          const k = g.positions.length / 3
          for (const h of [h0, h1]) {
            const shade = h === y ? 0.45 : h === bottom ? 0.62 : 1
            for (const f of [l, r])
              v(x0 + (x1 - x0) * f, h, z0 + (z1 - z0) * f, color * shade, 0.875)
          }
          if (clockwise) g.faces[5].push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
          else g.faces[5].push(k, k + 2, k + 1, k + 2, k + 3, k + 1)
        }
        if (bottom >= y) continue
        const seam = Math.min(0.18, (0.028 * steps) / w)
        panel(0, seam, bottom, y, 0.085)
        const band = Math.min(y - 0.42, terrainHeight(x0, z0) + 0.55)
        panel(seam, 1, bottom, band, 0.145)
        const joint = Math.min(y - 0.58, band + 1.45)
        if (joint > band + 0.1) {
          panel(seam, 1, band, joint - 0.036, tone * 0.83)
          panel(seam, 1, joint - 0.036, joint, 0.04)
          panel(seam, 1, joint, y - 0.38, tone)
        } else panel(seam, 1, band, y - 0.38, tone)
        panel(seam, 1, y - 0.38, y, 0.115)
      }
    }
  }
  const chosen: Point[] = []
  const ring = points.map(({ x, y }) => ({ x, z: y }))
  opening.lights = chosen
  for (let j = 1; j < probes.length - 1; j++) {
    const [x, z] = probes[j]
    if (!inside(ring, { x, z })) continue
    if (chosen.some((l) => (l.x - x) ** 2 + (l.z - z) ** 2 < 55)) continue
    const [a, b] = probes[j - 1],
      dx = x - a,
      dz = z - b
    const d = Math.hypot(dx, dz)
    if (d < 1 || d > 3.5) continue
    const tx = dx / d,
      tz = dz / d
    const k = g.positions.length / 3
    for (const sign of [-1, 1])
      for (const side of [-1, 1]) {
        v(
          x + sign * tx * 0.76 - side * tz * 0.145,
          y - 0.04,
          z + sign * tz * 0.76 + side * tx * 0.145,
          1.02,
          0.64,
        )
      }
    g.faces[6].push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    chosen.push({ x, z })
  }
}
