import { Vector3 } from 'three'
import { land, spawn, terrainHeight, type Point } from './world.ts'
import { streets } from './streets.ts'
import { margin } from './flightArea.ts'
import { surfaceLinks } from './distantStreets.ts'
import { districtRoads, streetLine } from './urbanNetwork.ts'
import { blocks, occupiedLots } from './curbFixtures.ts'

const ground = new Set([
  ...surfaceLinks.map((r) => r.points[0]),
  ...districtRoads().map((r) => r.pieces[0].a),
])
type Outline = { ring: Point[]; hp: number; passage?: { underside: number; supports: Point[][] } }

// Resolve both the map button and report links against the loaded footprints.
// Start above traffic, with a clear approach and space for a chase camera.
export function streetVisits(
  buildings: Outline[],
  elevation = terrainHeight,
  sightline?: (a: Vector3, b: Vector3) => number,
) {
  let lots: ReturnType<typeof occupiedLots<Outline>> | undefined
  const clear = (p: Point) => {
    if (!land(p.x, p.z) || margin(p).distance <= 8) return false
    for (const b of lots!(p)) {
      if (!b.hp || !blocks(p, b, 1.25)) continue
      if (!b.passage || b.hp !== 3 || b.passage.underside < elevation(p.x, p.z) + 5.25) return false
      if (b.passage.supports.some((ring) => blocks(p, { ring }, 1.25))) return false
    }
    return true
  }
  function section(id: number, at = 0.5) {
    const road = streets[id]
    if (!road || !ground.has(road.points[0])) return
    lots ??= occupiedLots(buildings, 1.25)
    const line = streetLine(road.name, road.width, road.points, 0, { begin: 0, end: 0 })
    if (line.length < 1) return
    const { length, frame } = line
    for (const u of [at, 0.35, 0.65, 0.18, 0.82, 0.05, 0.95]) {
      const d = length * u
      // Centerline first. On broad streets under an elevated guideway
      // a traffic lane may have a clear view past the line of columns.
      for (const side of sightline && road.width >= 10 ? [0, -3, 3] : [0]) {
        const p = frame(d, side)
        if (!clear(p)) continue
        const y = elevation(p.x, p.z)
        for (const direction of [1, -1]) {
          const dx = p.dx * direction,
            dz = p.dz * direction
          const along = (m: number) => ({ x: p.x + m * dx, z: p.z + m * dz })
          if (!clear(along(-6)) || !clear(along(8))) continue
          // Sample the actual view axis. A smooth grade at the origin can
          // conceal a steep terrain seam just ahead of a tunnel portal.
          const heights = [-8, -4, 0, 4, 8, 12, 16, 20, 24, 28].map((m) =>
            elevation(p.x + dx * m, p.z + dz * m),
          )
          if (heights.some((h, i) => i && Math.abs(h - heights[i - 1]) > 1.6)) continue
          const grade = (heights[4] - y) / 8
          if (sightline) {
            const a = new Vector3(p.x - dx * 7, y + 4.6 - grade * 7, p.z - dz * 7)
            const b = new Vector3(p.x + dx * 12, y + 3.65 + grade * 12, p.z + dz * 12)
            if (sightline(a, b) < a.distanceTo(b) - 0.001) continue
          }
          return {
            id,
            name: road.name,
            player: {
              ...spawn(),
              x: p.x,
              z: p.z,
              y: y + 3.65,
              yaw: Math.atan2(-dx, dz),
              pitch: Math.atan(grade) - 0.07,
            },
          }
        }
      }
    }
  }
  function nearest(name: string, p: Point) {
    const options: { d: number; id: number }[] = []
    for (const [id, road] of streets.entries()) {
      if (road.name !== name || !ground.has(road.points[0])) continue
      const a = road.points[0],
        b = road.points.at(-1)!
      options.push({ id, d: Math.hypot((a.x + b.x) * 0.5 - p.x, (a.z + b.z) * 0.5 - p.z) })
    }
    for (const { id } of options.sort((a, b) => a.d - b.d)) {
      const visit = section(id)
      if (visit) return visit
    }
  }
  return { section, nearest }
}
