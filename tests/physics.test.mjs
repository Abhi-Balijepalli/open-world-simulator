import { test } from 'node:test'
import assert from 'node:assert/strict'
import { move, spawn } from '../src/world.ts'
import {
  collisionGrid,
  moveAgainstBuildings,
  damageJournal,
  integrity,
  redistribute,
  structureKey,
  footHeight,
  radius,
} from '../src/structure.ts'

function rectangle(x = 64, w = 8) {
  return {
    x,
    z: 0,
    w,
    d: 10,
    h: 12,
    base: 20,
    hp: 3,
    ring: [
      { x: x - w / 2, z: -5 },
      { x: x + w / 2, z: -5 },
      { x: x + w / 2, z: 5 },
      { x: x - w / 2, z: 5 },
    ],
  }
}
const point = (x, y = 25, z = 0) => ({ x, y, z })
test('sweep catches the first thin wall at a cell boundary, even during overflight or after collapse', () => {
  const b = rectangle(64, 0.1)
  const sweep = collisionGrid([rectangle(72), b])
  const hit = sweep(point(50), point(84))
  assert.equal(hit.index, 1)
  assert.equal(hit.nx, -1)
  assert.ok(Math.abs(hit.t * 34 + 50 - (63.95 - radius)) < 1e-6)
  assert.equal(sweep(point(50, 35), point(84, 35)).index, -1)
  assert.equal(sweep(point(50, 38), point(84, 20)).index, 1)
  b.hp = 0
  assert.equal(sweep(point(50), point(84)).index, 0)
})
test('suit sweeps against round corners and can slide along a wall or leave it', () => {
  const sweep = collisionGrid([rectangle()])
  const hit = sweep(point(50, 25, 5.2), point(66, 25, 5.2))
  assert.ok(hit.nx < 0 && hit.nz > 0)
  assert.ok(Math.abs(Math.hypot(hit.nx, hit.nz) - 1) < 1e-8)
  assert.equal(sweep(point(60 - radius, 25, -3), point(60 - radius, 25, 2)).index, -1)
  assert.equal(sweep(point(60 - radius), point(51)).index, -1)
})
test('roof catches a fast dive, retains a landed player, and releases the edge', () => {
  const sweep = collisionGrid([rectangle()])
  const y = 32 + footHeight
  const hit = sweep(point(64, 83), point(64, -2))
  assert.equal(hit.ny, 1)
  assert.ok(Math.abs(83 - 85 * hit.t - y) < 1e-5)
  assert.equal(sweep(point(64, y), point(65, y)).ny, 1)
  assert.equal(sweep(point(64, y), point(65, y + 1)).index, -1)
  assert.equal(sweep(point(67.95, y), point(68.5, y)).index, -1)
})
test('downward thrust beginning exactly at roof height cannot tunnel through the next step', () => {
  const block = { ...rectangle(), base: 80 }
  const sweep = collisionGrid([block])
  const y = block.base + block.h + footHeight
  const p = { ...spawn(), ...point(block.x, y), yaw: 0 }
  function step(forward, vertical) {
    const previous = { ...p }
    move(p, forward, 0, vertical, false, 1 / 120)
    moveAgainstBuildings(p, previous, sweep, () => assert.fail('unexpected impact'))
  }
  for (let i = 0; i < 120; i++) {
    step(0, -1)
    assert.equal(p.y, y)
    assert.equal(p.grounded, true)
    assert.equal(p.vy, 0)
  }
  for (let i = 0; i < 360 && p.grounded; i++) step(1, 0)
  assert.ok(p.z > block.d / 2)
  assert.equal(p.grounded, false)
  step(0, -1)
  assert.ok(p.y < y)
})
test('a failed column redistributes load to adjacent supports, including across the wrap', () => {
  assert.deepEqual(redistribute([0, 1, 1, 1, 1, 1, 1, 1]), [1, 2, 3, 4, 5, 6, 7])
  assert.deepEqual(redistribute([0, 0.6, 1, 1, 1, 1, 1, 0.6]), [])
  const b = rectangle()
  const pulse = { ...point(60), joules: 450000 }
  const health = integrity(b, [pulse])
  assert.ok(health > 0 && health < 1)
  assert.ok(integrity(b, [pulse, pulse]) < health)
  assert.equal(integrity(b, [pulse, pulse, pulse, pulse]), 0)
  assert.ok(integrity(b, [pulse, { ...pulse, x: 68 }]) > 0)
})
test('save identities match unchanged geometry and quarantine altered footprints', () => {
  const b = rectangle()
  assert.equal(structureKey(b), structureKey({ ...rectangle(), hp: 0 }))
  assert.notEqual(structureKey(b), structureKey(rectangle(64, 8.1)))
  assert.notEqual(structureKey(b), structureKey({ ...b, h: 24 }))
})

import { ShapeUtils, Vector2 } from 'three'
import { cutFace, shellGeometry, crush } from '../src/fracture.ts'

test('fracture cuts conserve the original surface area even across a facade corner', () => {
  const square = (x, y, r) => [
    new Vector2(x - r, y - r),
    new Vector2(x + r, y - r),
    new Vector2(x + r, y + r),
    new Vector2(x - r, y + r),
  ]
  for (const [x, expected] of [
    [0, 4],
    [5, 2],
    [8, 0],
  ]) {
    const { pieces, center } = cutFace(square(0, 0, 5), square(x, 0, 1))
    assert.equal(ShapeUtils.area(center), expected)
    assert.equal(pieces.reduce((total, poly) => total + ShapeUtils.area(poly), 0) + expected, 100)
  }
})
test('a hit reveals a recessed core and leaves an intact roof, then floors fall to a stable collider', () => {
  const b = rectangle()
  const g = shellGeometry(b, [{ ...point(60), joules: 450000 }])
  assert.deepEqual(
    g.groups.map((q) => q.materialIndex),
    [0, 1, 2],
  )
  const pos = g.getAttribute('position')
  assert.ok(pos.array.every(Number.isFinite))
  assert.ok(pos.array.some((x, i) => i % 3 === 0 && x > 61 && x < 62))
  const deform = crush(b, g)
  const height = () => {
    g.computeBoundingBox()
    return g.boundingBox.max.y - b.base
  }
  assert.equal(height(), 12)
  assert.ok(Math.abs(deform(0.5).height - height()) < 0.00001)
  assert.ok(height() > 10 && height() < 12)
  const rest = deform(3)
  assert.ok(rest.settled && Math.abs(rest.height - height()) < 0.00001 && rest.height > 0)
  assert.deepEqual(deform(10), rest)
})

import { emitter, integrate } from '../src/particles.ts'

test('a wrapped fragment pool reuses objects, limits kinetic energy and sweeps large debris', () => {
  const { emit, pool } = emitter(30)
  emit('dust', 0, 100, 0, 23, 3)
  const first = pool[0]
  emit('steel', 50, 100, 50, 60, 65, 88000, 7)
  assert.equal(pool.length, 30)
  assert.equal(pool[0], first)
  assert.equal(pool[0].source, 7)
  const energy = pool.reduce(
    (sum, q) => sum + 0.5 * q.mass * (q.vx * q.vx + q.vy * q.vy + q.vz * q.vz),
    0,
  )
  assert.ok(Math.abs(energy - 88000) < 0.00001)
  let swept = 0
  for (const q of pool)
    integrate(q, 1 / 120, (piece, from) => {
      assert.equal(from.y, 100)
      assert.notEqual(from.x, piece.x)
      swept++
    })
  assert.ok(swept > 0 && swept < 30)
})

test('glancing blows preserve tangential momentum and only high normal speeds fracture walls', () => {
  const sweep = collisionGrid([rectangle()])
  let hits = 0
  const p = { ...spawn(), ...point(61), vx: 13, vy: 0, vz: 200 }
  const impact = (i, h) => {
    hits++
    assert.equal(i, 0)
    assert.ok(h.joules > 700000)
    return 'hit'
  }
  moveAgainstBuildings(p, point(59, 25, -2), sweep, impact)
  assert.equal(hits, 0)
  assert.ok(Math.abs(p.x - (60 - radius)) < 1e-6 && p.z === 0 && p.vz === 200 && p.vx === 0)
  Object.assign(p, point(75), { vx: 110, vz: 0 })
  assert.equal(moveAgainstBuildings(p, point(50), sweep, impact), 'hit')
  assert.equal(hits, 1)
  assert.ok(Math.abs(p.x - (60 - radius)) < 1e-6)
  Object.assign(p, point(64, 30), { vy: -12 })
  moveAgainstBuildings(p, point(64, 40), sweep, impact)
  assert.equal(p.grounded, true)
  assert.equal(p.y, 32 + footHeight)
  assert.equal(p.vy, 0)
})
test('damage saves round-trip and a malformed snapshot is preserved, with a one-shot warning', () => {
  let value = null
  const open = () => ({ getItem: () => value, setItem: (_, next) => (value = next) })
  const save = damageJournal(open)
  const hit = { ...point(60), joules: 450000 }
  save.events.set('feature', [hit])
  save.flush()
  assert.deepEqual(damageJournal(open).events.get('feature'), [hit])
  value = '[["feature",[{}]]]'
  const invalid = damageJournal(open)
  invalid.flush()
  assert.equal(invalid.events.size, 0)
  assert.equal(value, '[["feature",[{}]]]')
  assert.ok(invalid.warning())
  assert.equal(invalid.warning(), '')
})

import { rubbleGeometry, rubbleHeight } from '../src/fracture.ts'
test('settled slabs reproduce deterministically at the new collision height', () => {
  const b = rectangle()
  const g = rubbleGeometry(b)
  g.computeBoundingBox()
  assert.ok(g.getAttribute('position').count > 20)
  assert.ok(Math.abs(g.boundingBox.max.y - b.base - rubbleHeight(b)) < 0.25)
  assert.deepEqual(
    g.getAttribute('position').array,
    rubbleGeometry(b).getAttribute('position').array,
  )
})
