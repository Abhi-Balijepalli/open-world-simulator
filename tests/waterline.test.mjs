import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { chase } from '../src/chase.ts'
import { spawn, move, land, sole } from '../src/world.ts'
import { bedHeight } from '../src/bathymetry.ts'
import { viewpoints, startingView } from '../src/viewpoints.ts'

const view = (name) => ({ ...viewpoints[startingView(name)].player })
const clear = (a, b) => a.distanceTo(b)

test('a steep dive or ascent keeps the pilot in frame or switches to an unobstructed helmet', () => {
  const camera = new PerspectiveCamera(57, 1.6, 0.12, 250000)
  const follow = chase(camera)
  for (const label of ['elliott-bay-dive', 'under-ballard-bridge']) {
    const p = view(label)
    for (const y of [
      bedHeight(p.x, p.z) + sole,
      -2.5,
      -1.55,
      -0.4,
      -0.001,
      0,
      0.001,
      0.4,
      1.5,
      3,
    ]) {
      p.y = y
      for (let i = -15; i <= 15; i++) {
        p.pitch = (i * 1.51) / 15
        const helmet = follow(p, 1 / 60, false, clear, 4.45, false, 0, 0, 0.75)
        camera.updateMatrixWorld()
        assert.equal(camera.position.y < 0, y < 0)
        assert.ok(camera.position.y > bedHeight(camera.position.x, camera.position.z) + 0.35)
        assert.equal(camera.rotation.x, p.pitch)
        if (helmet) {
          assert.equal(camera.position.x, p.x)
          assert.equal(camera.position.z, p.z)
        } else {
          const body = new Vector3(p.x, y, p.z).applyMatrix4(camera.matrixWorldInverse)
          assert.ok(body.z < -1.15)
          assert.ok(Math.abs(body.applyMatrix4(camera.projectionMatrix).y) < 0.56)
        }
      }
    }
  }
})

test('the adjusted boom checks the true waterline path, seawall and short fast travel', () => {
  const camera = new PerspectiveCamera(57, 1.6)
  const follow = chase(camera)
  const p = { ...view('elliott-bay-dive'), y: -0.25, pitch: -0.15 }
  let checked = false
  assert.equal(
    follow(
      p,
      1 / 60,
      false,
      (a, b) => {
        checked = true
        assert.ok(b.y < 0)
        return 0.75
      },
      4.45,
      false,
    ),
    true,
  )
  assert.ok(checked)
  Object.assign(p, view('bay-hover'))
  assert.equal(follow(p, 0.1, false, clear, 4.45, false), false)
  // Face west just off the Elliott Bay shoreline. The boom points inland.
  Object.assign(p, { x: -744, y: -1, z: 160, yaw: Math.PI / 2, pitch: 0 })
  assert.ok(!land(p.x, p.z) && land(p.x + 1, p.z))
  assert.equal(follow(p, 1 / 60, false, clear, 4.45, false), true)
  assert.equal(camera.position.x, p.x)
  // A floating pilot farther west has room for a short boom. Its
  // unclipped endpoint is inland, but the wall stops it over the bay.
  Object.assign(p, { x: -746, y: 0, pitch: 0.7 })
  const wall = (a, b) => Math.min(2.25, a.distanceTo(b))
  assert.equal(follow(p, 1 / 60, false, wall, 4.45, false), true)
})

test('both cameras track the depth state through a shallow dive and recovery', () => {
  const camera = new PerspectiveCamera()
  const follow = chase(camera)
  const p = { ...spawn(), x: -1100, z: 445 }
  for (const y of [2, 0.01, -0.3, -5, -0.002, 0]) {
    p.y = y
    for (const first of [true, false]) {
      follow(p, 1 / 60, first, (a, b) => a.distanceTo(b), 4.5, false)
      assert.equal(camera.position.y < 0, y < 0)
    }
  }
})

test('neutral buoyancy settles at the surface and a deliberate dive stays underwater', () => {
  const p = { ...spawn(), x: -1100, z: 445, y: -0.3 }
  for (let i = 0; i < 480; i++) move(p, 0, 0, 0, false, 1 / 120)
  assert.equal(p.y, 0)
  assert.equal(p.vy, 0)
  for (let i = 0; i < 16; i++) move(p, 0, 0, -1, false, 1 / 120)
  assert.ok(p.y < -0.4)
})
