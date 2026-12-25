import test from 'node:test'
import assert from 'node:assert/strict'
import { northFootprints } from '../src/footprints.ts'
import { foundation } from '../src/foundation.ts'
import { grid, inside, spawn } from '../src/world.ts'
import { pioneerCollective, pioneerDeck } from '../src/pioneerCollective.ts'
import { collisionGrid, footHeight, moveAgainstBuildings, radius } from '../src/structure.ts'
import { displayWindows } from '../src/frontageLight.ts'

const [h, outline] = northFootprints[1987]
const ring = outline.map(([lat, lon]) => grid(lat, lon))
const { base, bottom } = foundation(ring, 915.35, -5302.49, h)

function build() {
  // Simulate an earlier building already occupying the first district vertex.
  const g = {
    positions: [0, 0, 0],
    uv: [0, 0],
    colors: [0, 0, 0],
    faces: Array.from({ length: 8 }, () => []),
  }
  const fixtures = []
  pioneerCollective(g, ring, base, h, bottom, fixtures)
  return { ...g, fixtures }
}

test('Tommer corner and roof setbacks match the 5101 14th Ave NW lot', () => {
  assert.equal(h, 17)
  assert.deepEqual(outline[0], [47.665796, -122.373839])
  const { positions } = build()
  let low = Infinity,
    high = -Infinity,
    east = -Infinity,
    north = -Infinity
  for (let i = 3; i < positions.length; i += 3) {
    const x = positions[i] - ring[1].x,
      z = positions[i + 2] - ring[1].z
    const y = positions[i + 1]
    low = Math.min(low, y)
    high = Math.max(high, y)
    if (y < base + 16.9) continue
    east = Math.max(east, Math.sqrt(0.75) * x + 0.5 * z)
    north = Math.max(north, 0.5 * x - Math.sqrt(0.75) * z)
  }
  assert.equal(low, bottom)
  assert.equal(high, base + h)
  assert.ok(east > 20 && east < 22)
  assert.ok(north > 20 && north < 22)
})

test('office glass, tenant lettering and sidewalk lighting share one damage range', () => {
  const { positions, uv, colors, faces } = build()
  assert.equal(positions.length, colors.length)
  assert.equal(positions.length / 3, uv.length / 2)
  assert.ok(positions.every(Number.isFinite))
  assert.ok(faces[6].length > 0 && faces[0].length > 0)
  const windows = displayWindows(faces[7], 0, positions, uv)
  assert.equal(windows.length, 28)
  const [shelfLeft, shelfRight] = faces[7].slice(12, 24).filter((_, i) => i % 6 === 0)
  const seam = uv[shelfRight * 2] - uv[(shelfLeft + 1) * 2]
  assert.ok(seam > 0 && seam < 0.004)
  assert.ok(new Set(windows.map((w) => w.tile)).size >= 6)
  // The patio and planting leave the rest of the sidewalk free.
  let east = -Infinity
  for (let i = 3; i < positions.length; i += 3) {
    const u = (positions[i] - ring[0].x) * Math.sqrt(0.75) + (positions[i + 2] - ring[0].z) * 0.5
    east = Math.max(east, u)
  }
  assert.ok(east < 2.42)
  for (const group of faces)
    for (const index of group) assert.ok(index >= 1 && index < positions.length / 3)
  assert.ok(faces.reduce((n, group) => n + group.length / 3, 0) < 12000)
})

function local(east, north, y) {
  return {
    x: ring[1].x + east * Math.sqrt(0.75) + north / 2,
    z: ring[1].z + east / 2 - north * Math.sqrt(0.75),
    y: base + y,
  }
}

function building() {
  const { fixtures } = build()
  return {
    x: 915.35,
    z: -5302.49,
    w: 37.71,
    d: 37.5,
    h: pioneerDeck(h),
    hp: 3,
    base,
    ring,
    fixtures,
  }
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b)

test('flight lands on the east deck, higher office, canopy and plant independently', () => {
  const b = building()
  for (const fixture of b.fixtures) {
    assert.ok(fixture.base >= base + b.h)
    assert.ok(fixture.ring.every((p) => inside(ring, p)))
  }
  const sweep = collisionGrid([b])
  function landing(x, z) {
    const hit = sweep(local(x, z, 32), local(x, z, 0))
    assert.equal(hit.ny, 1)
    return 32 * (1 - hit.t) - footHeight
  }
  near(landing(24, 10), 12.9)
  near(landing(10, 10), 17)
  near(landing(8, 1), 17)
  near(landing(26, 24), 16.32)
  near(landing(12, 23.2), 14.23)
  const intact = b.fixtures
  b.fixtures = undefined
  near(landing(10, 10), 12.9)
  b.fixtures = intact
  near(landing(10, 10), 17)
  b.hp = 0
  assert.equal(sweep(local(10, 10, 32), local(10, 10, 0)).index, -1)
})

test('the suit can traverse the covered terrace, hit the ceiling and stop at the penthouse wall', () => {
  const b = building()
  const sweep = collisionGrid([b])
  const level = b.h + footHeight
  const from = local(24, 1.15, level)
  const along = sweep(from, local(1, 1.15, level))
  assert.equal(along.ny, 1)
  assert.equal(along.t, 1)
  const ceiling = sweep(local(12, 1.15, level), local(12, 1.15, 21))
  assert.equal(ceiling.ny, -1)
  near(level + (21 - level) * ceiling.t + footHeight, 16.75)
  const walk = local(24, 10, level)
  const player = { ...spawn(), ...local(18, 10, level), vx: -Math.sqrt(0.75), vy: 0, vz: -0.5 }
  moveAgainstBuildings(player, walk, sweep, () => assert.fail('walking damaged the building'))
  const width = Math.hypot(ring[0].x - ring[1].x, ring[0].z - ring[1].z)
  near(Math.hypot(walk.x - player.x, walk.z - player.z), 24 - (width - 6.7) - radius)
  assert.ok(player.grounded)
  const rail = sweep(local(24, 10, level), local(31, 10, level))
  near(rail.t * 7, width - 0.17 - 24 - radius)
  // A point ray high enough to pass above the guard should have no contact.
  assert.equal(sweep(local(24, 10, 15), local(31, 10, 15), 0, 0).index, -1)
})
