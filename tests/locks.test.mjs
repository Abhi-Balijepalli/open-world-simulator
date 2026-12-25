import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { ballardLocks } from '../src/ballardLocks.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { land, spawn, sole } from '../src/world.ts'

test('Ballard Locks keep a navigable channel beside the small gates and six spillway bays', (t) => {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture())
  const scene = new T.Scene()
  const root = ballardLocks(scene)
  const model = landmarkCollision(scene)
  const p = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(root.matrix)
  for (const z of [-34, -27, -21]) {
    assert.equal(model.sweep(p(-123, 2, z), p(257, 2, z)).name, '')
    for (let x = -123; x < 257; x += 2) {
      const point = p(x, 2, z)
      assert.equal(land(point.x, point.z), false, 'Shore intrudes at ' + [x, z])
    }
  }
  assert.equal(model.sweep(p(-24, 2, -0.8), p(1, 2, -0.8)).name, 'Ballard Locks')
  const deck = (x, z) => {
    const hit = model.scan(new T.Ray(p(x, 25, z), new T.Vector3(0, -1, 0)), 32)
    assert.equal(hit?.name, 'Ballard Locks')
    return 25 - hit.distance
  }
  assert.ok(Math.abs(deck(49, -10) - 13.45) < 0.01)
  for (const [x, z] of [
    [0, -11],
    [0, 7],
    [40.7, -1],
  ]) {
    assert.ok(Math.abs(deck(x, z) - 6.98) < 0.01)
  }
  for (let j = 0; j < 6; j++) {
    const z = 10.15 + ((j + 0.5) * 71.63) / 6
    assert.equal(model.sweep(p(16, 2, z), p(54, 2, z)).name, 'Ballard Locks')
    assert.ok(Math.abs(deck(34.6, z) - 6.98) < 0.01)
  }
  const pilot = { ...spawn(), ...p(34.6, 4, 12), vy: -65 }
  model.collide(pilot, p(34.6, 20, 12))
  assert.ok(pilot.grounded)
  assert.ok(Math.abs(pilot.y - sole - 6.98) < 0.002)
  assert.equal(model.sweep(p(34.6, pilot.y, 12), p(34.6, pilot.y, 80)).name, '')
})
