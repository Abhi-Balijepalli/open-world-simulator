import { onPromenade } from './aquariumPromenade.ts'
import { sheet } from './streets.ts'
import { roadbeds } from './distantStreets.ts'
import type { Point } from './world.ts'

// Bin the SDOT segments once, in the same rotated meters used by the flight
// camera. Terrain fragments can then evaluate a curb or stripe at screen
// resolution, without extra meshes, depth offsets, or a large paint atlas.
const cell = 20
const side = Math.ceil(sheet.size / cell)
// Sidewalk (3.1 m), corner blend (3 m), and up to .75 m of AA.
const margin = 7
const recordsPerRow = 512
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

// A few roads (e.g. Hubbell Place) contain sub-meter samples, up to 63
// candidates in a single cell. Simplify their render copies to 4 cm, less
// than half the width of a lane line. Keep exact junctions and original GIS.
function simplify(points: Point[]) {
  if (points.length < 4) return points
  const kept: Point[] = [points[0]]
  function visit(first: number, last: number) {
    const a = points[first],
      b = points[last]
    const dx = b.x - a.x,
      dz = b.z - a.z
    const d = dx * dx + dz * dz || 1
    let index = 0,
      error = 0.04 ** 2
    for (let j = first + 1; j < last; j++) {
      const x = points[j].x - a.x,
        z = points[j].z - a.z
      const t = Math.max(0, Math.min(1, (x * dx + z * dz) / d))
      const e = (x - t * dx) ** 2 + (z - t * dz) ** 2
      if (e > error) {
        error = e
        index = j
      }
    }
    if (index) {
      visit(first, index)
      visit(index, last)
    } else kept.push(b)
  }
  visit(0, points.length - 1)
  return kept
}

export function streetProfiles() {
  const bins: number[][] = new Array(side * side)
  const records: number[] = []
  let count = 0
  for (const road of roadbeds) {
    const { width, begin, end } = road
    const points = simplify(road.points)
    const half = width / 2
    // The complete sidewalk and one pixel of feathering must be visible from
    // every point inside the bin, including its farthest corner.
    const radius = half + margin
    const length = points.reduce((sum, p, i) => sum + (i ? distance(p, points[i - 1]) : 0), 0)
    const short = length < begin + end + 13
    let along = 0
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1],
        q = points[i]
      const span = distance(p, q)
      if (!span) continue
      const tx = (q.x - p.x) / span,
        tz = (q.z - p.z) / span
      // Two RGBA texels per entry. A missing junction is behind the end
      // of the link so that neither its crosswalk nor stop bar is drawn.
      const id = records.length / 8
      records.push(
        p.x,
        p.z,
        tx,
        tz,
        span,
        half,
        along - (short || !begin ? -8 : begin),
        length - along - (short || !end ? -8 : end),
      )
      along += span
      const left = Math.max(0, Math.floor((Math.min(p.x, q.x) - radius - sheet.x) / cell))
      const right = Math.min(side - 1, Math.floor((Math.max(p.x, q.x) + radius - sheet.x) / cell))
      const top = Math.max(0, Math.floor((Math.min(p.z, q.z) - radius - sheet.z) / cell))
      const bottom = Math.min(side - 1, Math.floor((Math.max(p.z, q.z) + radius - sheet.z) / cell))
      const reach = radius + (cell / 2) * (Math.abs(tx) + Math.abs(tz))
      for (let y = top; y <= bottom; y++) {
        const dz = sheet.z + (y + 0.5) * cell - p.z
        for (let x = left; x <= right; x++) {
          const dx = sheet.x + (x + 0.5) * cell - p.x
          if (Math.abs(dx * tz - dz * tx) > reach) continue
          const bin = (bins[y * side + x] ??= [])
          bin.push(id)
          count++
        }
      }
    }
  }

  // Keep range and count in a single integer fetch. Empty bins read zero.
  const ranges = new Uint32Array(side * side)
  // A long segment crosses many cells. Reuse one pair of RGBA texels
  // across those cells and store just its index in each local list.
  const refs = new Uint32Array(1024 * Math.ceil(count / 1024))
  const rows = Math.ceil(records.length / 8 / recordsPerRow)
  const profiles = new Float32Array(recordsPerRow * rows * 8)
  profiles.set(records)
  let offset = 0
  bins.forEach((list, index) => {
    const size = list.length
    if (size > 255 || offset >= 2 ** 24) throw Error('Street table exceeds index capacity')
    ranges[index] = (offset << 8) | size
    refs.set(list, offset)
    offset += size
  })
  return { ranges, refs, profiles, rows, recordsPerRow, side, cell, margin, x: sheet.x, z: sheet.z }
}

// Measure the same union as detailStreet. This is a material query. The
// terrain shader draws these roads directly on the DEM without raising it.
export function streetKind(data: ReturnType<typeof streetProfiles>, x: number, z: number) {
  const column = Math.floor((x - data.x) / data.cell)
  const row = Math.floor((z - data.z) / data.cell)
  if (column < 0 || column >= data.side || row < 0 || row >= data.side) return 'ground'
  const range = data.ranges[row * data.side + column],
    p = data.profiles
  const first = range >>> 8,
    limit = first + (range & 255)
  let edge = 7,
    adjacent = 7,
    forwardX = 0,
    forwardZ = 0
  for (let j = first; j < limit; j++) {
    const i = data.refs[j] * 8,
      dx = x - p[i],
      dz = z - p[i + 1],
      tx = p[i + 2],
      tz = p[i + 3]
    const along = Math.min(p[i + 4], Math.max(0, dx * tx + dz * tz))
    const distance = (dx - along * tx) ** 2 + (dz - along * tz) ** 2
    const half = p[i + 5]
    if (distance <= half * half) return 'asphalt'
    if (distance > (half + 7) ** 2) continue
    const d = Math.sqrt(distance) - half
    if (Math.abs(tx * forwardX + tz * forwardZ) < 0.86)
      adjacent = Math.min(adjacent, Math.max(edge, d))
    if (d < edge) {
      edge = d
      forwardX = tx
      forwardZ = tz
    }
  }
  // Match the rounded curb return in both street shaders. The union
  // of straight sidewalks alone leaves grass rooted in concrete corners.
  const corner = Math.max(0, 3 - (adjacent - edge))
  edge -= (corner * corner) / 12
  return edge <= 0 ? 'asphalt' : edge <= 3.1 || onPromenade(x, z) ? 'concrete' : 'ground'
}

// The renderer and contact queries share one CPU array. Looking up a road
// in a test or a worker should never initialize a browser texture loader.
let shared: ReturnType<typeof streetProfiles> | undefined
export function sharedStreetProfiles() {
  return (shared ??= streetProfiles())
}
