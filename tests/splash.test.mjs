import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { surfaceSplash } from '../src/splash.ts'
import { spawn } from '../src/world.ts'

function setup(t) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  camera.position.set(0, 2, 5)
  camera.updateMatrixWorld()
  const water = surfaceSplash(scene)
  assert.equal(scene.children.length, 1)
  const mesh = scene.children[0]
  t.after(() => {
    mesh.geometry.dispose()
    mesh.material.map.dispose()
    mesh.material.dispose()
  })
  const p = { ...spawn(), x: 0, z: 0, y: 0.1, speed: 13, vy: 13 }
  const { uv, position } = mesh.geometry.attributes
  const draw = (dt) => {
    water.tick(dt, camera)
    const count = mesh.geometry.drawRange.count
    assert.ok(count <= mesh.geometry.index.count)
    const foam = [],
      drops = []
    for (let i = 0; i < count / 6; i++) {
      const a = new T.Vector3().fromBufferAttribute(position, i * 4)
      const b = new T.Vector3().fromBufferAttribute(position, i * 4 + 1)
      const c = new T.Vector3().fromBufferAttribute(position, i * 4 + 3)
      const width = a.distanceTo(b)
      const center = a.lerp(c, 0.5)
      if (uv.getY(i * 4) >= 0.5) drops.push({ width, y: center.y })
      else foam.push(center)
    }
    return { drops, foam }
  }
  return { water, p, mesh, camera, draw }
}

test('the crown spreads while small droplets arc and return to the water', (t) => {
  const { water, p, mesh, draw } = setup(t)
  water.splash(p)
  const start = draw(0.15)
  assert.ok(mesh.visible && !mesh.material.depthWrite && mesh.material.forceSinglePass)
  assert.ok(start.drops.length > 80 && start.drops.every((d) => d.width > 0 && d.width < 0.03))
  assert.ok(start.foam.some((p) => p.y > 0.1) && start.foam.every((p) => p.y < 0.5))
  const a = start.drops[0].y,
    b = draw(0.025).drops[0].y,
    c = draw(0.025).drops[0].y
  assert.ok(Math.abs((a - 2 * b + c) / 0.025 ** 2 + 9.81) < 0.001)
  const late = draw(0.93)
  assert.equal(late.drops.length, 0)
  assert.ok(late.foam[0].length() > 2 * start.foam[0].length())
  assert.ok(late.foam.every((p) => p.y < 0.06))
  draw(1)
  assert.equal(mesh.visible, false)
})

test('repeated impacts stay bounded, disappear below water and clear on reset', (t) => {
  const { water, p, mesh, draw, camera } = setup(t)
  for (let i = 0; i < 20; i++) water.splash(p, 400)
  assert.ok(draw(0.16).drops.length > 300)
  camera.position.y = -1
  assert.equal(draw(0.05).foam.length, 0)
  camera.position.y = 1
  assert.ok(draw(0.05).foam.length)
  water.clear()
  assert.equal(mesh.visible, false)
  assert.equal(draw(0.01).drops.length, 0)
})
