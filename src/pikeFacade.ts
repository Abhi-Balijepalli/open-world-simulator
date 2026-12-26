import { Color, ShapeUtils, Vector2 } from 'three'
import { lettering } from './lettering.ts'
import type { RoofBatch } from './roofBrick.ts'
import type { RoofFixture } from './roofscape.ts'
import type { Point } from './world.ts'

type Position = Point & { y: number }
type UV = [number, number, number, number]

export type Front = ReturnType<ReturnType<typeof marketBatch>['wall']>

// The arcade runs diagonally away from Pike Street. Work in meters along
// each frontage, with a positive offset toward the street and NAVD88 y.
export function marketBatch(g: RoofBatch, fixtures: RoofFixture[], curveSegments = 4) {
  const tint = new Color()
  function vertex(p: Position, ink: number, mat: number, u: number, v: number) {
    tint.setHex(ink)
    if (mat === 4) tint.multiplyScalar(3.65)
    g.positions.push(p.x, p.y, p.z)
    g.colors.push(tint.r, tint.g, tint.b)
    g.uv.push(u, v)
  }
  function quad(a: Position, b: Position, c: Position, d: Position, ink: number, mat = 5, uv?: UV) {
    const start = g.positions.length / 3
    const [l, lo, r, hi] = uv ?? [0, 0, Math.hypot(b.x - a.x, b.z - a.z), Math.abs(d.y - a.y)]
    vertex(a, ink, mat, l, lo)
    vertex(b, ink, mat, r, lo)
    vertex(c, ink, mat, r, hi)
    vertex(d, ink, mat, l, hi)
    g.faces[mat].push(start, start + 1, start + 2, start, start + 2, start + 3)
  }

  function wall(a: Point, b: Point) {
    const w = Math.hypot(b.x - a.x, b.z - a.z)
    const u = { x: (b.x - a.x) / w, z: (b.z - a.z) / w }
    const n = { x: -u.z, z: u.x }
    const at = (x: number, d: number) => ({
      x: a.x + x * u.x + d * n.x,
      z: a.z + x * u.z + d * n.z,
    })
    const p = (x: number, y: number, d = 0) => ({ ...at(x, d), y })
    const label = (
      s: string,
      x: number,
      y: number,
      d: number,
      width: number,
      height: number,
      ink = 0xfff4df,
    ) => lettering(g, s, p(x, y, d), n, width, height, ink, curveSegments)
    const face = (
      l: number,
      r: number,
      lo: number,
      hi: number,
      d: number,
      ink: number,
      mat = 5,
      uv?: UV,
    ) => quad(p(l, lo, d), p(r, lo, d), p(r, hi, d), p(l, hi, d), ink, mat, uv)
    const contact = (l: number, r: number, lo: number, hi: number, back: number, front: number) =>
      fixtures.push({
        ring: [at(l, front), at(r, front), at(r, back), at(l, back)],
        base: lo,
        h: hi - lo,
      })
    function box(
      l: number,
      r: number,
      lo: number,
      hi: number,
      back: number,
      front: number,
      ink: number,
      solid = false,
    ) {
      face(l, r, lo, hi, front, ink)
      face(r, l, lo, hi, back, ink)
      for (const [x, s, t] of [
        [l, back, front],
        [r, front, back],
      ])
        quad(p(x, lo, s), p(x, lo, t), p(x, hi, t), p(x, hi, s), ink)
      for (const [y, s, t] of [
        [hi, front, back],
        [lo, back, front],
      ])
        quad(p(l, y, s), p(r, y, s), p(r, y, t), p(l, y, t), ink)
      if (solid) contact(l, r, lo, hi, back, front)
    }
    return { w, p, at, quad, face, label, box, contact }
  }
  // Keep the roof and walls visible after detail culling. The facade,
  // display, trim and neon use the four existing district materials.
  function shell(ring: Point[], lo: number, hi: number, roof: number, paint: number) {
    const points = ring.map((p) => new Vector2(p.x, p.z))
    const cw = ShapeUtils.isClockWise(points)
    const start = g.positions.length / 3
    for (const q of ring) vertex({ ...q, y: hi }, roof, 4, q.x, q.z)
    for (const [a, b, c] of ShapeUtils.triangulateShape(points, []))
      g.faces[4].push(start + a, start + c, start + b)
    return ring.map((a, i) => {
      const b = ring[(i + 1) % ring.length]
      const f = cw ? wall(a, b) : wall(b, a)
      f.face(0, f.w, lo, hi, 0, paint, 4)
      return f
    })
  }
  return { wall, shell }
}
