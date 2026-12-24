import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { crownTint, treeModel } from '../src/vegetationMesh.ts'
import { CanopyView } from '../src/vegetationView.ts'

test('tree levels keep comparable heights, finite normals and bounded geometry', () => {
  const normal = new Vector3()
  for (const fir of [false, true]) {
    for (const lod of [0, 1, 2]) {
      const mesh = treeModel(fir, lod)
      mesh.computeBoundingBox()
      const { min, max } = mesh.boundingBox
      assert.ok(min.y < 0 && min.y > -0.08)
      assert.ok(max.y > 0.95 && max.y < 1.1)
      const span = fir ? 0.5 : 0.84
      assert.ok(max.x - min.x > span && max.z - min.z > span)
      assert.ok(mesh.index.count / 3 <= [36, 360, 2600][lod])
      for (let i = 0; i < mesh.attributes.position.count; i++) {
        normal.fromBufferAttribute(mesh.attributes.normal, i)
        assert.ok(Math.abs(normal.length() - 1) < 0.0001)
      }
    }
  }
})

test('regional color remains deterministic and firs stay evergreen', () => {
  let warm = 0
  for (let i = 0; i < 500; i++) {
    const args = [i * 9, i * 7, 85, i / 500]
    const fir = crownTint(true, ...args)
    assert.ok(fir.g > fir.r && fir.g > fir.b)
    const maple = crownTint(false, ...args)
    assert.ok(maple.equals(crownTint(false, ...args)))
    if (maple.r > maple.g) warm++
  }
  assert.ok(warm > 40 && warm < 130)
})

test('distant canopy culling allows small camera moves and refreshes on turns, zoom and preset changes', () => {
  const camera = new PerspectiveCamera(60, 1, 0.1, 4000)
  const view = new CanopyView()
  assert.ok(view.update(camera, 2))
  assert.ok(view.visible(0, 0, -500, 15, 500))
  assert.ok(!view.visible(0, 0, 500, 15, 500))
  // A tree 35 degrees off-axis can enter view before the next refresh.
  assert.ok(view.visible(350, 0, -500, 12, 610))
  camera.position.x = 6
  camera.rotation.y = -0.1
  camera.updateMatrixWorld()
  assert.ok(!view.update(camera, 2))
  camera.rotation.y = Math.PI
  camera.updateMatrixWorld()
  assert.ok(view.update(camera, 2))
  assert.ok(view.visible(0, 0, 500, 15, 500))
  assert.ok(!view.visible(0, 0, -500, 15, 500))
  camera.aspect = 1.9
  camera.updateProjectionMatrix()
  assert.ok(view.update(camera, 2))
  assert.ok(view.update(camera, 3))
  camera.position.x = 20
  camera.updateMatrixWorld()
  assert.ok(view.update(camera, 3))
})
