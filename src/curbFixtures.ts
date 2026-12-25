import type { Building } from './buildings'
import { grid, inside, land, random, terrainHeight, type Point } from './world.ts'
import { roadbeds } from './distantStreets.ts'
import { sharedStreetProfiles, streetKind } from './streetProfiles.ts'
import { streetLine } from './urbanNetwork.ts'
import { margin } from './flightArea.ts'
import crowns from '../assets/vegetation/crowns.json' with { type: 'json' }
import northern from '../assets/vegetation/north-crowns.json' with { type: 'json' }

export type Fixture = Point & { dx: number; dz: number; sign: number; road: number }
type Cross = Fixture & { name: string; other: string }
type Footprint = Pick<Building, 'ring'>
const key = (x: number, z: number) => x * 65536 + z

// Index by actual outline bounds, including large piers and concave lots.
// A minimum wall clearance prevents the mast entering an eave even when
// its centre happens to be a few centimetres outside the footprint.
export function occupiedLots<T extends Footprint>(buildings: T[], pad = 0) {
  const cells = new Map<number, T[]>()
  for (const b of buildings) {
    let l = Infinity,
      r = -Infinity,
      n = Infinity,
      s = -Infinity
    for (const p of b.ring) {
      l = Math.min(l, p.x)
      r = Math.max(r, p.x)
      n = Math.min(n, p.z)
      s = Math.max(s, p.z)
    }
    for (let x = Math.floor((l - pad) / 32); x <= Math.floor((r + pad) / 32); x++)
      for (let z = Math.floor((n - pad) / 32); z <= Math.floor((s + pad) / 32); z++) {
        const id = key(x, z)
        let cell = cells.get(id)
        if (!cell) cells.set(id, (cell = []))
        cell.push(b)
      }
  }
  const empty: T[] = []
  return (p: Point) => cells.get(key(Math.floor(p.x / 32), Math.floor(p.z / 32))) ?? empty
}
export function blocks(p: Point, b: Footprint, radius = 0.94) {
  if (inside(b.ring, p)) return true
  let a = b.ring.at(-1)!
  for (const q of b.ring) {
    const dx = q.x - a.x,
      dz = q.z - a.z
    const x = p.x - a.x,
      z = p.z - a.z
    const along = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz || 1)))
    if ((x - along * dx) ** 2 + (z - along * dz) ** 2 < radius ** 2) return true
    a = q
  }
  return false
}

function clearance(buildings: Footprint[]) {
  const lots = occupiedLots(buildings, 1)
  const reserved = new Map<number, Array<Point & { space: number }>>()
  function mark(p: Point, space: number) {
    const id = key(Math.floor(p.x / 12), Math.floor(p.z / 12))
    const bucket = reserved.get(id) ?? []
    bucket.push({ ...p, space })
    reserved.set(id, bucket)
  }
  for (const [e, s, h] of [...crowns, ...northern]) {
    mark(grid(47.6205 - s / 111200, -122.3493 + e / 75000), Math.min(3.2, 1 + h * 0.009))
  }
  const table = sharedStreetProfiles()
  return (p: Fixture, space: number) => {
    const { x, z, dx, dz } = p
    if (margin(p).distance < -20 || !land(x, z) || streetKind(table, x, z) !== 'concrete')
      return false
    const a = Math.floor(x / 12),
      b = Math.floor(z / 12)
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const nearby = reserved.get(key(i, j))
        if (nearby)
          for (const q of nearby) if ((x - q.x) ** 2 + (z - q.z) ** 2 < q.space ** 2) return false
      }
    for (const lot of lots(p)) if (blocks(p, lot)) return false
    for (const side of [-1, 1]) {
      if (streetKind(table, x + 0.24 * side * dz, z - 0.24 * side * dx) !== 'concrete') return false
    }
    if (
      Math.abs(
        terrainHeight(x + 0.38 * dx, z + 0.38 * dz) - terrainHeight(x - 0.38 * dx, z - 0.38 * dz),
      ) > 0.19
    )
      return false
    mark(p, space)
    return true
  }
}

const junction = (p: Point) => key(Math.round(p.x * 2), Math.round(p.z * 2))

// Place a single pair of street blades at real cross streets. The
// perpendicular label belongs to the intersecting line, even on one-ways.
export function curbFixtures(buildings: Footprint[]) {
  const clear = clearance(buildings)
  const endpoints = new Map<number, Map<string, number>>()
  for (const { name, points, width } of roadbeds) {
    for (const p of [points[0], points.at(-1)!]) {
      const k = junction(p)
      const names = endpoints.get(k) ?? new Map<string, number>()
      names.set(name, width)
      endpoints.set(k, names)
    }
  }
  const signed = new Set<number>()
  const lamps: Fixture[] = [],
    crossings: Cross[] = [],
    hydrants: Fixture[] = [],
    bins: Fixture[] = []
  for (const [road, r] of roadbeds.entries()) {
    const { name, width, points, begin, end, length } = r
    if (length < begin + end + 13) continue
    const path = streetLine(name, width, points, 0, r)
    if (!path.pieces.length) continue
    const first = points[0],
      rand = random(Math.round(first.x * 85873 + first.z * 16383))
    function place(at: number, sign: number, spacing: number, side = 0.45) {
      const p = { ...path.frame(at, sign * (width * 0.5 + side)), sign, road }
      return clear(p, spacing) ? p : undefined
    }
    for (const sign of [-1, 1]) {
      const inset = sign === 1 ? end : begin
      const node = junction(sign === 1 ? points.at(-1)! : first)
      if (!inset || signed.has(node)) continue
      const other = [...endpoints.get(node)!]
        .filter(([label]) => label !== name)
        .sort((a, b) => b[1] - a[1])[0]
      if (!other) continue
      const at = sign === 1 ? length - inset - 4.7 : inset + 4.7
      const p = place(at, sign, 3.2)
      if (p) {
        crossings.push({ ...p, name, other: other[0] })
        signed.add(node)
      }
    }
    // Alternate sides, leaving driveways, ramps, trunks and corners clear.
    let sign = rand() < 0.5 ? -1 : 1
    for (
      let d = begin + 8 + rand() * 6;
      d < length - end - 6;
      d += (width >= 12 ? 29 : 43) + rand() * 8
    ) {
      const p = place(d, sign, 11) ?? place(d, -sign, 11) ?? place(d - 2, sign, 11)
      if (p) lamps.push(p)
      sign *= -1
    }
    if (length - begin - end > 37) {
      const at = begin + 15 + rand() * 8
      const p = place(at, sign, 3.5)
      if (p) {
        if (width >= 10 && rand() < 0.36) bins.push(p)
        else hydrants.push(p)
      }
    }
  }
  return { lamps, crossings, hydrants, bins }
}
