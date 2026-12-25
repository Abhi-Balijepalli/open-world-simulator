import { roadbeds } from './distantStreets.ts'
import { streetLine, type Road } from './urbanNetwork.ts'
import { circuits, type Circuit, type Waypoint } from './urbanRoutes.ts'
import { viewpoints } from './viewpoints.ts'
import { walkingLane } from './urbanStride.ts'
import { grid, random, terrainHeight, type Point } from './world.ts'
import { sharedStreetProfiles, streetKind } from './streetProfiles.ts'
import crowns from '../assets/vegetation/crowns.json' with { type: 'json' }
import northern from '../assets/vegetation/north-crowns.json' with { type: 'json' }

// Directions follow ONEWAYDIR in the same SDOT GeoPackage as streets.json.
// In particular, take Ballard north from Vernon, Fifth and Second south,
// Fourth north, Pike east and Seneca and Madison west. These circuits
// never enter the bridge lanes or Seattle Center streets.
const loops: Waypoint[][] = [
  [
    [397, -5350, 'BALLARD AVE NW'],
    [284, -6021, 'NW MARKET ST'],
    [371, -5971, 'LEARY AVE NW'],
    [489, -5297, '17TH AVE NW'],
    [476, -5274, 'NW 48TH ST'],
  ],
  [
    [347, 1462, '5TH AVE'],
    [358, 1814, 'SENECA ST'],
    [260, 1817, '4TH AVE'],
    [249, 1465, 'PIKE ST'],
  ],
  [
    [-45, 1474, 'PIKE ST'],
    [53, 1471, '2ND AVE'],
    [70, 2010, 'MADISON ST'],
    [-29, 2013, '1ST AVE'],
  ],
  // Clockwise turns keep cars on the near side of 15th, Dravus and
  // Queen Anne Avenue. All three loops follow two-way SDOT links.
  [
    [931, -5265, 'NW 51ST ST'],
    [760, -5364, '15TH AVE NW'],
    [842, -5504, 'NW 53RD ST'],
    [1012, -5406, '14TH AVE NW'],
  ],
  [
    [-422, -3710, '17TH AVE W'],
    [-371, -3804, 'W DRAVUS ST'],
    [-281, -3753, '16TH AVE W'],
    [-336, -3657, 'W BARRETT N ST'],
  ],
  [
    [68, -1478, '1ST AVE W'],
    [137, -1594, 'W GARFIELD ST'],
    [224, -1543, 'QUEEN ANNE AVE N'],
    [170, -1419, 'W GALER ST'],
  ],
]

// Use the same centerlines and curb setbacks that the terrain draws. Limit
// the extra arc-length tables to links on these short, disconnected loops.
export function shoppingRoads() {
  const blocks = loops.flatMap((loop) =>
    loop.map(([x, z, name], i) => {
      const [u, v] = loop[(i + 1) % loop.length]
      return {
        name,
        left: Math.min(x, u) - 22,
        right: Math.max(x, u) + 22,
        north: Math.min(z, v) - 22,
        south: Math.max(z, v) + 22,
      }
    }),
  )
  const traffic = roadbeds.filter((r) =>
    blocks.some(
      (b) =>
        r.name === b.name &&
        r.points.every((p) => p.x > b.left && p.x < b.right && p.z > b.north && p.z < b.south),
    ),
  )
  // Both sides of the Market Street viewpoint continue beyond the
  // junction where vehicles turn south onto Leary.
  const market = roadbeds.filter(
    (r) =>
      (r.name === '22ND AVE NW' || r.name === 'NW MARKET ST') &&
      !traffic.includes(r) &&
      r.points.some((p) => Math.hypot(p.x - 371, p.z + 5971) < 1),
  )
  return [...traffic, ...market].map((r) => streetLine(r.name, r.width, r.points, 0, r))
}

// At street corners the terrain can erase a strip of concrete. Test the
// entire walking strip against the same map as the pavement renderer, and
// split it around tree wells and slopes unsuitable for a normal gait.
function sidewalks(road: Road, side: number, trees: Point[]) {
  const center = walkingLane(road, side * (road.width * 0.5 + 1.44))
  const map = sharedStreetProfiles()
  const end = road.frame(road.length, 0)
  // The east front at 22nd Ave projects past the regular storefront line.
  const length =
    center.span -
    (road.name === 'BALLARD AVE NW' && side === 1 && Math.hypot(end.x - 313, end.z + 5872) < 1
      ? 16
      : 0)
  const segments: { from: number; span: number }[] = []
  let from = 1,
    height = NaN
  for (let d = 0; d <= length; d += 0.5) {
    const p = center.frame(d, 1, 2)
    const y = terrainHeight(p.x, p.z)
    const clear =
      Math.abs(y - height) < 0.105 &&
      streetKind(map, p.x - 0.44 * p.dz, p.z + 0.44 * p.dx) === 'concrete' &&
      streetKind(map, p.x + 0.44 * p.dz, p.z - 0.44 * p.dx) === 'concrete' &&
      !trees.some((t) => (t.x - p.x) ** 2 + (t.z - p.z) ** 2 < 1.1)
    height = y
    if (clear && d + 0.5 <= length) continue
    if (d - from > 26) segments.push({ from, span: d - from - 1 })
    from = d + 1.5
  }
  return segments.map(({ from, span }) => ({
    span,
    frame: (distance: number, sign: number, turn: number) => {
      const p = center.frame(distance + from, sign, turn)
      // Ease opposing streams back together through each turnaround.
      const shift = 0.35 * sign * Math.min(1, turn / 1.9)
      return { ...p, x: p.x - p.dz * shift, z: p.z + p.dx * shift }
    },
  }))
}

// Sample bend radius before play. Limit lateral acceleration to 3 m/s²
// and propagate the required braking distance backwards around the circuit.
function cornerSpeed(route: Circuit) {
  const n = Math.ceil(route.length)
  const ds = route.length / n
  const limits = new Float32Array(n)
  const max = route.curve.points[0].z < 0 ? 8.8 : 10.9
  const target = route.cars.map((c) => Math.min(max, c.cruise))
  let prev = route.curve.getTangentAt((n - 1) / n)
  for (let i = 0; i < n; i++) {
    const dir = route.curve.getTangentAt(i / n)
    limits[i] = Math.min(max, Math.sqrt((3 * ds) / Math.max(0.001, prev.angleTo(dir))))
    prev = dir
  }
  const braking = Math.ceil((max * max) / (2 * 2.8 * ds))
  for (let i = n + braking; i >= 0; i--) {
    const next = limits[(i + 1) % n]
    limits[i % n] = Math.min(limits[i % n], Math.sqrt(next * next + 2 * 2.8 * ds))
  }
  return () => {
    for (const [index, car] of route.cars.entries()) {
      car.cruise = Math.min(target[index], limits[Math.floor(car.at / ds)])
    }
  }
}

// Leave room for a chase camera behind a street-level start and an
// unobstructed 20 m takeoff run ahead, including a parked vehicle's length.
function clearStart(p: Point) {
  return viewpoints.every(({ player }) => {
    const x = p.x - player.x,
      z = p.z - player.z
    const c = Math.cos(player.yaw),
      s = Math.sin(player.yaw)
    const along = z * c - x * s
    return along < -9 || along > 23 || Math.abs(x * c + z * s) > 4
  })
}

export function shopTraffic(wardrobe: number) {
  const roads = shoppingRoads()
  const routes = circuits(roads, loops)
  const approach = routes.map(cornerSpeed)
  const stems: Point[] = []
  // Use the canopy's survey coordinates, including conservative clearance
  // around any trunks later suppressed by imported buildings.
  for (const layer of [crowns, northern])
    for (const [e, s] of layer) {
      const p = grid(47.6205 - s / 111200, -122.3493 + e / 75000)
      if (p.x > -100 && p.x < 550 && ((p.z > 1400 && p.z < 2100) || (p.z > -6100 && p.z < -5100)))
        stems.push(p)
    }
  const rand = random(1971)
  const parking = random(882)
  const outfit = random(4054)
  const parked: { frame: ReturnType<Road['frame']>; sign: number }[] = []
  const occupied = new Set<Point>()
  const walkers = roads.flatMap((road) => {
    const room = road.length - road.begin.inset - road.end.inset
    if (
      room < 42 ||
      road.width > 20 ||
      !/^(BALLARD AVE NW|LEARY AVE NW|NW MARKET ST|22ND AVE NW|1ST AVE|2ND AVE|4TH AVE|5TH AVE|PIKE ST)$/.test(
        road.name,
      )
    )
      return []
    const center = road.frame(road.length / 2, 0)
    const bounds = { x: center.x, z: center.z, r: road.length / 2 + road.width }
    const trees = stems.filter((t) => (t.x - center.x) ** 2 + (t.z - center.z) ** 2 < bounds.r ** 2)
    return [-1, 1].flatMap((side) => {
      // Leave shops and crossings visible, and skip narrow or divided links.
      if (
        road.width >= 14 &&
        road.width < 19 &&
        road.name !== '2ND AVE' &&
        road.name !== 'NW MARKET ST'
      ) {
        for (let s = road.begin.inset + 19; s < road.length - road.end.inset - 18; s += 12.5) {
          if (parking() < 0.74) continue
          const frame = road.frame(s, side * (road.width / 2 - 1.42))
          if (!clearStart(frame)) continue
          const sign = road.name === 'BALLARD AVE NW' || road.name === '4TH AVE' ? 1 : side
          parked.push({ frame, sign })
        }
      }
      return sidewalks(road, side, trees).flatMap((lane) => {
        occupied.add(road.pieces[0].a)
        const speed = 1.08 + rand() * 0.4
        const count = Math.max(2, Math.round(lane.span / 24))
        const first = Math.floor(outfit() * wardrobe)
        return Array.from({ length: count }, (_, i) => ({
          lane,
          bounds,
          speed,
          delay: (2 * lane.span * (i + 0.14 + rand() * 0.67)) / count,
          height: 0.909 + rand() * 0.157,
          index: (first + i) % wardrobe,
          offset: 0,
        }))
      })
    })
  })
  return {
    routes,
    walkers,
    parked,
    occupied,
    approach() {
      for (const slow of approach) slow()
    },
  }
}
