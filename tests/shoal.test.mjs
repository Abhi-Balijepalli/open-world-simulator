import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { shoal } from '../src/shoal.ts'
import { bedHeight } from '../src/bathymetry.ts'
import { land, spawn } from '../src/world.ts'

function bay(x = -1200, z = 160, yaw = -1.703) {
  const parent = new T.Group()
  const update = shoal(parent)
  assert.equal(parent.children.length, 1)
  const mesh = parent.children[0]
  const camera = new T.PerspectiveCamera(57, 1.6, 0.05, 300)
  const p = { ...spawn(), x, z, yaw, y: -2 }
  camera.rotation.set(0.04, Math.PI - yaw, 0, 'YXZ')
  const matrix = new T.Matrix4()
  function fish(i) {
    mesh.getMatrixAt(i, matrix)
    return new T.Vector3().setFromMatrixPosition(matrix)
  }
  function tick(t, quality = 2) {
    camera.updateMatrixWorld()
    update(t, camera, p, quality)
  }
  camera.position.set(x, p.y + 0.64, z)
  return { tick, fish, mesh, camera, p }
}

test('both dives cross a moving school in the water column at two depths', () => {
  for (const site of [
    [-1200, 160, -1.703],
    [-1330, 840, -1.35],
  ]) {
    const { tick, fish, mesh, camera, p } = bay(...site)
    for (const depth of [2, 7]) {
      p.y = -depth
      camera.position.y = p.y + 0.64
      for (let t = 0; t < 33; t += 0.5) {
        tick(t)
        assert.ok(mesh.visible && mesh.count <= mesh.instanceMatrix.count)
        let seen = 0
        for (let i = 0; i < mesh.count; i++) {
          const v = fish(i)
          assert.ok(!land(v.x, v.z) && v.y < -0.5 && v.y > bedHeight(v.x, v.z) + 0.4)
          v.project(camera)
          if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z > 0 && v.z < 1) seen++
        }
        assert.ok(seen >= 6)
      }
    }
    camera.position.x += 200
    tick(40)
    assert.ok(!mesh.visible && mesh.count === 0)
  }
})

test('camera changes preserve the school, and a passing suit scatters it before it reforms', () => {
  const a = bay(),
    b = bay()
  b.camera.position.x += 5
  for (const view of [a, b]) view.tick(0)
  assert.deepEqual(a.mesh.instanceMatrix.array, b.mesh.instanceMatrix.array)
  const start = a.fish(0)
  const stroke = a.mesh.morphTexture.image.data.slice(1, 3)
  let spread = 0
  for (let i = 1; i <= 360; i++) {
    if (i <= 42) Object.assign(a.p, { x: start.x - 3 + i * 0.15, y: start.y, z: start.z, vx: 9 })
    else Object.assign(a.p, b.p)
    a.tick(i / 60)
    b.tick(i / 60)
    spread = Math.max(spread, a.fish(0).distanceTo(b.fish(0)))
  }
  assert.ok(spread > 0.5)
  assert.ok(a.fish(0).distanceTo(b.fish(0)) < 0.02)
  assert.notDeepEqual(a.mesh.morphTexture.image.data.slice(1, 3), stroke)
})
