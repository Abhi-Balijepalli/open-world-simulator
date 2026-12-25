import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { emitter, integrate, particleHalfHeight, restOn } from '../src/particles.ts'
import { particles } from '../src/effects.ts'
import { terrainHeight } from '../src/world.ts'

test('a slab loses support immediately when the neighboring roof collapses', () => {
  const { emit, pool } = emitter(1)
  emit('panel', 1, 100, 1, 1, 12)
  const q = pool[0]
  restOn(q, 0, 100)
  integrate(q, 1 / 120, undefined, (i) => (i === 0 ? 100 : NaN))
  assert.ok(q.sleep && q.y === 100 + particleHalfHeight(q))
  const top = q.y
  integrate(q, 1 / 120, undefined, () => 86)
  assert.ok(!q.sleep && q.vy < 0 && q.y < top && q.y > 100)
  restOn(q, 2, 86)
  emit('steel', 1, 120, 1, 1, 0)
  assert.equal(q.restHeight, undefined)
  assert.equal(q.support, undefined)
})

test('grazing impacts retain horizontal motion before settling', () => {
  const { emit, pool } = emitter()
  emit('panel', 1, terrainHeight(1, 1), 1, 1, 0)
  const q = pool[0]
  q.vx = 20
  integrate(q, 1 / 120)
  assert.ok(!q.sleep && q.vx > 1.5 && q.vx < 20)
  for (let i = 0; i < 240; i++) integrate(q, 1 / 120)
  assert.ok(q.sleep && q.vx === 0 && q.vy === 0)
})

test('the rendered bottom of a shrinking panel stays on its supporting plane', () => {
  const scene = new T.Scene()
  const fx = particles(scene)
  const cam = new T.PerspectiveCamera()
  fx.emit('panel', 1, 100, 1, 1, 0, Infinity, 0, (q) => {
    q.life = 0.5
    restOn(q, 0, 100)
  })
  const mesh = scene.getObjectByName('Broken floor panels')
  const matrix = new T.Matrix4()
  for (let i = 0; i < 4; i++) {
    fx.tick(0.1, cam, undefined, undefined, false, () => 100)
    assert.equal(mesh.count, 1)
    mesh.getMatrixAt(0, matrix)
    assert.ok(Math.abs(mesh.geometry.boundingBox.clone().applyMatrix4(matrix).min.y - 100) < 1e-5)
  }
})

test('all four corners of the bottom face lie along the local Seattle terrain grade', () => {
  const scene = new T.Scene()
  const fx = particles(scene)
  const x = 1200,
    z = 250,
    h = terrainHeight(x, z)
  fx.emit('panel', x, h, z, 1, 0, Infinity, -1, (q) => restOn(q, -1, h))
  fx.tick(1 / 60, new T.PerspectiveCamera())
  const mesh = scene.getObjectByName('Broken floor panels')
  const matrix = new T.Matrix4()
  mesh.getMatrixAt(0, matrix)
  const dx = terrainHeight(x + 0.5, z) - terrainHeight(x - 0.5, z)
  const dz = terrainHeight(x, z + 0.5) - terrainHeight(x, z - 0.5)
  assert.ok(Math.abs(dz) > 0.1)
  for (const u of [-0.565, 0.565])
    for (const v of [-0.36, 0.36]) {
      const p = new T.Vector3(u, -0.09, v).applyMatrix4(matrix)
      assert.ok(Math.abs(p.y - h - (p.x - x) * dx - (p.z - z) * dz) < 1e-5)
    }
})
