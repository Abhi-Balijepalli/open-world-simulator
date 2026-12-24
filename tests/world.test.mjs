import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, move, grid, land, blocks, shore } from '../src/world.ts'
test('Needle anchors the grid and buildings stay inland', () => {
  assert.deepEqual(grid(47.6205, -122.3493), { x: 0, z: 0 })
  assert.ok(blocks().length > 3000)
  for (const b of blocks()) assert.ok(land(b.x - b.w / 2, b.z + b.d / 2))
})
test('high flight saturates at 18 km, dive stops on ground', () => {
  const p = spawn()
  move(p, 0, 0, 1, true, 90)
  assert.equal(p.y, 18000)
  move(p, 0, 0, -1, true, 90)
  assert.equal(p.y, 14)
})
test('submersion slows propulsion and a seawall stops a submerged suit', () => {
  const p = { ...spawn(), x: shore(0) - 10, y: -2, z: 0 }
  move(p, 0, -1, 0, true, 1)
  assert.equal(p.x, shore(0) - 10)
  assert.equal(p.speed, 0)
  move(p, 0, 0, 1, true, 1)
  assert.equal(p.speed, 40)
  move(p, 0, -1, 0, true, 1)
  assert.ok(land(p.x, p.z))
})
import { emitter, integrate } from '../src/particles.ts'
test('concrete falls, rebounds with energy loss and settles', () => {
  const { pool, emit } = emitter()
  emit('concrete', 1, 25, 1, 1, 0)
  const q = pool[0]
  let upward = false
  for (let i = 0; i < 600; i++) {
    integrate(q, 1 / 120)
    if (q.vy > 0) upward = true
    assert.ok(q.y >= 12 + q.size / 2)
  }
  assert.ok(upward && q.sleep)
})
test('spray is bounded and bubbles expire at the surface', () => {
  const { pool, emit } = emitter(32)
  emit('spray', -1100, 0.5, 0, 100, 8)
  assert.equal(pool.length, 32)
  emit('bubble', -1100, -0.1, 0, 32, 0)
  for (const q of pool) {
    for (let i = 0; i < 100; i++) integrate(q, 1 / 120)
    assert.ok(q.age >= q.life)
  }
})
test('ferry lanes stay offshore throughout the route', () => {
  for (let z = -1200; z <= 3300; z += 10) assert.equal(land(-1250 + 9, z), false)
})
