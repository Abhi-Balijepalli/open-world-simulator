import type { Building } from './buildings.ts'
import { blocks, occupiedLots, type curbFixtures } from './curbFixtures.ts'
import { roadbeds } from './distantStreets.ts'
import { margin, perimeterPoints } from './flightArea.ts'
import { sharedStreetProfiles, streetKind } from './streetProfiles.ts'
import { streetLine } from './urbanNetwork.ts'
import { walkingLane, walkPose } from './urbanStride.ts'
import { grid, random, terrainHeight, type Point } from './world.ts'
import { urbanLand } from './urbanLand.ts'
import crowns from '../assets/vegetation/crowns.json' with { type: 'json' }
import northern from '../assets/vegetation/north-crowns.json' with { type: 'json' }

type Lot = Pick<Building, 'x' | 'z' | 'w' | 'd' | 'ring'>
type Lane = ReturnType<typeof walkingLane>
type Walker = {
  lane: Lane
  height: number
  index: number
  dye: number
  speed: number
  delay: number
  offset: number
  distance2: number
  last: number
}
type Group = Point & { radius: number; walkers: Walker[]; seen: number }
type Eye = Point & { y: number }
type Fixtures = ReturnType<typeof curbFixtures>

// Match the same crowns as vegetation.ts. Include even suppressed trees so
// swapping a building layer cannot put a walking route through a trunk.
function sidewalkClear(buildings: Lot[], fixtures?: Fixtures) {
  const radius = 1.53
  const lots = occupiedLots(buildings, radius)
  const obstacles = new Map<number, (Point & { radius2: number })[]>()
  function reserve(p: Point, width: number) {
    const item = { x: p.x, z: p.z, radius2: width ** 2 }
    for (let i = Math.floor((p.x - width) / 16); i <= Math.floor((p.x + width) / 16); i++)
      for (let j = Math.floor((p.z - width) / 16); j <= Math.floor((p.z + width) / 16); j++) {
        const key = i * 1024 + j
        let list = obstacles.get(key)
        if (!list) obstacles.set(key, (list = []))
        list.push(item)
      }
  }
  for (const layer of [crowns, northern])
    for (const [e, s] of layer) reserve(grid(47.6205 - s / 111200, -122.3493 + e / 75000), radius)
  if (fixtures) for (const layer of Object.values(fixtures)) for (const p of layer) reserve(p, 1.24)
  // A 16 m obstacle bucket fits entirely within one 32 m lot bucket.
  // Walk samples arrive in lane order, so reuse both lists between edges.
  let previous = Infinity
  let nearby: ReturnType<typeof obstacles.get>
  let candidates: Lot[] = []
  const map = sharedStreetProfiles()
  return (p: ReturnType<Lane['frame']>, y: number) => {
    const { x, z } = p
    if (margin(p).distance < -20) return false
    const bucket = Math.floor(x / 16) * 1024 + Math.floor(z / 16)
    if (previous !== bucket) {
      previous = bucket
      nearby = obstacles.get(bucket)
      candidates = lots(p)
    }
    if (nearby)
      for (const q of nearby) if ((q.x - x) ** 2 + (q.z - z) ** 2 < q.radius2) return false
    for (const b of candidates) {
      if (Math.abs(b.x - x) > b.w / 2 + radius || Math.abs(b.z - z) > b.d / 2 + radius) continue
      if (blocks(p, b, radius)) return false
    }
    const dx = -p.dz * 0.93,
      dz = p.dx * 0.93
    // Check both streams and their room to sidestep. The sidewalk strip
    // disappears where another carriageway cuts across this road.
    const left = terrainHeight(x + dx, z + dz),
      right = terrainHeight(x - dx, z - dz)
    if (Math.abs(left - right) > 0.25 || Math.abs(left + right - 2 * y) > 0.115) return false
    // The DEM can change slope within a single stride. Check both
    // walking tracks, including the half metre before and after each step.
    for (const side of [-0.38, 0.38]) {
      const u = x - p.dz * side,
        v = z + p.dx * side
      const h = terrainHeight(u, v)
      if (
        Math.abs(terrainHeight(u + p.dx * 0.5, v + p.dz * 0.5) - h) > 0.091 ||
        Math.abs(terrainHeight(u - p.dx * 0.5, v - p.dz * 0.5) - h) > 0.091
      )
        return false
    }
    return (
      streetKind(map, x + dx, z + dz) === 'concrete' &&
      streetKind(map, x - dx, z - dz) === 'concrete' &&
      urbanLand(x, z)
    )
  }
}

// One bit per 3 m reservation cell. The grid is rotated relative to the
// flight area, so bound every corner by its distance from the origin.
// Include the 20 m margin in each direction used by sidewalkClear.
const half = Math.ceil((32 + Math.max(...perimeterPoints.map(([x, z]) => Math.hypot(x, z)))) / 3)
const spanCells = 2 * half
const key = (p: Point) => (Math.floor(p.x / 3) + half) * spanCells + Math.floor(p.z / 3) + half

// The painted curb has 3.1 m of concrete behind it. Leave the first
// 0.8 m to street furniture. Keep U-turns back from every marked crossing.
function spans(center: Lane, clear: ReturnType<typeof sidewalkClear>, claimed: Uint32Array) {
  // Acute forks and parallel carriageways may describe the same strip.
  // Reserve only sections that will actually have pedestrians.
  const samples: number[] = []
  const lanes: Lane[] = []
  let from = 0,
    height = NaN
  for (let d = 0; d <= center.span; d++) {
    const p = center.frame(d, 1, 2)
    const y = terrainHeight(p.x, p.z)
    const k = key(p)
    samples.push(k)
    const pass = Math.abs(y - height) < 0.16 && !(claimed[k >>> 5] & (1 << (k & 31))) && clear(p, y)
    height = y
    if (pass && d + 1 <= center.span) continue
    const start = from,
      span = d - start - 2
    if (span >= 19) {
      for (let i = start; i <= start + span; i++) {
        const k = samples[i]
        claimed[k >>> 5] |= 1 << (k & 31)
      }
      lanes.push({
        span,
        frame(s: number, sign: number, turn: number) {
          const p = center.frame(start + s, sign, turn)
          const shift = sign * 0.38 * Math.min(1, turn / 1.12)
          return { ...p, x: p.x - p.dz * shift, z: p.z + p.dx * shift }
        },
      })
    }
    from = d + 2
  }
  return lanes
}

// A common pace per run keeps groups from passing through one another.
// The two directions follow parallel tracks. Some visitors travel in pairs
// with staggered steps and different silhouettes.
function crew(lane: Lane, spacing: number, styles: number, colors: number, rand: () => number) {
  const speed = 1.03 + 0.57 * rand()
  const n = Math.max(1, Math.round(lane.span / spacing))
  const step = (2 * lane.span) / n
  const group: Walker[] = []
  function add(delay: number, index: number) {
    group.push({
      lane,
      delay,
      index,
      speed,
      dye: Math.floor(rand() * colors),
      height: 0.89 + rand() * 0.187,
      offset: 0,
      distance2: 0,
      last: -1,
    })
  }
  for (let i = 0; i < n; i++) {
    const delay = step * (i + rand() * 0.69)
    const index = Math.floor(rand() * styles)
    add(delay, index)
    if (rand() < 0.24) add(delay + 2.15 + rand() * 1.68, (index + 1) % styles)
  }
  // A pair with this strip to themselves can stroll abreast.
  if (n === 1 && group.length === 2) {
    const [a, b] = group
    b.delay = a.delay + (b.delay - a.delay) * 0.14
    a.lane = { span: lane.span, frame: (s: number) => lane.frame(s, -1, 2) }
    b.lane = { span: lane.span, frame: (s: number) => lane.frame(s, 1, 2) }
  }
  return group
}

const cell = 96
function visit(x: number, z: number, r: number, fn: (key: number) => void) {
  for (let i = Math.floor((x - r) / cell); i <= Math.floor((x + r) / cell); i++)
    for (let j = Math.floor((z - r) / cell); j <= Math.floor((z + r) / cell); j++) fn(i * 1024 + j)
}

export const walkerBudget = [28, 46, 68, 88]

export function neighborhoodWalks(
  buildings: Lot[],
  occupied: Set<Point>,
  styles: number,
  colors: number,
  fixtures?: Fixtures,
) {
  const clear = sidewalkClear(buildings, fixtures)
  const cells = new Map<number, Group[]>()
  const names = new Set<string>()
  const claimed = new Uint32Array(Math.ceil((spanCells * spanCells) / 32))
  let eligibleLinks = 0,
    walkedLinks = 0,
    sidewalk = 0,
    population = 0
  for (const bed of roadbeds) {
    const { name, width, points, begin, end, length } = bed
    if (
      occupied.has(points[0]) ||
      length < begin + end + 35 ||
      /\b(BR|FLYOVER|AL|ACCESS)\b|^AURORA AVE N/.test(name)
    )
      continue
    const road = streetLine(name, width, points, 0, bed)
    const mid = road.frame(road.length * 0.5, 0)
    if (margin(mid).distance < -20) continue
    eligibleLinks++
    const busy =
      /PIKE|PINE|MARKET|BALLARD AVE|LEARY|ALASKAN|FREMONT AVE|QUEEN ANNE AVE|^BROADWAY/.test(name)
    const spacing = busy ? 20 : width >= 12 ? 30 : 47
    const before = population
    const rand = random(Math.round(mid.x * 92113 + mid.z * 17947))
    for (const sign of [-1, 1]) {
      const center = walkingLane(road, sign * (width * 0.5 + 1.72))
      for (const lane of spans(center, clear, claimed)) {
        const { x, z } = lane.frame(lane.span / 2, 1, 2)
        const walkers = crew(lane, spacing, styles, colors, rand)
        const group = { x, z, radius: lane.span / 2 + 1, walkers, seen: 0 }
        visit(x, z, group.radius, (key) => {
          let list = cells.get(key)
          if (!list) cells.set(key, (list = []))
          list.push(group)
        })
        sidewalk += lane.span
        population += walkers.length
      }
    }
    if (population !== before) {
      walkedLinks++
      names.add(name)
    }
  }
  const info = {
    eligibleLinks,
    walkedLinks,
    streetNames: names.size,
    sidewalkKm: sidewalk / 1000,
    population,
  }
  const list: Walker[] = []
  let frame = 0
  function stream({ x, y, z }: Eye, t: number, quality: number) {
    // Keep local crowd simulation independent of the number of mapped
    // links. Absolute travel time preserves gait through loading and return.
    list.length = 0
    const reach = [76, 102, 137, 166][quality]
    frame++
    visit(x, z, reach, (key) => {
      const groups = cells.get(key)
      if (!groups) return
      for (const g of groups) {
        if (g.seen === frame) continue
        g.seen = frame
        if ((x - g.x) ** 2 + (z - g.z) ** 2 > (reach + g.radius) ** 2) continue
        for (const person of g.walkers) {
          const p = walkPose(person, person.delay + t * person.speed)
          const distance2 =
            (p.x - x) ** 2 + (p.z - z) ** 2 + ((terrainHeight(p.x, p.z) - y) * 0.65) ** 2
          if (distance2 >= reach ** 2) continue
          person.distance2 = distance2
          list.push(person)
        }
      }
    })
    const limit = walkerBudget[quality]
    if (list.length > limit) {
      list.sort((a, b) => a.distance2 - b.distance2)
      list.length = limit
    }
    for (const person of list) {
      if (person.last !== frame - 1) person.offset = 0
      person.last = frame
    }
    return list
  }
  return { info, stream }
}
