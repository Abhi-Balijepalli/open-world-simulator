import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { storefrontGardens } from '../src/storefrontGardens.ts'

const display = (x) => ({ x, y: 40.41, z: 68, dx: 2, dz: 0, tile: 4, door: false, house: false })
function garden(windows, height = () => 40) {
  const scene = new T.Scene()
  const map = new T.Texture()
  map.userData.frontageRevision = 0
  const building = { hp: 3, windows, wall: { userData: { skyline: { map } } } }
  const stream = storefrontGardens(scene, [building], height)
  const eye = new T.Vector3(-74, 42, 69)
  function update(quality = 2, fast = false) {
    stream(eye, quality, fast)
    return scene.children.map((mesh) => mesh.count)
  }
  return { scene, map, building, eye, update }
}

test('two planter designs sit on the walk with slope-fitted contact shadows and disappear on damage', () => {
  const { scene, map, building, eye, update } = garden(
    [display(-74), display(-71)],
    (x, z) => 40 + 0.014 * (x + 74) - 0.018 * (z - 68),
  )
  assert.deepEqual(update(), [1, 1, 2])
  const matrix = new T.Matrix4()
  for (const mesh of scene.children) {
    assert.ok(mesh.isInstancedMesh && mesh.visible)
    assert.ok(mesh.geometry.index.count / 3 <= 2200)
    assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    mesh.getMatrixAt(0, matrix)
    assert.ok(matrix.determinant() > 0)
    if (mesh.name === 'Window box contacts') {
      assert.ok(matrix.elements[1] > 0 && matrix.elements[9] < 0)
      continue
    }
    mesh.geometry.computeBoundingBox()
    const { min, max } = mesh.geometry.boundingBox.clone().applyMatrix4(matrix)
    assert.ok(min.z >= 68 && max.z < 68.8)
    assert.ok(min.y < 40 && max.y > 40.65 && max.y < 41.5)
  }
  building.hp = 2
  map.userData.frontageRevision++
  assert.deepEqual(update(), [0, 0, 0])
  assert.ok(scene.children.every((mesh) => !mesh.visible))
  building.hp = 3
  map.userData.frontageRevision++
  assert.deepEqual(update(), [1, 1, 2])
  assert.deepEqual(update(0), [0, 0, 0])
  assert.deepEqual(update(1, true), [0, 0, 0])
  eye.y += 100
  assert.deepEqual(update(3), [0, 0, 0])
})

test('planters avoid entrances, house doors, Broad Street traffic and steep or elevated displays', () => {
  const pane = display(-74)
  const door = { ...display(-73), door: true }
  const windows = [
    pane,
    door,
    { ...display(-71), house: true },
    { ...display(-94), z: 117 },
    { ...display(-78), y: 44 },
  ]
  assert.deepEqual(garden(windows).update(3), [0, 0, 0])
  assert.deepEqual(garden([pane], (x) => 40 + (x + 74) * 0.4).update(), [0, 0, 0])
})
