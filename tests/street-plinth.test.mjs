import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { streetPlinth } from '../src/streetPlinth.ts'
import { floorPitch, wallRun } from '../src/wallLayout.ts'

function fixture(walls, paving = () => 0) {
  const xyz = [],
    uv = [],
    runs = []
  for (const { style = 3, z = -10, flags = 0, scale = 1 } of walls) {
    const roof = floorPitch(style) * 4
    runs.push((xyz.length / 3) * wallRun.stride + style + flags)
    xyz.push(-8, -3, z, 8, -3, z, 8, roof * scale, z, -8, roof * scale, z)
    uv.push(0, -3 / scale, 16, -3 / scale, 16, roof, 0, roof)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      xyz.map(() => 0.5),
      3,
    ),
  )
  geometry.computeBoundingSphere()
  const materials = Array.from({ length: 6 }, () => new T.MeshStandardMaterial())
  const map = new T.Texture()
  map.userData.frontageRevision = 0
  materials[0].userData.skyline = { map }
  const district = new T.Mesh(geometry, materials)
  district.userData.wallRuns = new Uint32Array(runs)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(57, 1.6)
  camera.position.y = 1.7
  const stream = streetPlinth(scene, [district], camera, paving)
  assert.equal(scene.children.length, 1)
  const mesh = scene.children[0]
  assert.equal(mesh.material, materials[5])
  mesh.geometry.computeBoundingBox()
  function update(quality = 2, fast = false) {
    stream(camera.position, quality, fast)
    return mesh.count
  }
  function bounds(i) {
    const m = new T.Matrix4()
    mesh.getMatrixAt(i, m)
    assert.ok(m.determinant() > 0)
    return mesh.geometry.boundingBox.clone().applyMatrix4(m)
  }
  return { mesh, camera, map, position: geometry.attributes.position, update, bounds }
}

test('street coping meets sloped paving in level steps below the actual first sill', () => {
  const grade = (x) => 0.12 * x - 0.55
  const sills = [0.853, 0.56, 0.693, 0.816]
  for (const [style, sill] of sills.entries()) {
    const scale = 0.86
    const { update, bounds } = fixture([{ style, scale }], grade)
    const count = update()
    assert.ok(count >= 10)
    let previous
    for (let i = 0; i < count; i++) {
      const { min, max } = bounds(i)
      assert.ok(min.z >= -10.01 && max.z > -9.9 && max.z < -9.78)
      assert.ok(min.y < grade(min.x) && max.y > grade(min.x))
      assert.ok(max.y < sill * scale)
      if (previous) {
        assert.ok(Math.abs(previous.x - min.x) < 1e-5)
        const steps = (max.y - previous.y) / 0.28
        assert.ok(steps > -1e-5 && Math.abs(steps - Math.round(steps)) < 1e-5)
      }
      previous = max
    }
    assert.ok(previous.y - bounds(0).max.y > 0.7)
  }
})

test('a street-facing shop stays clear and broken walls retract before the next camera move', () => {
  const { map, mesh, position, update, bounds } = fixture([{ z: -7, flags: wallRun.shops }, {}])
  const count = update()
  assert.equal(count, 12)
  for (let i = 0; i < count; i++) assert.ok(bounds(i).max.z < -9)
  const original = position.array.slice()
  for (let i = 4; i < 8; i++) position.setY(i, -300)
  map.userData.frontageRevision++
  assert.equal(update(), 0)
  assert.equal(mesh.visible, false)
  position.array.set(original)
  map.userData.frontageRevision++
  assert.equal(update(), count)
  assert.equal(mesh.visible, true)
})

test('one bounded upload serves the whole street through camera turns and changes in field of view', () => {
  const walls = Array.from({ length: 80 }, (_, i) => ({ z: -26 + 0.25 * i }))
  const { camera, mesh, update, bounds } = fixture(walls)
  assert.equal(update(), 440)
  assert.ok(bounds(0).max.z > -6.25)
  const version = mesh.instanceMatrix.version
  camera.rotation.y += Math.PI
  camera.fov += 7
  update()
  assert.equal(mesh.instanceMatrix.version, version)
  assert.equal(mesh.instanceMatrix.updateRanges.length, 1)
  assert.equal(mesh.instanceMatrix.updateRanges[0].count, mesh.count * 16)
  assert.equal(update(3), mesh.instanceMatrix.count)
  assert.equal(update(3, true), 0)
  assert.equal(update(0), 0)
  camera.position.y = 150
  assert.equal(update(3), 0)
})
