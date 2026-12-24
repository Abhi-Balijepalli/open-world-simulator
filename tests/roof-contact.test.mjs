import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { roofscape } from '../src/roofscape.ts'
import { collisionGrid, moveAgainstBuildings, footHeight, radius } from '../src/structure.ts'
import { move, spawn } from '../src/world.ts'
import { chase } from '../src/chase.ts'

const local = (x, y, z) => ({ x: 62 + 0.8 * x - 0.6 * z, y, z: 5 + 0.6 * x + 0.8 * z })
const ring = [local(-23, 0, -16), local(-23, 0, 16), local(23, 0, 16), local(23, 0, -16)]
const host = { x: 62, z: 5, w: 56, d: 56, h: 70, base: 30, hp: 3, ring }
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, x + ' vs ' + y)
test('rotated plant rooms carry the suit, block the camera and disappear with a fractured shell', () => {
  const fixtures = []
  const g = { positions: [], uv: [], colors: [], faces: [[], [], [], [], [], []] }
  let room
  roofscape(
    g,
    ring,
    62,
    5,
    100,
    70,
    0,
    512,
    0.8,
    0.6,
    undefined,
    (x, y, z, w, h, d) => {
      if (!room) room = { x, y, z, w, h, d }
    },
    fixtures,
  )
  const b = { ...host, fixtures }
  const hit = collisionGrid([b])
  const { x, z, d } = room
  const a = { x: x - 0.6 * (d / 2 + 0.9), y: 100 + footHeight, z: z + 0.8 * (d / 2 + 0.9) }
  const center = { x, z, y: a.y }
  const entry = hit(a, center, 0.17, 0.17)
  near(entry.t * (d / 2 + 0.9), 0.9 - 0.17)
  const p = { ...spawn(), ...center, vx: 0.6, vz: -0.8, vy: 0 }
  moveAgainstBuildings(p, a, hit, () => assert.fail('ordinary walking caused damage'))
  near(Math.hypot(p.x - x, p.z - z), d / 2 + radius)
  assert.equal(p.grounded, true)
  const from = { x, z, y: 114 },
    to = { x, z, y: 98 }
  const landing = hit(from, to)
  assert.equal(landing.index, 0)
  // The raised fan cabinet covers the middle of the plant room.
  near(114 - 16 * landing.t, 100 + 4.24 + 0.78 + footHeight)
  const u = room.w * 0.3
  const offset = { x: x + 0.8 * u, z: z + 0.6 * u }
  near(114 - 16 * hit({ ...from, ...offset }, { ...to, ...offset }).t, 100 + 4.24 + footHeight)
  assert.equal(hit(from, to, radius, footHeight, 0).index, -1)
  b.fixtures = undefined
  near(114 - 16 * hit(from, to).t, 100 + footHeight)
  assert.equal(hit(a, center, 0.17, 0.17).index, -1)
  b.fixtures = fixtures
  near(114 - 16 * hit(from, to).t, 100 + 4.24 + 0.78 + footHeight)
})

test('inspection can use the other shoulder when the camera faces a wall', () => {
  const camera = new T.PerspectiveCamera()
  const p = { ...spawn(), x: 0, z: 0, y: 110, yaw: 0, pitch: 0, grounded: true }
  const follow = chase(camera)
  const clearance = (a, b) => (b.z > 1 ? a.distanceTo(b) / b.z : a.distanceTo(b))
  for (let n = 0; n < 60; n++)
    assert.equal(follow(p, 1 / 60, false, clearance, 3, false, Math.PI, 0, 0.13), false)
  assert.ok(camera.position.z <= 1)
  const view = camera.getWorldDirection(new T.Vector3())
  const toPlayer = new T.Vector3(p.x, p.y, p.z).sub(camera.position)
  assert.ok(toPlayer.length() > 2.9 && view.dot(toPlayer.normalize()) > 0.99)
})

test('walking follows a raised ramp, then permits takeoff and an exact return', () => {
  const p = {
    ...spawn(),
    x: -87.974,
    z: 124.947,
    y: 46 + footHeight,
    grounded: true,
    yaw: 0,
    pitch: 0,
  }
  const floor = (_x, z) => 46 + 0.1 * (z - 124.947)
  for (let i = 0; i < 80; i++) {
    move(p, 1, 0, 0, false, 1 / 120, false, false, floor)
    near(p.y, floor(p.x, p.z) + footHeight)
    assert.ok(p.grounded)
  }
  move(p, 0, 0, 1, false, 1 / 120, false, false, floor)
  assert.ok(!p.grounded)
  for (let i = 0; i < 60; i++) move(p, 0, 0, -1, false, 1 / 120, false, false, floor)
  assert.ok(p.grounded)
  near(p.y, floor(p.x, p.z) + footHeight)
})
