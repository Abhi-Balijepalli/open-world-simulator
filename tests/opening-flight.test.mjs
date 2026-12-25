import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { approach, duration, openingCamera, shouldOpen } from '../src/openingFlight.ts'
import { spawn } from '../src/world.ts'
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

test('powered approach follows the velocity sent to jets, animation and audio', () => {
  const p = spawn()
  const dt = 0.0001
  let peak = 0
  for (let t = 0; t < duration; t += 0.013) {
    approach(p, t)
    const next = spawn()
    approach(next, t + dt)
    assert.ok(Math.abs(p.speed - Math.hypot(p.vx, p.vy, p.vz)) < 1e-8)
    peak = Math.max(peak, p.speed)
    for (const k of ['x', 'y', 'z']) {
      const v = 'v' + k
      assert.ok(Math.abs((next[k] - p[k]) / dt - p[v]) < 0.002)
      assert.ok(Math.abs((next[v] - p[v]) / dt - p['a' + k]) < 0.004)
    }
  }
  assert.ok(peak > 30 && peak < 33)
  assert.deepEqual(p, spawn())
})

test('pilot and skyline openings converge exactly on the running chase camera', () => {
  for (const pilot of [true, false]) {
    const camera = new PerspectiveCamera(57, 1.6, 0.12, 250000)
    const follow = chase(camera)
    const shot = openingCamera(camera)
    const p = spawn()
    const chest = new Vector3()
    const head = new Vector3()
    for (let i = 0; i <= 552; i++) {
      const seconds = i / 60
      approach(p, seconds)
      follow(p, 1 / 60, false, () => Infinity, 4.45, false, 0, 0, 0.75)
      const position = camera.position.clone()
      const rotation = camera.quaternion.clone()
      shot(seconds, p, pilot)
      camera.updateMatrixWorld()
      if (pilot && seconds < 4) {
        head.set(p.x, p.y + 1.06, p.z).project(camera)
        chest.set(p.x, p.y + 0.42, p.z).project(camera)
        assert.ok(
          head.y < 0.865 && chest.y > -0.865,
          'head and reactor clear the bars at ' + seconds,
        )
      }
      if (i === 552) {
        assert.ok(camera.position.distanceTo(position) < 1e-8)
        assert.ok(camera.quaternion.angleTo(rotation) < 1e-6)
        assert.equal(camera.fov, 57)
      }
    }
  }
})
