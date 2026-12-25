import test from 'node:test'
import assert from 'node:assert/strict'
import { chargeSeconds, coreCharge, fullCost } from '../src/coreCharge.ts'

test('a tap between frames discharges once and locks the palm tools through the pulse', () => {
  const beam = coreCharge()
  assert.equal(beam.blast, 0)
  assert.ok(beam.begin(100))
  beam.release()
  beam.release()
  assert.ok(beam.locked)
  assert.ok(!beam.begin(100))
  assert.equal(beam.advance(0.1), 17)
  assert.ok(beam.locked && !beam.charging)
  assert.equal(beam.blast, 1)
  assert.equal(beam.advance(0.2), 0)
  assert.ok(beam.blast < 1 && beam.blast > 0)
  assert.equal(beam.advance(0.2), 0)
  assert.ok(!beam.locked && !beam.begin(100))
  beam.advance(1)
  assert.ok(beam.begin(100))
})

test('charging requires a full reserve and only consumes the released fraction', () => {
  const beam = coreCharge()
  assert.ok(!beam.begin(fullCost - 0.01))
  assert.ok(beam.begin(fullCost))
  assert.equal(beam.advance(chargeSeconds / 2), 0)
  assert.equal(beam.amount, 0.5)
  beam.release()
  assert.equal(beam.advance(0.1), 35)
  assert.equal(beam.power, 0.5)
  assert.equal(beam.amount, 0)
  assert.equal(beam.advance(0.15), 0)
})

test('holding at maximum never fires or drains energy before keyup', () => {
  for (const fps of [20, 30, 60, 120]) {
    const beam = coreCharge()
    beam.begin(100)
    for (let i = 0; i < Math.ceil(chargeSeconds * fps) + 1; i++) {
      assert.equal(beam.advance(1 / fps), 0)
    }
    assert.equal(beam.amount, 1)
    assert.equal(beam.advance(10), 0)
    beam.release()
    assert.equal(beam.advance(1 / fps), fullCost)
    assert.equal(beam.power, 1)
    assert.ok(beam.cooldown > 1)
    beam.reset()
    assert.ok(!beam.locked && !beam.cooldown && !beam.blast && !beam.power)
  }
})

test('interruption cancels a held or queued shot without firing on resume', () => {
  const beam = coreCharge()
  for (const queued of [false, true]) {
    beam.begin(100)
    beam.advance(2)
    if (queued) beam.release()
    beam.cancel()
    beam.release()
    assert.equal(beam.advance(0.1), 0)
    assert.ok(!beam.charging && !beam.locked && !beam.cooldown && !beam.amount)
  }
})
