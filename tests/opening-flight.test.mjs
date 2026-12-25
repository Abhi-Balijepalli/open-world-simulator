import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { approach, duration, openingCamera } from '../src/openingFlight.ts'
import { shouldOpen } from '../src/openingPolicy.ts'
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

test('the opening stays in motion over the bay before the synchronized camera cut', () => {
  const start = spawn()
  const earlier = spawn()
  approach(start, 0)
  for (const t of [-6.06, -3, -0.01]) {
    approach(earlier, t)
    assert.ok(earlier.x < start.x && earlier.y > 45 && !land(earlier.x, earlier.z))
    for (const key of ['x', 'y', 'z']) {
      assert.equal(earlier['v' + key], start['v' + key])
      assert.ok(Math.abs(earlier[key] - start[key] - t * start['v' + key]) < 1e-7)
    }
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
    const frames = Math.round(duration * 60)
    let close = false
    for (let i = 0; i <= frames; i++) {
      const seconds = (i * duration) / frames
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
