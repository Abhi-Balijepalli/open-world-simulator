import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inReach, punches } from '../src/punch.ts'
import { spawn } from '../src/world.ts'

const pilot = () => ({ ...spawn(), x: 0, y: 11, z: 0, yaw: 0, pitch: 0, grounded: true })
const walker = { id: 2, x: 0, y: 10, z: 1.1, height: 1.8 }
const clear = () => true

test('a tap hits once and a held combination has one contact per swing across refresh rates', () => {
  for (const hz of [15, 30, 60, 120, 240]) {
    for (const held of [false, true]) {
      const combo = punches()
      const hits = []
      combo.press()
      for (let i = 0; i < hz * 1.3; i++) {
        combo.step(1 / hz, held, ({ left, power, phase }) => {
          assert.ok(phase >= 0.4 && phase < 0.56)
          hits.push([left, power])
          return true
        })
      }
      assert.deepEqual(
        hits,
        held
          ? [
              [false, 1],
              [true, 1.18],
              [false, 1.65],
            ]
          : [[false, 1]],
      )
      assert.equal(combo.impacts, hits.length)
      assert.equal(combo.streak, 0)
    }
  }
})

test('a buffered tap follows recovery, a miss breaks the streak and reset cancels pending punches', () => {
  const combo = punches()
  const hits = []
  const tick = (n) => {
    for (let i = 0; i < n; i++) combo.step(1 / 60, false, (s) => hits.push(s.power) !== 2)
  }
  combo.press()
  tick(17)
  combo.press()
  tick(28)
  combo.press()
  tick(28)
  assert.deepEqual(hits, [1, 1.18, 1])
  assert.equal(combo.impacts, 2)
  combo.press()
  combo.reset()
  tick(60)
  assert.equal(combo.busy, false)
  assert.equal(combo.impacts, 0)
  assert.equal(combo.focus, 0)
  assert.equal(combo.shock, 0)
  assert.equal(hits.length, 3)
})

test('a nearby walker must still be in front, visible and at fist height on the contact frame', () => {
  const p = pilot()
  const side = { ...walker, id: 3, x: 0.54, z: 1.06 }
  assert.equal(inReach(p, [side, walker], clear), walker)
  assert.equal(
    inReach(p, [walker, side], (_, q) => q.id !== 2),
    side,
  )
  for (const other of [{ x: 0.65 }, { y: 7 }, { y: 12 }, { z: -0.5 }, { z: 1.6 }])
    assert.equal(inReach(p, [{ ...walker, ...other }], clear), undefined)
  assert.equal(
    inReach(p, [walker], () => false),
    undefined,
  )
  assert.equal(inReach({ ...p, pitch: -1.4 }, [walker], clear), undefined)
  assert.equal(inReach({ ...p, y: -1 }, [{ ...walker, y: -2 }], clear), undefined)
  const approach = { ...walker, z: 1.6 }
  assert.equal(inReach(p, [approach], clear, true), approach)
  assert.equal(inReach({ ...p, grounded: false }, [approach], clear, true), undefined)
})

test('the step-in slows at contact, respects directional input and never propels the pilot in flight', () => {
  const p = pilot()
  const combo = punches()
  combo.step(1 / 60, true, clear)
  const offAxis = { ...walker, x: 0.2 }
  assert.equal(combo.approach(p, offAxis, 1 / 60, -1, 0), -1)
  assert.equal(combo.approach(p, offAxis, 1 / 60, 0, 1), 0)
  assert.equal(p.yaw, 0)
  assert.equal(combo.approach(p, offAxis, 1 / 60, 0, 0), 1)
  assert.ok(p.yaw < 0 && p.yaw >= -0.1)
  assert.equal(combo.approach(p, { ...walker, z: 0.75 }, 1 / 60, 1, 0), 0)
  p.grounded = false
  assert.equal(combo.approach(p, offAxis, 1 / 60, 0, 0), 0)
})
