import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera } from 'three'
import { chase } from '../src/chase.ts'
import { spawn, move } from '../src/world.ts'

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
