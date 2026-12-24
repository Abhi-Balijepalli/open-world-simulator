import { cos30 } from './elevation.ts'
import { streets } from './streets.ts'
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

const surfaceStreets = streets.filter(include)
function crossing(point: Point, name: string) {
  const meeting = surfaceStreets.filter(
    (r) =>
      r.name !== name && (dist(point, r.points[0]) < 1.1 || dist(point, r.points.at(-1)!) < 1.1),
  )
  if (!meeting.length) return { inset: 0, name: '' }
  const other = meeting.reduce((a, b) => (a.width > b.width ? a : b))
  return { inset: other.width * 0.5 + 1.4, name: other.name }
}

// Arc-length coordinates in meters, along and to the right of a centerline.
// The fixture mapper and vehicle simulation share this coordinate system.
export function districtRoads() {
  return surfaceStreets
    .map(({ name, width, points }) => {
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
      const begin = crossing(nodes[0], name),
        end = crossing(nodes.at(-1)!, name)
      const frame = (along: number, side: number) => {
        const seg = pieces.find((q) => q.end >= along) ?? pieces.at(-1)!
        const { a, dx, dz } = seg
        const u = along - seg.start
        return { x: a.x + u * dx - dz * side, z: a.z + u * dz + dx * side, dx, dz }
      }
      return { name, width, length, begin, end, pieces, frame }
    })
    .filter((r) => r.length > 1)
}
export type Road = ReturnType<typeof districtRoads>[number]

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
