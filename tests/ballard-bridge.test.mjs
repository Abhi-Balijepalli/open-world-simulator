import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { ballardBridge } from '../src/ballardBridge.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { grid, sole, spawn } from '../src/world.ts'

test('Ballard Bridge carries a continuous landing surface above an open navigation channel', (t) => {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture())
  const scene = new T.Scene()
  const { root, height } = ballardBridge(scene)
  const model = landmarkCollision(scene)
  const local = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(root.matrix)
  const at = local(0, 0, 0)
  const middle = grid(47.659812, -122.376219)
  assert.ok(Math.hypot(at.x - middle.x, at.z - middle.z) < 0.02)

  // Surveyed road grade and the offset operator house on the southeast pier.
  const hit = (x, z) => {
    const ray = new T.Ray(local(x, 50, z), new T.Vector3(0, -1, 0))
    const contact = model.scan(ray, 52)
    assert.equal(contact?.name, 'Ballard Bridge')
    return 50 - contact.distance
  }
  for (const [s, h] of [
    [-275, 15.63],
    [-125, 19.73],
    [0, 21.32],
    [175, 20.61],
    [400, 19.68],
    [575, 18.79],
  ])
    assert.ok(Math.abs(hit(1.6, s) - h) < 0.1)
  assert.ok(Math.abs(hit(10.8, 44) - 28.86) < 0.08)
  for (let s = -285; s < 600; s += 3.1)
    assert.ok(Math.abs(hit(-1.6, s) - height(s)) < 0.002, 'Deck seam at ' + s)
  for (const z of [-15, 0, 15]) {
    assert.equal(model.sweep(local(-62, 9, z), local(62, 9, z)).name, '')
  }
  for (const z of [-38, 38]) {
    assert.equal(model.sweep(local(-62, 9, z), local(62, 9, z)).name, 'Ballard Bridge')
  }
  const below = model.sweep(local(0, 5, 0), local(0, 36, 0))
  assert.equal(below.name, 'Ballard Bridge')
  assert.ok(below.ny < -0.99)

  const p = { ...spawn(), ...local(1.6, 8, 2), vy: -105 }
  model.collide(p, local(1.6, 40, 2))
  assert.ok(p.grounded)
  assert.ok(Math.abs(p.y - height(2) - sole) < 0.005)
  // Walk the seam between the two bascule leaves, then lift off.
  for (let i = 0; i < 48; i++) {
    const prev = new T.Vector3().copy(p)
    const next = local(1.6, p.y, 2 - 0.1 * (i + 1))
    Object.assign(p, next, { grounded: false })
    model.collide(p, prev)
    assert.ok(p.grounded)
    assert.ok(Math.abs(p.y - height(2 - 0.1 * (i + 1)) - sole) < 0.005)
  }
  const prev = new T.Vector3().copy(p)
  p.y += 2
  p.vy = 5
  p.grounded = false
  model.collide(p, prev)
  assert.equal(p.grounded, false)
})
