import test from 'node:test'
import assert from 'node:assert/strict'
import { litterMotion } from '../src/litterMotion.ts'

const piece = (kind, x = 0, y = 0, z = 0) => ({ kind, x, y, z, yaw: 0 })
const level = () => 0

test('a landing bounces, rolls and settles light litter with distinct weight and lift', () => {
  const sim = litterMotion()
  const items = ['cup', 'can', 'carton'].map((kind) => piece(kind))
  const [cup, can, carton] = items
  const untouched = [piece('bag'), piece('can', 2.4), piece('cup', 0, 1)]
  const original = structuredClone(untouched)
  sim.kick([...items, ...untouched], 0, 0, 0, 1)
  let bounced = false,
    touched = false
  for (let frame = 1; frame <= 144; frame++) {
    sim.step(1 / 120, level)
    if (frame === 24) {
      for (const q of items) assert.ok(q.x > 0.2 && q.y > 0 && q.tilt !== 0 && q.yaw !== 0)
      assert.ok(cup.y > carton.y && carton.y > can.y)
    }
    const clearance = can.y - 0.033 * (1 - Math.cos(can.tilt))
    assert.ok(clearance >= -1e-8)
    if (clearance < 1e-8) touched = true
    if (touched && clearance > 0.005) bounced = true
  }
  assert.ok(bounced)
  assert.ok(can.x > cup.x && cup.x > carton.x && can.x <= 1.4)
  for (const q of items) {
    assert.equal(q.y, 0)
    assert.equal(q.tilt, 0)
  }
  assert.deepEqual(untouched, original)
  sim.step(1, () => assert.fail('sleeping litter still queries terrain'))
})

test('continuous wash from two nozzles spends one impulse, stronger landings still register', () => {
  function simulate(continuous, landing) {
    const sim = litterMotion()
    const q = piece('cup')
    for (let i = 0; i < 240; i++) {
      if (!i || continuous) {
        sim.kick([q], -0.4, 0, -0.3, 0.35)
        sim.kick([q], -0.5, 0, -0.3, 0.35)
      }
      if (i === 4 && landing) sim.kick([q], -0.4, 0, -0.3, 1)
      sim.step(1 / 60, level)
    }
    return q
  }
  const once = simulate(false, false)
  assert.ok(once.x > 0 && once.z > 0)
  assert.deepEqual(simulate(true, false), once)
  const after = simulate(true, true)
  assert.ok(after.x > once.x && after.z > once.z)
  assert.equal(after.y, 0)
})

test('successive impacts on a slope stay anchored even after the piece sleeps', () => {
  for (const grade of [-0.12, 0.12]) {
    const ground = (x, z) => 4 + grade * (x + z)
    const sim = litterMotion()
    const q = piece('can', 0, 4)
    for (let i = 0; i < 10; i++) {
      sim.kick([q], q.x - 0.15, q.y, q.z - 0.15, 1)
      for (let f = 0; f < 36; f++) {
        sim.step(1 / 30, ground)
        assert.ok(Math.hypot(q.x, q.z) <= 1.4)
        assert.ok(q.y >= ground(q.x, q.z))
      }
      assert.equal(q.y, ground(q.x, q.z))
      assert.equal(q.tilt, 0)
    }
    assert.ok(Math.hypot(q.x, q.z) > 1.3)
  }
})

test('a stalled frame cannot skip a narrow unsafe strip or cliff', () => {
  for (const obstacle of [undefined, NaN, 0.15, -0.15]) {
    const sim = litterMotion()
    const q = piece('can')
    sim.kick([q], 0, 0, 0, 2)
    sim.step(1, (x) => (x >= 0.24 && x < 0.265 ? obstacle : 0))
    assert.ok(q.x > 0.21 && q.x < 0.24)
    assert.equal(q.y, 0)
    assert.equal(q.tilt, 0)
  }
})

test('pickup and streaming settle only the relevant object, reset clears old anchors', () => {
  const sim = litterMotion()
  const picked = piece('cup')
  const streamed = piece('can')
  const ground = (x) => 0.1 * x
  sim.kick([picked, streamed], 0, 0, 0, 1)
  sim.step(0.1, ground)
  assert.ok(picked.y > ground(picked.x))
  sim.stop(picked)
  assert.equal(picked.y, ground(picked.x))
  assert.equal(picked.tilt, 0)
  picked.y = 1
  const held = { ...picked }
  sim.step(0.06, ground)
  assert.deepEqual(picked, held)
  assert.ok(streamed.y > ground(streamed.x))
  sim.reset()
  assert.equal(streamed.y, ground(streamed.x))
  assert.equal(streamed.tilt, 0)
  Object.assign(streamed, piece('can', 100))
  sim.kick([streamed], 99.8, 0, 0, 1)
  sim.step(0.1, level)
  assert.ok(streamed.x > 100 && streamed.y > 0)
})

test('windblown paper flutters while a crushed bottle rolls and all four pieces settle', () => {
  const motion = litterMotion()
  const items = ['leaf', 'receipt', 'wrapper', 'bottle'].map((kind) => piece(kind))
  motion.kick(items, 0, 0, 0, 1)
  const [leaf, paper, wrapper, bottle] = items
  const peaks = items.map(() => 0)
  let positive = false,
    negative = false
  for (let i = 0; i < 180; i++) {
    motion.step(1 / 120, level)
    items.forEach((q, index) => {
      assert.ok(q.x >= 0 && q.x <= 1.4 && q.y >= 0)
      peaks[index] = Math.max(peaks[index], q.y)
    })
    if (leaf.y > 0.05) {
      positive ||= leaf.tilt > 0.12
      negative ||= leaf.tilt < -0.12
    }
  }
  assert.ok(positive && negative)
  assert.ok(Math.min(...peaks.slice(0, 3)) > peaks[3])
  assert.ok(bottle.x > leaf.x && wrapper.x > paper.x)
  assert.equal(motion.active, false)
  for (const q of items) assert.ok(q.y === 0 && q.tilt === 0)
})
