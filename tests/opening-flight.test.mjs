import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { approach, duration, openingCamera } from '../src/openingFlight.ts'
import { openingLead, shouldOpen } from '../src/openingPolicy.ts'
import { land, spawn, terrainHeight } from '../src/world.ts'
import { districtName } from '../src/flightArea.ts'
import { chase } from '../src/chase.ts'

test('normal Play shows the opening, named starts and comfort mode keep immediate controls', () => {
  const start = (query, comfort = false) => shouldOpen(new URLSearchParams(query), comfort)
  assert.equal(start('renderer=webgpu'), true)
  assert.equal(start('manual'), true)
  assert.equal(start('', true), false)
  for (const query of [
    'intro=0',
    'qa',
    'start=ballard-avenue',
    'inspect',
    'section=11',
    'cleanup',
    'autoplay',
    'start=bay-hover&intro',
  ])
    assert.equal(start(query), false, query)
  assert.equal(start('qa&intro'), true)
})

test('bay fly-in starts at speed, levels out over water and joins the climb without a jolt', () => {
  const p = spawn()
  const next = spawn()
  const dt = 0.00001
  approach(p, -openingLead)
  assert.ok(p.y > 135 && p.speed > 300 && p.vy < 0)
  const entry = p.x
  for (let frame = -Math.ceil(openingLead * 60); frame <= 0; frame++) {
    const t = Math.max(frame / 60, -openingLead)
    approach(p, t)
    approach(next, t + dt)
    assert.equal(districtName(p, land(p.x, p.z)), 'Elliott Bay')
    assert.ok(p.y > 85 && p.speed > 180 && p.vx > 0 && !p.grounded)
    assert.ok(Math.abs(p.yaw + Math.atan2(p.vx, p.vz)) < 1e-8)
    assert.ok(Math.abs(p.pitch - Math.asin(p.vy / p.speed)) < 1e-8)
    for (const k of ['x', 'y', 'z']) {
      const v = 'v' + k
      assert.ok(Math.abs((next[k] - p[k]) / dt - p[v]) < 0.002)
      assert.ok(Math.abs((next[v] - p[v]) / dt - p['a' + k]) < 0.004)
    }
  }
  assert.ok(p.x - entry > 1300 && p.vy > 0)
  approach(next, -dt)
  for (const k of ['vx', 'vy', 'vz', 'ax', 'ay', 'az']) {
    assert.ok(Math.abs(next[k] - p[k]) < 0.001, k)
  }
})

test('powered approach banks in from Elliott Bay with continuous velocity and thrust', () => {
  const p = spawn()
  approach(p, 0)
  assert.equal(districtName(p, land(p.x, p.z)), 'Elliott Bay')
  assert.ok(p.x < -1000 && p.speed > 150)
  const dt = 0.00001
  let peak = 0
  let crossed = false
  for (let t = 0; t < duration; t += 0.013) {
    approach(p, t)
    const next = spawn()
    approach(next, t + dt)
    assert.ok(Math.abs(p.speed - Math.hypot(p.vx, p.vy, p.vz)) < 1e-8)
    assert.ok(p.y - terrainHeight(p.x, p.z) > 85)
    assert.equal(p.grounded, false)
    assert.ok(Math.hypot(p.ax, p.ay, p.az) < 200)
    if (p.speed > 0) {
      assert.ok(Math.abs(p.yaw + Math.atan2(p.vx, p.vz)) < 1e-8)
      assert.ok(Math.abs(p.pitch - Math.asin(p.vy / p.speed)) < 1e-8)
      if (land(p.x, p.z)) crossed = true
    }
    peak = Math.max(peak, p.speed)
    for (const k of ['x', 'y', 'z']) {
      const v = 'v' + k
      assert.ok(Math.abs((next[k] - p[k]) / dt - p[v]) < 0.002)
      assert.ok(Math.abs((next[v] - p[v]) / dt - p['a' + k]) < 0.004)
    }
  }
  assert.ok(crossed)
  assert.ok(peak > 300 && peak < 340)
  approach(p, 6)
  assert.deepEqual(p, spawn())
})

test('pilot and skyline openings keep the subject clear and end exactly on live chase', () => {
  for (const [pilot, aspect] of [
    [true, 1.6],
    [true, 0.56],
    [false, 1.6],
  ]) {
    const camera = new PerspectiveCamera(57, aspect, 0.12, 250000)
    const follow = chase(camera)
    const shot = openingCamera(camera)
    const p = spawn()
    const chest = new Vector3()
    const head = new Vector3()
    const tip = new Vector3()
    const frames = Math.ceil((duration + openingLead) * 60)
    let close = false
    for (let i = 0; i <= frames; i++) {
      const seconds = duration - ((frames - i) * (duration + openingLead)) / frames
      const prior = camera.quaternion.clone()
      approach(p, seconds)
      follow(p, 1 / 60, false, () => Infinity, 4.45, false, 0, 0, 0.75)
      const position = camera.position.clone()
      const rotation = camera.quaternion.clone()
      shot(seconds, p, pilot)
      camera.updateMatrixWorld()
      if (i) assert.ok(prior.angleTo(camera.quaternion) < 0.03, 'camera turn at ' + seconds)
      if (aspect >= 1.6 && (!pilot || seconds < 4.2)) {
        tip.set(0, 226, 0).project(camera)
        assert.ok(Math.abs(tip.x) < 0.85 && Math.abs(tip.y) < 0.85, 'Needle visible at ' + seconds)
      }
      if (pilot) {
        const distance = camera.position.distanceTo(p)
        assert.ok(distance > 1.7, 'camera clears the pilot at ' + seconds)
        if (!p.speed && distance < 2.1 && camera.position.z > p.z) close = true
        head.set(p.x, p.y + 1.06, p.z).project(camera)
        chest.set(p.x, p.y + 0.42, p.z).project(camera)
        assert.ok(
          head.y < 0.865 && chest.y > -0.865,
          'head and reactor clear the bars at ' + seconds,
        )
      }
      if (i === frames) {
        if (pilot && aspect >= 1.6) assert.ok(close, 'tight frontal hover before takeover')
        assert.ok(camera.position.distanceTo(position) < 1e-8)
        assert.ok(camera.quaternion.angleTo(rotation) < 1e-6)
        assert.equal(camera.fov, 57)
      }
    }
  }
})
