import test from 'node:test'
import assert from 'node:assert/strict'
import { marketWalkers } from '../src/marketWalkers.ts'
import { walkPose } from '../src/urbanStride.ts'
import { footprints } from '../src/footprints.ts'
import { streetEnvelope } from '../src/passages.ts'
import { grid, terrainHeight, inside } from '../src/world.ts'
import { blocks } from '../src/curbFixtures.ts'
import { businessesAt } from '../src/businesses.ts'
import { postAlleyFront } from '../src/pikePostAlley.ts'

test('Post Alley visitors have room on both sides of the walking route past the café tables', () => {
  const ring = footprints[4441][1].map(([lat, lon]) => grid(lat, lon))
  const g = { positions: [], colors: [], uv: [], faces: Array.from({ length: 8 }, () => []) }
  postAlleyFront(g, ring, businessesAt(0, 4441))
  // Combine all patio trim under head height into one conservative envelope.
  const furniture = []
  for (const i of g.faces[5]) {
    const [x, y, z] = g.positions.slice(i * 3, i * 3 + 3)
    if (z > 1373 && z < 1378 && x < -95.5 && y < terrainHeight(x, z) + 2.05)
      furniture.push({ x, z })
  }
  assert.ok(furniture.length > 100)
  const west = Math.min(...furniture.map((p) => p.x))
  const north = Math.min(...furniture.map((p) => p.z))
  const south = Math.max(...furniture.map((p) => p.z))
  let passes = 0
  const visitors = marketWalkers(6)
  for (const lane of new Set(visitors.map((p) => p.lane))) {
    const visitor = visitors.find((p) => p.lane === lane)
    for (let d = 0; d < 2 * lane.span; d += 0.1) {
      const p = walkPose(visitor, d)
      if (p.z < north - 0.56 || p.z > south + 0.56 || p.x < west - 5) continue
      assert.ok(p.x < west - 0.56)
      passes++
    }
  }
  assert.ok(passes > 60)
})

test('Pike Place visitors can walk both sides of the brick street and Post Alley without crossing shop walls', () => {
  const lots = []
  for (const [i, [, outline]] of footprints.entries()) {
    const ring = outline.map(([a, b]) => grid(a, b))
    if (!ring.some((v) => v.x > -257 && v.x < 0 && v.z > 1130 && v.z < 1550)) continue
    const lot = streetEnvelope(i, false, outline[0])
    if (lot?.passage) {
      for (const support of lot.passage.supports) lots.push({ i, ring: support })
    } else lots.push({ i, ring: lot?.ring ?? ring })
  }
  const people = marketWalkers(6)
  const lanes = [...new Set(people.map((p) => p.lane))]
  assert.equal(lanes.length, 3)
  for (const lane of lanes) {
    const person = people.find((p) => p.lane === lane)
    let previous
    for (let d = 0; d < 2 * lane.span; d += 0.25) {
      const p = walkPose(person, d)
      const wall = lots.find((lot) => inside(lot.ring, p) || blocks(p, lot, 0.56))
      assert.ok(!wall, 'lot ' + wall?.i + ' at ' + p.x + ' ' + p.z)
      const y = terrainHeight(p.x, p.z)
      if (previous) assert.ok(Math.abs(y - previous) < 0.082)
      previous = y
    }
  }
})
