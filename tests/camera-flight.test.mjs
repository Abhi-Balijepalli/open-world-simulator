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
