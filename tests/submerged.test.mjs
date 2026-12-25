import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { ballardBridge } from '../src/ballardBridge.ts'
import { bedHeight } from '../src/bathymetry.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { submergedFaces } from '../src/submerged.ts'
import { waterContact } from '../src/waterContact.ts'
import { spawn } from '../src/world.ts'

test('waterline clipping retains wet polygons, including a flush underside, without dry triangles', () => {
  const clip = (a, b, c) => submergedFaces(new Float32Array([0, a, 0, 1, b, 0, 0, c, 1]))
  assert.equal(clip(1, 2, 1), undefined)
  assert.equal(clip(0, 1, 0), undefined)
  assert.equal(submergedFaces(new Float32Array([0, -1, 0, 0, -1, 0, 0, -2, 0])), undefined)
  for (const [a, b, c, count] of [
    [0, 0, 0, 3],
    [-1, 0, 2, 3],
    [2, -1, 2, 3],
    [-1, -1, 1, 6],
    [-5, -2, -5, 3],
  ]) {
    const g = clip(a, b, c)
    for (const attribute of Object.values(g.attributes)) {
      assert.equal(attribute.count, count)
      assert.ok(attribute.array.every(Number.isFinite))
    }
    for (let i = 0; i < count; i++) assert.ok(g.attributes.position.getY(i) <= 0)
  }
})

test('both bridge footings match the visible triangles, scanner and ascent limit, with an open channel', (t) => {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture())
  const scene = new T.Scene()
  const { root } = ballardBridge(scene)
  const model = landmarkCollision(scene)
  const mesh = new T.Mesh(model.submerged(), new T.MeshBasicMaterial({ side: T.DoubleSide }))
  for (const z of [-38, 0, 38]) {
    const start = new T.Vector3(0, -7, z).applyMatrix4(root.matrix)
    const cast = new T.Raycaster(start, new T.Vector3(0, 1, 0), 0, 7)
    const hit = model.scan(cast.ray, 7)
    const [visible] = cast.intersectObject(mesh, false)
    const p = { ...spawn(), ...start, y: 0, vy: 15 }
    model.collide(p, start)
    if (z === 0) {
      assert.equal(hit, undefined)
      assert.equal(visible, undefined)
      assert.equal(p.y, 0)
      continue
    }
    assert.equal(hit.name, 'Ballard Bridge')
    assert.ok(Math.abs(visible.distance - hit.distance) < 1e-5)
    assert.ok(Math.abs(p.y + 2.07) < 0.001)
    assert.equal(p.vy, 0)
    assert.ok(!p.grounded)
    p.y -= 1
    const old = new T.Vector3().copy(p)
    p.y += 0.5
    model.collide(p, old)
    assert.ok(p.y < -2.5)
  }
  // The timber guides and the counterweight rows must still be solid
  // just above the canal bed. The pilot can swim out along the middle.
  const pose = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(root.matrix)
  for (const end of [-1, 1]) {
    assert.equal(model.sweep(pose(0, -3, 38 * end), pose(0, -3, 0)).name, '')
    for (const [x, z] of [
      [2.65, 37.6],
      [9.7, 28.58],
      [0, 62.96],
    ]) {
      const post = pose(x, 0, z * end)
      const y = bedHeight(post.x, post.z) + 0.3
      const a = pose(x, y, (z - 2) * end)
      const b = pose(x, y, (z + 2) * end)
      const ray = new T.Raycaster(a, b.clone().sub(a).normalize(), 0, 4)
      const [visible] = ray.intersectObject(mesh, false)
      const contact = model.scan(ray.ray, 4)
      assert.equal(contact?.name, 'Ballard Bridge')
      assert.ok(Math.abs(visible.distance - contact.distance) < 1e-5)
      assert.equal(model.sweep(a, b).name, 'Ballard Bridge')
    }
  }
})

test('rays stop at the exact waterline and respect a shorter range even with an axis aligned direction', () => {
  const p = new T.Vector3(-1200, -7, 160)
  const up = new T.Vector3(0, 1, 0)
  assert.equal(waterContact(p, up, 6.99), undefined)
  assert.deepEqual(waterContact(p, up, 7), { distance: 7, surface: 'Water surface' })
  assert.equal(waterContact(p, up, 9, 0, false), undefined)
  assert.equal(waterContact(p, new T.Vector3(), 1), undefined)
  assert.equal(waterContact(p, new T.Vector3(0, 0, 1), 1), undefined)
})
