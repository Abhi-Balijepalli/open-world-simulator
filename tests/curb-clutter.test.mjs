import test from 'node:test'
import assert from 'node:assert/strict'
import { levelPad, offset, patches, scatter } from '../src/curbClutter.ts'

// Stay on land at Broad Street but control the grade, curb edge and nearby frontage.
const broad = { x: -114, z: 133, dx: 1, dz: 0 }
const flat = { height: () => 17, kind: () => 'concrete' }
const slope = {
  ...flat,
  height: (x, z) => 17 + (x - broad.x) * 0.04 - (z - broad.z) * 0.015,
}
const empty = () => []
const wall = (start) => () => [
  {
    ring: [
      offset(broad, start, -5),
      offset(broad, 7, -5),
      offset(broad, 7, 5),
      offset(broad, start, 5),
    ],
  },
]
const patch = (seed, source = 'grate', cargo = []) => ({
  ...broad,
  y: 17,
  street: 'BROAD ST',
  seed,
  source,
  cargo,
})
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)

test('along and inward offsets turn with the curb on both sides of an oblique street', () => {
  const frame = { ...broad, dx: 0.8, dz: 0.6 }
  assert.deepEqual(offset(frame, 4, -3), { x: broad.x + 5, z: broad.z })
  assert.deepEqual(offset(frame, 3, 4), { x: broad.x, z: broad.z + 5 })
  assert.deepEqual(offset({ ...broad, dx: -1 }, 2, 1), offset(broad, -2, -1))
})

test('patch queries span negative cell boundaries and filter by circular distance', () => {
  const index = patches(2)
  const query = (r) => {
    const result = []
    index.nearby(broad, r, (p) => result.push(p.name))
    return result.sort()
  }
  index.add({ ...broad, name: 'here' })
  index.add({ ...offset(broad, -3, -4), name: 'edge' })
  index.add({ ...offset(broad, 4, 4), name: 'beyond' })
  assert.deepEqual(query(0), ['here'])
  assert.deepEqual(query(5), ['edge', 'here'])
  index.add({ ...offset(broad, -0.01, 0), name: 'across' })
  assert.deepEqual(query(0.1), ['across', 'here'])
})

test('concrete pads allow ordinary grades but reject steep planes and isolated steps', () => {
  const oblique = { ...broad, dx: -0.6, dz: 0.8 }
  assert.ok(levelPad(broad, flat, empty))
  assert.ok(levelPad(oblique, slope, empty))
  assert.ok(!levelPad(broad, { ...flat, height: (x) => 17 + (x - broad.x) * 0.16 }, empty))
  // A small ledge under one corner passes the grade limit alone.
  const ledge = { ...flat, height: (x, z) => (x < broad.x && z > broad.z ? 17.08 : 17) }
  assert.ok(!levelPad(broad, ledge, empty))
})

test('a pad needs continuous concrete and space between its edge and nearby walls', () => {
  assert.ok(!levelPad(broad, { ...flat, kind: () => 'asphalt' }, empty))
  const edge = { ...flat, kind: (x, z) => (z > broad.z + 0.4 ? 'ground' : 'concrete') }
  assert.ok(!levelPad(broad, edge, empty))
  assert.ok(!levelPad(broad, flat, wall(-2)))
  assert.ok(!levelPad(broad, flat, wall(0.8)))
  assert.ok(levelPad(broad, flat, wall(2)))
})

test('revisiting a patch restores its complete local scatter on sloped pavement', () => {
  const first = scatter(patch(91), slope, empty)
  assert.ok(first.length > 0)
  assert.notDeepEqual(scatter(patch(92), slope, empty), first)
  scatter(patch(91, 'stop'), flat, wall(0))
  assert.deepEqual(scatter(patch(91), slope, empty), first)
  for (const p of first) {
    assert.equal(p.y, slope.height(p.x, p.z))
    assert.ok(Number.isFinite(p.yaw) && p.size > 0 && p.tone >= 0 && p.tone <= 1)
  }
})

test('small litter stays on pavement and clear of walls, cargo and other pieces', () => {
  const cargo = [
    { ...broad, kind: 'recycling' },
    { ...offset(broad, -1.5, -0.85), kind: 'parcel' },
  ]
  const gutter = { ...flat, kind: (x, z) => (z < broad.z - 1 ? 'ground' : 'asphalt') }
  const kinds = new Set()
  for (let seed = 0; seed < 32; seed++) {
    const items = scatter(patch(seed, 'service', cargo), gutter, wall(1.6))
    for (const [i, p] of items.entries()) {
      kinds.add(p.kind)
      assert.equal(gutter.kind(p.x, p.z), 'asphalt')
      assert.ok(p.x <= broad.x + 1.5)
      assert.ok(distance(p, cargo[0]) >= 1.06)
      assert.ok(distance(p, cargo[1]) >= 0.32)
      for (const q of items.slice(0, i)) assert.ok(distance(p, q) >= 0.084)
    }
  }
  assert.ok(kinds.has('leaf') && kinds.size > 1)
})

test('litter avoids the curb lip and large height drops while using both sides of a low step', () => {
  const edge = broad.z - 0.2
  const curb = { ...flat, height: (x, z) => (z < edge ? 16.85 : 17) }
  const levels = new Set()
  for (let seed = 0; seed < 12; seed++) {
    for (const p of scatter(patch(seed), curb, empty)) {
      levels.add(p.y)
      assert.equal(p.y, curb.height(p.x, p.z))
      assert.ok(Math.abs(p.z - edge) >= (p.kind === 'bottle' ? 0.105 : 0.071))
    }
  }
  assert.deepEqual(levels, new Set([16.85, 17]))
  assert.deepEqual(scatter(patch(91), { ...flat, height: () => 16 }, empty), [])
})

test('a step along the direction of travel cannot split a piece of litter', () => {
  const step = { ...flat, height: (x) => (x < broad.x ? 16.85 : 17) }
  const items = scatter(patch(91), step, empty)
  assert.ok(items.length > 0)
  for (const p of items) {
    const reach = p.kind === 'bottle' ? 0.105 : 0.071
    assert.equal(step.height(p.x - reach), p.y)
    assert.equal(step.height(p.x + reach), p.y)
  }
})
