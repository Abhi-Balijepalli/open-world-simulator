import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { curbContact } from '../src/curbContact.ts'
import { offset } from '../src/curbClutter.ts'
import { spawn, sole, move } from '../src/world.ts'

// A 3-4-5 curb crosses a cell boundary in both axes.
const bin = { x: 15.98, y: 41, z: -16.02, dx: 0.6, dz: 0.8, source: 'service' }
const at = (x, z, y = sole) => {
  const p = offset(bin, x, z)
  return new T.Vector3(p.x, bin.y + y, p.z)
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b)
const walker = (x, z, u, v) =>
  Object.assign(spawn(), at(x, z), {
    vx: u * bin.dx - v * bin.dz,
    vz: u * bin.dz + v * bin.dx,
    speed: Math.hypot(u, v),
    grounded: true,
  })

test('only service footprints keep loose items clear of the lifting sleeves', () => {
  const { avoid } = curbContact([bin, { ...bin, source: 'delivery', ...offset(bin, 3, 0) }])
  for (const [x, z, blocked] of [
    [0, 0, true],
    [1.11, -0.71, true],
    [-1.12, 0, false],
    [0, 0.73, false],
    [3, 0, false],
  ]) {
    const p = at(x, z)
    assert.equal(avoid(p.x, p.z), blocked)
  }
})

test('the chase boom stops at the nearest padded side or lid, including vertical casts', () => {
  const { cameraDistance } = curbContact([{ ...bin, ...offset(bin, 4, 0) }, bin])
  near(cameraDistance(at(-3, 0), at(8, 0)), 3 - 0.967 - 0.22)
  near(cameraDistance(at(0, 3), at(0, -3)), 3 - 0.571 - 0.22)
  near(cameraDistance(at(0, 0, 3), at(0, 0, 0)), 3 - 1.34 - 0.22)
  near(cameraDistance(at(0, 0), at(0, 2)), 0)
  assert.equal(cameraDistance(at(0, 5), at(0, 1)), Infinity)
  assert.equal(cameraDistance(at(-3, 0, 1.65), at(3, 0, 1.65)), Infinity)
  assert.equal(cameraDistance(at(0, 1), at(0, 1)), Infinity)
  assert.equal(cameraDistance(at(0, 1, 400), at(3, 0, 400)), Infinity)
})

test('a grounded glancing step slides across the rotated face and cannot tunnel through', () => {
  const { walk } = curbContact([bin])
  const p = walker(0.5, -2, 1, -4)
  walk(p, at(-0.5, 2))
  const expected = at(0.5, 0.571 + 0.32)
  near(p.x, expected.x)
  near(p.z, expected.z)
  near(p.vx, bin.dx)
  near(p.vz, bin.dz)
  near(p.speed, 1)
  near(p.y, expected.y)
  for (let i = 0; i < 100; i++) {
    Object.assign(p, walker(0.5, 0.88, 0, -1))
    walk(p)
    near(p.speed, 0)
    near(p.z, expected.z)
  }
})

test('rounded corners keep tangential and separating velocities, and leave flight and rooftops alone', () => {
  const { walk } = curbContact([bin])
  const p = walker(0.967 + 0.21, 0.571 + 0.21, 1, -1)
  walk(p)
  near(Math.hypot(p.x - at(0.967, 0.571).x, p.z - at(0.967, 0.571).z), 0.32)
  near(p.speed, Math.SQRT2)
  const away = walker(-1.11, 0, -2, 0)
  walk(away)
  near(away.speed, 2)
  const landing = walker(0, 0.3, 0, 0)
  walk(landing)
  near(landing.z, at(0, 0.891).z)
  for (const high of [false, true]) {
    const pilot = walker(0, 0.24, 3, 2)
    pilot.grounded = high
    if (high) pilot.y += 8
    const before = { ...pilot }
    walk(pilot, at(-3, 2))
    assert.deepEqual(pilot, before)
  }
})

test('full running input stops at a face, then releases around a corner at simulation cadence', () => {
  const { walk } = curbContact([bin])
  const p = walker(0, 2, 0, 0)
  function run(yaw, ticks) {
    p.yaw = yaw
    for (let i = 0; i < ticks; i++) {
      const previous = { ...p }
      move(p, 1, 0, 0, true, 1 / 120, false, false, () => bin.y)
      walk(p, previous)
      assert.ok(p.grounded)
      near(p.y, bin.y + sole)
    }
  }
  const inward = Math.atan2(-bin.dz, -bin.dx)
  run(inward, 120)
  near(p.speed, 0)
  near(p.x, at(0, 0.891).x)
  near(p.z, at(0, 0.891).z)
  run(Math.atan2(-bin.dx, bin.dz), 42)
  assert.ok(p.speed > 6)
  run(inward, 70)
  const x = p.x - bin.x,
    z = p.z - bin.z
  assert.ok(x * bin.dx + z * bin.dz > 1.3)
  assert.ok(z * bin.dx - x * bin.dz < -0.9)
})
