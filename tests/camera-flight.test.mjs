import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { spawn } from '../src/world.ts'
import { chase } from '../src/chase.ts'
import { flightMode, pitchOffset } from '../src/flightInstruments.ts'

test('obstruction moves the view to the helmet instead of rendering hands at the feet', () => {
  const camera = new T.PerspectiveCamera(57)
  const follow = chase(camera)
  const p = { ...spawn(), y: 41.32, x: -87.97, z: 124.95, grounded: true, pitch: 1.2 }
  const tick = (limit, orbit = 0) =>
    follow(p, 1 / 60, false, (a, b) => Math.min(limit, a.distanceTo(b)), 4.45, false, orbit)
  assert.equal(tick(0.88), true)
  assert.deepEqual(camera.position.toArray(), [p.x, p.y + 0.64, p.z])
  for (let i = 0; i < 40; i++) assert.equal(tick(i % 2 ? 1.26 : 1.36), true)
  assert.equal(tick(0.85, Math.PI), true)
  assert.equal(camera.rotation.y, Math.PI - p.yaw)
  // Wait for the boom to extend past the exit threshold.
  assert.equal(tick(4.4), true)
  assert.equal(tick(4.4), false)
  assert.notEqual(camera.position.z, p.z)
  assert.equal(tick(0.82), true)
  p.z += 100
  p.pitch = 0
  assert.equal(tick(4.4), false)
  assert.ok(camera.position.distanceTo(new T.Vector3(p.x, p.y, p.z)) > 4)
})

test('pitch ladder agrees with projection of a horizontal ray in both hover and boost', () => {
  for (const fov of [57, 74])
    for (const pitch of [-0.175, 0.15])
      for (const roll of [-0.086, 0.12]) {
        const camera = new T.PerspectiveCamera(fov, 1.6)
        camera.rotation.set(pitch, Math.PI, roll, 'YXZ')
        camera.updateMatrixWorld()
        const pt = new T.Vector3(0, 0, 12).project(camera)
        const y = pitchOffset(pitch, 900, camera.projectionMatrix.elements[5])
        assert.ok(Math.abs(-Math.sin(roll) * y - pt.x * 720) < 1e-5)
        assert.ok(Math.abs(Math.cos(roll) * y + pt.y * 450) < 1e-5)
      }
})

test('helmet distinguishes foot travel, freefall, braking, floating and a dive', () => {
  const p = spawn()
  assert.equal(flightMode(p), 'HOVER')
  for (const [mode, state] of [
    ['STAND', { grounded: true }],
    ['WALK', { grounded: true, speed: 2.2 }],
    ['RUN', { grounded: true, speed: 7.1, boost: true }],
    ['CROUCH', { grounded: true, crouch: true }],
    ['AFLOAT', { y: 0 }],
    ['DIVE', { wet: true, vy: -8 }],
    ['ASCEND', { wet: true, vy: 8 }],
    ['SUBMERGED', { wet: true }],
    ['BOOST', { boost: true, speed: 372 }],
    ['BRAKE', { freefall: true, braking: true, speed: 180 }],
    ['FREEFALL', { freefall: true, speed: 300 }],
  ])
    assert.equal(flightMode({ ...p, ...state }), mode)
})

test('walking frames the pilot below and left of center without changing helmet or flight aim', () => {
  const p = { ...spawn(), x: -88, y: 41.32, z: 125, pitch: -0.08, grounded: true, speed: 2 }
  const camera = new T.PerspectiveCamera(57, 1.6)
  const follow = chase(camera)
  const pilot = () => {
    camera.updateMatrixWorld()
    return new T.Vector3(p.x, p.y, p.z).project(camera)
  }
  const tick = (first = false, limit = Infinity) =>
    follow(p, 1 / 60, first, () => limit, 4.45, false)
  assert.equal(tick(), false)
  const onFoot = pilot()
  assert.ok(onFoot.x < -0.14 && onFoot.x > -0.23)
  assert.ok(onFoot.y < -0.2 && onFoot.y > -0.3)
  assert.ok(camera.position.y - p.y > 1.4)
  assert.ok(camera.rotation.x < -0.21 && camera.rotation.x > -0.25)
  assert.equal(p.pitch, -0.08)
  assert.equal(tick(true), true)
  assert.equal(camera.rotation.x, p.pitch)
  assert.equal(camera.position.y, p.y + 0.64)
  assert.equal(tick(false, 1), true)
  assert.equal(camera.rotation.x, p.pitch)
  p.grounded = false
  for (let i = 0; i < 85; i++) tick()
  assert.ok(Math.abs(pilot().x) < 1e-6)
  assert.ok(Math.abs(camera.rotation.x - p.pitch) < 1e-6)
})

test('ground camera moves inward past an obstruction and eases back over the shoulder', () => {
  const p = { ...spawn(), y: 45, pitch: 0, yaw: 0, grounded: true }
  const camera = new T.PerspectiveCamera(57, 1.6)
  const follow = chase(camera)
  const tick = (blocked) =>
    follow(
      p,
      1 / 60,
      false,
      (a, b) => (blocked && Math.abs(b.x - a.x) > 0.4 ? 2 : Infinity),
      4.45,
      false,
    )
  assert.equal(tick(true), false)
  const near = p.x - camera.position.x
  assert.ok(near > 0.2 && near < 0.35)
  assert.ok(p.z - camera.position.z > 4)
  tick(false)
  assert.ok(p.x - camera.position.x > near && p.x - camera.position.x < near + 0.1)
  for (let i = 0; i < 60; i++) tick(false)
  assert.ok(p.x - camera.position.x > 0.65)
})
