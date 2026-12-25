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
    camera.position.set(0, -3, 0)
    tick(40)
    assert.ok(!mesh.visible && mesh.count === 0)
  }
})

test('a school passes close to the center of the helmet on the Elliott Bay dive', () => {
  const { tick, fish, mesh, camera, p } = bay()
  camera.rotation.x = 0.13
  for (const depth of [7, 6]) {
    p.y = -depth
    camera.position.y = p.y + 0.64
    for (const t of [0, 0.5, 1, 2, 3]) {
      tick(t)
      let near = 0
      for (let i = 0; i < mesh.count; i++) {
        const v = fish(i)
        const r = v.distanceTo(camera.position)
        v.project(camera)
        if (r >= 3 && r <= 6 && Math.abs(v.x) < 0.6 && Math.abs(v.y) < 0.6 && v.z > 0 && v.z < 1)
          near++
      }
      assert.ok(near >= 8)
    }
  }
})

test('small groups at depth, in the canal and offshore stay sparse and repeatable', () => {
  const { tick, fish, mesh, camera, p } = bay()
  function visit(x, y, z) {
    Object.assign(p, { x, y, z })
    camera.position.set(x, y + 0.64, z)
    tick(4, 3)
    assert.ok(mesh.count <= 104)
    return Array.from({ length: mesh.count }, (_, i) => fish(i))
  }
  const deep = visit(-1200, -18, 160).filter((v) => v.distanceTo(camera.position) < 9)
  assert.ok(deep.length >= 8 && deep.length <= 20)
  const canal = visit(503, -4, -4756)
  assert.ok(canal.length >= 8 && canal.length <= 24)
  let found = 0
  let sampled = 0
  let example
  for (let x = -3300; x < -2100; x += 70) {
    for (let z = 0; z < 900; z += 70) {
      const shoals = visit(x, -6, z)
      sampled++
      if (shoals.length) {
        found++
        example ??= { x, z, shoals }
      }
    }
  }
  assert.ok(found > 0 && found < sampled / 2)
  assert.deepEqual(visit(example.x, -6, example.z), example.shoals)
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
    if (i <= 42)
      for (let j = 0; j < a.mesh.count; j++) {
        const v = a.fish(j)
        const dy = Math.max(0, Math.abs(v.y - a.p.y) - 0.82)
        assert.ok(Math.hypot(v.x - a.p.x, dy, v.z - a.p.z) >= 0.759)
      }
    spread = Math.max(spread, a.fish(0).distanceTo(b.fish(0)))
  }
  assert.ok(spread > 0.5)
  assert.ok(a.fish(0).distanceTo(b.fish(0)) < 0.02)
  assert.notDeepEqual(a.mesh.morphTexture.image.data.slice(1, 3), stroke)
})

test('passing the lens hides only close fish and a fast return clears old avoidance', () => {
  const a = bay()
  a.tick(0)
  const origin = a.camera.position.clone()
  const count = a.mesh.count
  const start = a.fish(0)
  a.camera.position.copy(start)
  a.tick(0)
  assert.ok(a.mesh.count < count)
  for (let i = 0; i < a.mesh.count; i++) assert.ok(a.fish(i).distanceTo(start) > 0.37)
  a.camera.position.copy(origin)
  a.tick(0)
  assert.deepEqual(a.fish(0), start)

  Object.assign(a.p, { x: start.x, y: start.y, z: start.z, vx: 40 })
  a.tick(0.01)
  assert.ok(a.fish(0).distanceTo(start) > 0.7)
  Object.assign(a.p, { x: 503, y: -3, z: -4756, vx: 0 })
  a.camera.position.set(a.p.x, a.p.y, a.p.z)
  a.tick(0.02)
  const fresh = bay()
  Object.assign(a.p, fresh.p)
  a.camera.position.copy(origin)
  for (const v of [a, fresh]) v.tick(0.03)
  assert.deepEqual(a.fish(0), fresh.fish(0))
})
