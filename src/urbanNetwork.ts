import { fitCurbs, type Approach } from './curbLayout.ts'
import { cos30 } from './elevation.ts'
import { streets, paths } from './streets.ts'
import { land, type Point } from './world.ts'

const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)

// Keep only the open-air approaches to campus. Several surveyed centerlines
// through the grounds are historic rights of way or pedestrian promenades.
function include({ name, points }: (typeof streets)[number]) {
  if (/TUNNEL| RP$|OVERPASS|WKWY|WALKWAY|TRL$|AUGUST WILSON/.test(name)) return false
  const a = points[0],
    b = points.at(-1)!
  const e = (cos30 * (a.x + b.x)) / 2 + (a.z + b.z) / 4
  const s = (cos30 * (a.z + b.z)) / 2 - (a.x + b.x) / 4
  if (e > -455 && e < 120 && s > -392 && s < 82 && name !== 'BROAD ST') return false
  return points.every(({ x, z }) => {
    const east = cos30 * x + z * 0.5,
      south = cos30 * z - x * 0.5
    return east > -914 && east < 448 && south > -458 && south < 659 && land(x, z)
  })
}

// The 22 m Broad Street link between 4th and John has no SDOT width.
// Both adjoining links are 15.5 m. Continue that section through the gap
// instead of pinching four lanes to the generic 9 m fallback.
const surfaceStreets = streets
  .filter(include)
  .map((r) => (r.name === 'BROAD ST' && r.width === 9 ? { ...r, width: 15.5 } : r))
function crossing(point: Point, name: string, width: number) {
  const meeting = surfaceStreets.filter(
    (r) =>
      r.name !== name && (dist(point, r.points[0]) < 1.1 || dist(point, r.points.at(-1)!) < 1.1),
  )
  if (!meeting.length) return { inset: 0, name: '' }
  const other = meeting.reduce((a, b) => (a.width > b.width ? a : b))
  // Store the signal decision before corner radii and the crossing angle
  // change the stop-line setback independently of carriageway width.
  return {
    inset: other.width * 0.5 + 1.4,
    name: other.name,
    signal: Math.max(width, other.width) >= 13,
  }
}

// Arc-length coordinates in meters, along and to the right of a centerline.
// The fixture mapper and vehicle simulation share this coordinate system.
export function streetLine(
  name: string,
  width: number,
  points: Point[],
  walkLift = 0,
  crosswalks?: { begin: number; end: number },
) {
  const nodes = [points[0]]
  for (const p of points.slice(1)) if (dist(nodes.at(-1)!, p) > 0.5) nodes.push(p)
  let length = 0
  const pieces = nodes.slice(1).map((b, i) => {
    const a = nodes[i],
      span = dist(a, b),
      dx = (b.x - a.x) / span,
      dz = (b.z - a.z) / span
    const start = length
    length += span
    return { start, end: length, dx, dz, a }
  })
  const endAt = (p: Point): Approach =>
    walkLift ? { name: '', inset: 0 } : crossing(p, name, width)
  // Terrain-only streets already have intersection setbacks from roadbeds.
  const corner = (inset: number): Approach => ({ name: '', inset, signal: inset >= 8 })
  const begin = crosswalks ? corner(crosswalks.begin) : endAt(nodes[0]),
    end = crosswalks ? corner(crosswalks.end) : endAt(nodes.at(-1)!)
  const direct = (along: number, side: number) => {
    const seg = pieces.find((q) => q.end >= along) ?? pieces.at(-1)!
    const { a, dx, dz } = seg
    const u = along - seg.start
    return { x: a.x + u * dx - dz * side, z: a.z + u * dz + dx * side, dx, dz }
  }
  const frame = walkLift
    ? (along: number, side: number) => {
        // Blend the direction on corners so offset walkers do not teleport
        // between the normals of adjacent path segments.
        const a = direct(along - 1.7, 0),
          b = direct(along + 1.7, 0),
          p = direct(along, 0)
        const d = Math.hypot(b.x - a.x, b.z - a.z) || 1
        const dx = (b.x - a.x) / d,
          dz = (b.z - a.z) / d
        return { x: p.x - dz * side, z: p.z + dx * side, dx, dz }
      }
    : direct
  return { name, width, length, begin, end, pieces, frame, walkLift }
}

export function districtRoads() {
  const roads = surfaceStreets
    .map(({ name, width, points }) => streetLine(name, width, points))
    .filter((r) => r.length > 1)
  fitCurbs(roads)
  return roads
}
export type Road = ReturnType<typeof streetLine>

// Four banks of perpendicular stalls visible in the bundled corridor image,
// measured east and south from the Space Needle. North corners are clipped
// back from Broad Street and the existing building south of the lot.
export const parkingRows = [
  { south: 139.4, count: 6 },
  { south: 155.6, count: 9 },
  { south: 168.5, count: 13 },
  { south: 181.4, count: 13 },
]
export const stallWidth = 2.68,
  lotEast = 18.7

// OSM path records were exported without class tags. These open sections
// were checked against the corridor aerial, building outlines and landmark
// models. A negative index reverses a way. Clip a spur at its last junction.
type Link = number | [id: number, end: number]
const promenades: [width: number, ...links: Link[]][] = [
  [4.34, 4731, 4945, 5347],
  [4.84, 5346, 4967],
  [6.0, 4163, 3865, [3641, 2], 3669, 3933, 4027],
  [3.76, 3866, [3877, -1], 3878, 3896],
  [3.76, 3644, 3867],
  [3.91, 3650, 3906],
  [3.45, 3872, 4169],
  [4.11, 4187, 4184],
  [5.6, 4186],
  [3.12, 6207, 6422, 7089, 7095],
  [4.5, 6423],
  [4.36, 7085, 7093],
  [3.7, -7096],
  [3.8, 7098, -7108, -7109],
  [4.08, 7231, 7283],
]
export function campusWalks() {
  return promenades.flatMap(([width, ...links], i) => {
    const points: Point[] = []
    for (const link of links) {
      const [id, limit] = typeof link === 'number' ? [link, undefined] : link
      const way = paths[Math.abs(id)]?.slice(0, limit)
      if (!way?.length) return []
      if (id < 0) way.reverse()
      if (points.length && dist(points.at(-1)!, way[0]) > 1.4) return []
      points.push(...way)
    }
    return [streetLine('Walk ' + i, width, points, 0.044 + 0.001 * i)]
  })
}
