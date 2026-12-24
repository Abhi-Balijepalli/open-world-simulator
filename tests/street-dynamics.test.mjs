import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stepStreet, capacity, stride } from '../src/streetDynamics.ts'

function mote(kind = 0) {
  return Float32Array.of(0, 2, 0, 2, 1, 0, 0, 2, 0, 0.12, -0.04, 0, kind, 0.04, 0.1, 0)
}

test('grit falls under gravity while leaf and dust respond to drag and wind', () => {
  const grit = mote(),
    dust = mote(1),
    leaf = mote(2)
  dust[11] = 2.65
  leaf[11] = 0.91
  for (const p of [grit, leaf, dust]) stepStreet(p, 0.1)
  assert.ok(Math.abs(grit[5] + 0.981) < 1e-6)
  assert.ok(leaf[1] > grit[1] && leaf[1] < dust[1])
  assert.ok(dust[6] > leaf[6] && leaf[6] > 0)
})

test('contact follows grade, dissipates rebound, settles and expires without jitter', () => {
  const p = mote()
  p[1] = 0.06
  p[5] = -2
  for (let i = 0; i < 60; i++) {
    stepStreet(p, 1 / 120)
    assert.ok(Math.abs(p[8] - 0.12 * p[0]) < 0.0001)
    assert.ok(p[1] >= p[8] + 0.0039)
    if (i === 5) assert.ok(p[5] > 0 && p[4] < 1)
  }
  assert.equal(p[5], 0)
  assert.ok(p[15] >= 2 && p[15] < 6)
  assert.ok(p[3] <= 0)
  const copy = p.slice()
  stepStreet(p, 0.1)
  assert.deepEqual(p, copy)
})

test('substeps preserve the same fall during slow frames and skip inactive slots', () => {
  const pool = new Float32Array(capacity * stride)
  const slot = (capacity - 1) * stride
  pool.set(mote(), slot)
  stepStreet(pool, 0.1)
  const p = mote()
  for (let i = 0; i < 9; i++) stepStreet(p, 1 / 90)
  for (let i = 0; i < stride; i++) assert.ok(Math.abs(pool[slot + i] - p[i]) < 1e-6)
  assert.ok(pool.subarray(0, slot).every((v) => v === 0))
})
