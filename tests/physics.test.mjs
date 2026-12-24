import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  collisionGrid,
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
