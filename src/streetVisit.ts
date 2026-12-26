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
  // A storefront point usually lies inside the building. Try the closest
  // point on each nearby surface link, keeping the same flight clearance
  // tests used by street visits. Reject links whose safe end is too far.
  function approach(shop: Point) {
    const options: { d: number; id: number; at: number }[] = []
    for (const [id, road] of streets.entries()) {
      if (!ground.has(road.points[0])) continue
      let best = 115,
        along = 0,
        length = 0
      for (let i = 1; i < road.points.length; i++) {
        const a = road.points[i - 1],
          b = road.points[i]
        const dx = b.x - a.x,
          dz = b.z - a.z,
          len = Math.hypot(dx, dz)
        if (!len) continue
        const u = Math.max(
          0,
          Math.min(1, ((shop.x - a.x) * dx + (shop.z - a.z) * dz) / (len * len)),
        )
        const d = Math.hypot(shop.x - a.x - u * dx, shop.z - a.z - u * dz)
        if (d < best) {
          best = d
          along = length + u * len
        }
        length += len
      }
      if (best < 115 && length > 0) options.push({ id, d: best, at: along / length })
    }
    let closest = 120,
      result: ReturnType<typeof section>
    for (const o of options.sort((a, b) => a.d - b.d)) {
      if (o.d >= closest) break
      const visit = section(o.id, o.at)
      if (!visit) continue
      const distance = Math.hypot(shop.x - visit.player.x, shop.z - visit.player.z)
      if (distance < closest) {
        closest = distance
        result = visit
      }
    }
    // Turn toward the storefront while preserving the safe lane approach
    // when there is a wall or tunnel directly behind the pilot.
    if (result && closest > 2) {
      const p = result.player
      const dx = (shop.x - p.x) / closest,
        dz = (shop.z - p.z) / closest
      const from = new Vector3(p.x, p.y + 0.4, p.z)
      const behind = new Vector3(p.x - 5 * dx, p.y + 1, p.z - 5 * dz)
      if (!sightline || sightline(from, behind) > 2.3) {
        p.yaw = Math.atan2(-dx, dz)
        p.pitch = -Math.atan2(1.05, closest)
      }
    }
    return result
  }
  return { section, nearest, approach }
}
