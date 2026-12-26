import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { windowBay } from '../src/bayGeometry.ts'
import { facadeRelief } from '../src/facadeRelief.ts'
import { bayCounts, floorPitch, wallRun } from '../src/wallLayout.ts'

// Four 4 m floors above a 3 m foundation. The bottom vertices extend below
// grade, but the atlas starts at street level, independent of floor pitch.
function fixture(walls) {
  const p = [],
    uv = [],
    runs = []
  for (const { z = -24, style = 1, flags = 0, phase = 0 } of walls) {
    runs.push((p.length / 3) * wallRun.stride + style + flags)
    p.push(-8, -3, z, 8, -3, z, 8, 16, z, -8, 16, z)
    const u = (16 * phase) / bayCounts[style]
    const pitch = floorPitch(style)
    const lo = -0.75 * pitch,
      hi = 4 * pitch
    uv.push(u, lo, u + 16, lo, u + 16, hi, u, hi)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geometry.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      p.map(() => 0.6),
      3,
    ),
  )
  geometry.computeBoundingSphere()
  const materials = Array.from({ length: 6 }, () => new T.MeshBasicMaterial())
  const map = new T.Texture()
  map.userData.frontageRevision = 0
  materials[0].userData.skyline = { map }
  const district = new T.Mesh(geometry, materials)
  district.userData.wallRuns = new Uint32Array(runs)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(60, 1.6)
  camera.position.y = 8
  const stream = facadeRelief(scene, [district], camera)
  const meshes = scene.children.filter((o) => o.userData.relief)
  const windows = meshes.filter((o) => o.name.startsWith('Window bays'))
  function update(quality = 2, fast = false) {
    stream(camera.position, quality, fast)
    return windows.reduce((sum, o) => sum + o.count, 0)
  }
  return { meshes, camera, map, geometry, update, get: (name) => scene.getObjectByName(name) }
}

test('every window profile has finite, nondegenerate faces inside a single atlas bay', () => {
  for (const style of [0, 1, 2, 3]) {
    for (const wide of style === 2 ? [false, true] : [false]) {
      const geometry = windowBay(style, wide)
      geometry.computeBoundingBox()
      const { min, max } = geometry.boundingBox
      assert.ok(min.x >= 0 && max.x <= 16 / bayCounts[style] + 1e-5)
      assert.ok(min.y >= 0 && max.y <= floorPitch(style))
      assert.ok(min.z >= -0.01 && max.z > 0.1 && max.z <= 0.4)
      const { position, color, normal } = geometry.attributes
      for (const attr of [position, color, normal]) {
        assert.equal(attr.count, position.count)
        assert.ok(attr.array.every(Number.isFinite))
      }
      const indices = geometry.index.array
      const point = (i) => new T.Vector3().fromBufferAttribute(position, indices[i])
      for (let i = 0; i < indices.length; i += 3) {
        const a = point(i)
        assert.ok(
          point(i + 1)
            .sub(a)
            .cross(point(i + 2).sub(a))
            .lengthSq() > 1e-12,
        )
      }
    }
  }
})

test('shopfronts stay clear, upper bays follow the surveyed eave and damage refreshes in place', () => {
  const { meshes, map, geometry, get, update } = fixture([
    { flags: wallRun.shops | wallRun.residential },
  ])
  assert.equal(update(), 12)
  assert.ok(get('Juliet railings').count > 0)
  const before = meshes.map((mesh) => mesh.count)
  const matrix = new T.Matrix4()
  for (const mesh of meshes) {
    mesh.geometry.computeBoundingBox()
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      assert.ok(matrix.determinant() > 0)
      const { min, max } = mesh.geometry.boundingBox.clone().applyMatrix4(matrix)
      assert.ok(min.x >= -8 && max.x <= 8)
      assert.ok(min.y >= 4 && max.y <= 16)
      assert.ok(min.z >= -24.01 && max.z > -24 && max.z < -23)
    }
  }
  const pos = geometry.attributes.position
  const original = pos.array.slice()
  for (let i = 0; i < pos.count; i++) pos.setY(i, -300)
  map.userData.frontageRevision++
  assert.equal(update(), 0)
  assert.ok(meshes.every((mesh) => !mesh.visible && mesh.count === 0))
  pos.array.set(original)
  map.userData.frontageRevision++
  assert.equal(update(), 12)
  assert.deepEqual(
    meshes.map((mesh) => mesh.count),
    before,
  )
})

test('a projecting frontage keeps shallow trim when the neighboring wall disappears', () => {
  const { get, geometry, map, update } = fixture([
    { style: 3, z: -18 },
    { flags: wallRun.projecting | wallRun.residential },
  ])
  assert.equal(update(), 40)
  assert.ok(get('Fluted pilasters').visible)
  for (let i = 0; i < 4; i++) geometry.attributes.position.setY(i, -300)
  map.userData.frontageRevision++
  assert.equal(update(), 16)
  for (const name of ['Fluted pilasters', 'Stepped courses', 'Juliet railings']) {
    assert.equal(get(name).visible, false)
  }
  const bays = get('Window bays 1')
  const matrix = new T.Matrix4()
  for (let i = 0; i < bays.count; i++) {
    bays.getMatrixAt(i, matrix)
    assert.equal(matrix.elements[14], -24)
    assert.ok(matrix.elements[10] > 0 && matrix.elements[10] < 0.6)
  }
})

test('detail range follows quality, speed, camera heading and district changes', () => {
  const { camera, meshes, get, update } = fixture([{ z: -68, style: 2, phase: 1 }])
  assert.equal(update(0), 0)
  assert.ok(meshes.every((m) => !m.visible))
  assert.equal(update(1), 0)
  assert.equal(update(2), 32)
  const wide = get('Window bays 4')
  const matrix = new T.Matrix4()
  assert.equal(wide.count, 16)
  wide.getMatrixAt(0, matrix)
  assert.equal(matrix.elements[12], -6)
  assert.equal(update(3, true), 0)
  camera.position.z = 34
  assert.equal(update(2), 0)
  assert.equal(update(3), 32)
  camera.rotation.y = Math.PI
  assert.equal(update(3), 0)
  camera.rotation.y = 0
  camera.position.z = -40
  assert.equal(update(3, true), 32)
  camera.position.z = -80
  assert.equal(update(), 0)
  camera.position.x = 1000
  assert.equal(update(), 0)
  assert.ok(meshes.every((m) => !m.visible))
})

test('a dense block prioritizes nearby walls within the instance budgets', () => {
  const walls = Array.from({ length: 200 }, (_, i) => ({ z: -40 + i / 10, style: i % 4 }))
  const { meshes, get, update } = fixture(walls)
  let previous = 0
  for (const [quality, limit] of [
    [1, 620],
    [2, 1450],
    [3, 2600],
  ]) {
    const count = update(quality)
    assert.ok(count > previous && count <= limit)
    previous = count
    for (const mesh of meshes) {
      assert.ok(mesh.count <= mesh.instanceMatrix.count && mesh.count <= mesh.instanceColor.count)
      assert.equal(mesh.visible, mesh.count > 0)
    }
    const matrix = new T.Matrix4()
    get('Window bays 3').getMatrixAt(0, matrix)
    assert.ok(Math.abs(matrix.elements[14] + 20.1) < 1e-5)
  }
})
