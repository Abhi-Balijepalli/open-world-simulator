import { crossing, ferryZ } from '../src/ferryRoute.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, move, grid, terrainHeight, land, inside, shorelines } from '../src/world.ts'
test('Needle anchors the grid and water boundaries agree with imported polygons', () => {
  assert.deepEqual(grid(47.6205, -122.3493), { x: 0, z: 0 })
  assert.ok(land(0, 0))
  assert.ok(!land(-1600, 0))
  assert.ok(!land(1600, -500))
  for (let x = -1800; x < 1900; x += 65)
    for (let z = -1450; z < 2800; z += 55)
      assert.equal(
        land(x, z),
        shorelines.reduce((dry, ring) => dry !== inside(ring, { x, z }), false),
      )
})
test('high flight saturates at 18 km, dive stops on ground', () => {
  const p = spawn()
  move(p, 0, 0, 1, true, 90)
  assert.equal(p.y, 18000)
  move(p, 0, 0, -1, true, 90)
  assert.equal(p.y, terrainHeight(p.x, p.z) + 1.02)
  assert.ok(p.grounded)
})
test('submersion slows propulsion and a seawall stops a submerged suit', () => {
  const p = { ...spawn(), x: -785, y: -2, z: 0 }
  move(p, 0, -1, 0, true, 1)
  assert.equal(p.x, -785)
  assert.equal(p.speed, 0)
  move(p, 0, 0, 1, true, 1)
  assert.ok(Math.abs(p.speed - 40) < 0.001)
  move(p, 0, -1, 0, true, 1)
  assert.ok(land(p.x, p.z))
})
import { emitter, integrate } from '../src/particles.ts'
test('concrete falls, rebounds with energy loss and settles', () => {
  const { pool, emit } = emitter()
  emit('concrete', 1, terrainHeight(1, 1) + 13, 1, 1, 0)
  const q = pool[0]
  let upward = false
  for (let i = 0; i < 600; i++) {
    integrate(q, 1 / 120)
    if (q.vy > 0) upward = true
    assert.ok(q.y >= terrainHeight(q.x, q.z) + q.size / 2)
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
  for (let lane = 0; lane < crossing.lanes; lane++) {
    const x = crossing.first - lane * crossing.spacing
    for (let z = crossing.start - 40; z <= crossing.end + 40; z += 3) {
      for (const offset of [-13, 0, 13]) assert.ok(!land(x + offset, z), `lane ${lane}, z ${z}`)
    }
  }
  assert.equal(ferryZ(10, 9, 10, 1), crossing.start + 100)
  assert.equal(ferryZ(10, 9, 10, -1), crossing.end - 100)
})

test('3DEP samples preserve the grade from Seattle Center down Broad Street', () => {
  assert.ok(Math.abs(terrainHeight(0, 0) - 41.6) < 0.2)
  const sample = (lat, lon) => {
    const p = grid(lat, lon)
    return terrainHeight(p.x, p.z)
  }
  const upper = sample(47.61858, -122.350357)
  const bluff = sample(47.616251, -122.353367)
  const bay = sample(47.615032, -122.354878)
  assert.ok(upper > 38 && upper < 42 && bluff > 12 && bluff < 23 && bay > 3 && bay < 7)
})

test('boost accelerates past Mach one, brake arrests the suit, freefall resumes gravity', () => {
  const p = { ...spawn(), pitch: 0 }
  const repeat = (count, ...args) => {
    for (let i = 0; i < count; i++) move(p, ...args)
  }
  repeat(1, 1, 0, 0, true, 1 / 120)
  assert.ok(p.speed < 15)
  repeat(160, 1, 0, 0, true, 1 / 120)
  assert.ok(p.speed > 343 && p.speed < 380)
  repeat(60, 1, 0, 0, true, 1 / 120, true)
  assert.ok(p.speed < 0.1)
  repeat(60, 0, 0, 0, false, 1 / 120, false, true)
  assert.ok(p.vy < -4 && p.vy > -5)
})
