import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { thrustVector } from '../src/thrustVector.ts'
import { jetWake } from '../src/jetWake.ts'
import { spawn } from '../src/world.ts'
import { chase } from '../src/chase.ts'

const dt = 1 / 60
function rig(prone = false) {
  const drive = thrustVector()
  const p = { ...spawn(), yaw: 0, pitch: 0, wet: false, freefall: false, braking: false }
  const pose = { airPower: 1, cruise: Number(prone), sprint: Number(prone) }
  const sockets = [0.18, -0.18, 0.46, -0.46].map((x, i) => new T.Vector3(x, 100, i < 2 ? -1 : 0))
  const knees = sockets
    .slice(0, 2)
    .map((o) => o.clone().add(prone ? new T.Vector3(0, 0, 0.5) : new T.Vector3(0, 0.5, 0)))
  const tick = (brace = 0, shot = 0) =>
    drive.update(dt, p, pose, sockets, knees, brace, shot, false)
  return { drive, p, sockets, knees, tick }
}

test('hover supports both sides, then transfers thrust across the body through a strafe', () => {
  const { drive, p, sockets, tick } = rig()
  tick()
  for (const [i, e] of drive.engines.entries()) {
    assert.ok(e.axis.y < -0.9 && e.level > 0)
    assert.ok(e.position.equals(sockets[i]))
  }
  const [l, r, lp, rp] = drive.engines
  assert.equal(l.level, r.level)
  for (const sign of [1, -1]) {
    p.ax = 180 * sign
    for (let i = 0; i < 15; i++) tick()
    assert.ok((r.level - l.level) * sign > 0.15)
    assert.ok((lp.level - rp.level) * sign > 0.1)
    assert.ok(lp.axis.x > 0 && rp.axis.x < 0)
    assert.ok(l.axis.y <= -0.669 && r.axis.y <= -0.669)
  }
})

test('the extended boot carries more hover thrust whichever knee lifts', () => {
  const { drive, sockets, tick } = rig()
  const [left, right] = drive.engines
  tick()
  const total = left.level + right.level
  for (const sign of [1, -1]) {
    sockets[0].y = sockets[1].y + sign * 0.26
    for (let i = 0; i < 40; i++) tick()
    assert.ok((right.level - left.level) * sign > 0.19)
    assert.ok(Math.abs(left.level + right.level - total) < 0.001)
  }
})

test('high-speed crossflow bends the plume aft, braking transfers thrust to the palms', () => {
  const { drive, p, sockets, knees, tick } = rig(true)
  Object.assign(p, { speed: 345, vz: 345, ax: 510 })
  tick()
  for (const e of drive.engines.slice(0, 2)) assert.ok(e.axis.z < -0.95)
  Object.assign(p, { ax: 0, az: -815, braking: true })
  for (let i = 0; i < 12; i++) tick()
  assert.ok(drive.retro > 0.9)
  for (const e of drive.engines.slice(2)) assert.ok(e.axis.z > 0.7)
  for (let i = 0; i < 2; i++) {
    const e = drive.engines[i]
    assert.ok(e.axis.dot(sockets[i].clone().sub(knees[i]).normalize()) >= 0.6699)
    assert.ok(e.level < drive.engines[i + 2].level)
  }
  // Stop and pivot the body before the last puff has dissipated.
  Object.assign(p, { az: 0, vz: 0, speed: 0, yaw: Math.PI })
  tick()
  assert.ok(drive.engines[2].axis.z > 0.5)
  drive.reset()
  assert.equal(drive.retro, 0)
  assert.deepEqual(drive.levels, [0, 0, 0, 0])
})

test('firing preserves lift and shuts down palm jets, landing and freefall cut all four engines', () => {
  const { drive, p, tick } = rig()
  tick()
  for (const [brace, shot] of [
    [1, 0],
    [0, 1],
  ]) {
    tick(brace, shot)
    assert.ok(drive.levels[0] > 0.9 && drive.levels[1] > 0.9)
    assert.deepEqual(drive.levels.slice(2), [0, 0])
    for (let i = 0; i < 14; i++) tick()
    assert.ok(drive.levels[2] > 0)
  }
  p.freefall = true
  tick()
  assert.deepEqual(drive.levels, [0, 0, 0, 0])
  p.braking = true
  tick()
  assert.ok(drive.levels.every((level) => level > 0))
  p.grounded = true
  tick()
  assert.deepEqual(drive.levels, [0, 0, 0, 0])
})

test('vapor is sampled along the past path, expires, and never bridges a teleport or dive', () => {
  const { drive, p, tick } = rig(true)
  const camera = new T.PerspectiveCamera()
  camera.position.set(0, 108, 0)
  const wake = jetWake(new T.Group())
  const { position, color } = wake.mesh.geometry.attributes
  p.speed = p.vz = 250
  tick()
  let t = 0
  function step(z) {
    for (const e of drive.engines) e.position.z = z
    wake.update(dt, (t += dt), camera, p, drive.engines)
    assert.ok(position.array.every(Number.isFinite))
  }
  for (let i = 0; i <= 9; i++) step(i * 4)
  assert.ok(wake.mesh.visible)
  const visible = () =>
    Array.from({ length: position.count }, (_, i) => i)
      .filter((i) => color.getW(i) > 0.01)
      .map((i) => position.getZ(i))
  assert.ok(visible().some((z) => z < 29))
  step(1000)
  assert.ok(visible().every((z) => z > 990))
  p.speed = 0
  for (let i = 0; i < 10; i++) step(1000)
  assert.equal(wake.mesh.visible, false)
  p.speed = 250
  step(1004)
  assert.ok(wake.mesh.visible)
  p.y = -1
  step(1008)
  assert.equal(wake.mesh.visible, false)
})

test('helmet suspension yields on landing and settles, with a stable comfort setting', () => {
  const camera = new T.PerspectiveCamera(57)
  const follow = chase(camera)
  const p = { ...spawn(), speed: 34, vy: -34, ax: 110, yaw: 0, pitch: 0 }
  const tick = (shake = true) => follow(p, dt, true, () => 4, 4, shake)
  for (let i = 0; i < 20; i++) tick()
  assert.ok(Math.abs(camera.rotation.z) > 0.015)
  Object.assign(p, { grounded: true, speed: 0, vy: 0, ax: 0 })
  tick()
  tick()
  const rest = p.y + 0.64
  assert.ok(camera.position.y < rest - 0.09 && camera.position.y > rest - 0.25)
  for (let i = 0; i < 90; i++) tick()
  assert.ok(Math.abs(camera.position.y - rest) < 1e-5)
  Object.assign(p, { grounded: false, vy: -40, speed: 40, ax: 260 })
  for (let i = 0; i < 8; i++) tick(false)
  assert.ok(Math.abs(camera.rotation.z) < 1e-6)
  p.grounded = true
  tick(false)
  assert.equal(camera.position.y, rest)
})
