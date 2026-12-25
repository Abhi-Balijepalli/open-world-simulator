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
export function streetVisits(buildings: Outline[], elevation = terrainHeight) {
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
      const p = frame(d, 0)
      if (!clear(p)) continue
      for (const direction of [1, -1]) {
        const a = frame(d - 5 * direction, 0),
          b = frame(d + 8 * direction, 0)
        if (!clear(a) || !clear(b)) continue
        const y = elevation(p.x, p.z)
        const grade = (elevation(b.x, b.z) - y) / 8
        return {
          id,
          name: road.name,
          player: {
            ...spawn(),
            x: p.x,
            z: p.z,
            y: y + 3.65,
            yaw: Math.atan2(-p.dx * direction, p.dz * direction),
            pitch: Math.atan(grade) - 0.07,
          },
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
