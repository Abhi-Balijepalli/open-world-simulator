import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { steelHands } from '../src/steelHands.ts'

// Two synthetic triangles per wrist and a separate torso triangle.
// This fixture never loads a model, image or animation from a local pack.
function mockRig() {
  const bones = ['Forearm_L', 'Hand_L', 'Palm_L', 'Forearm_R', 'Hand_R', 'Palm_R', 'Hips'].map(
    (name, i) => {
      const b = new T.Bone()
      b.name = name
      if (i % 3 === 1) b.position.y = 0.27
      if (i % 3 === 2) b.rotation.z = Math.PI * 0.5
      b.updateMatrixWorld()
      return b
    },
  )
  const g = new T.BufferGeometry()
  const vertices = [],
    joints = [],
    weights = [],
    uv = [],
    index = []
  for (const k of [0, 3, 6]) {
    for (let i = 0; i < 4; i++) {
      vertices.push(i % 2, 0.1 * i, 0)
      uv.push(i % 2, i >> 1)
      joints.push(k === 6 ? 6 : k + Number(i > 1), k === 6 ? 6 : k + 1, 0, 0)
      weights.push(i === 1 ? 0.67 : 1, i === 1 ? 0.33 : 0, 0, 0)
    }
    const start = (k / 3) * 4
    index.push(start, start + 1, start + 2, start + 1, start + 3, start + 2)
  }
  g.setIndex(index)
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4))
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  g.computeVertexNormals()
  const model = new T.SkinnedMesh(g, new T.MeshStandardMaterial({ map: new T.Texture() }))
  model.bind(new T.Skeleton(bones))
  return model
}

test('local helmet view extracts independent skinned wrists, preserving model textures and transforms', (t) => {
  const camera = new T.PerspectiveCamera(57, 1.6, 0.12, 500)
  const model = mockRig()
  const labels = []
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        fillRect() {},
        fillText(text) {
          labels.push(text)
        },
      }),
    }),
  }
  t.after(() => {
    delete globalThis.document
  })
  const { group, update } = steelHands(camera, model)
  assert.equal(group.parent, camera)
  assert.equal(group.visible, false)
  const arms = group.children.filter((o) => o.isSkinnedMesh)
  assert.equal(arms.length, 2)
  for (const arm of arms) {
    assert.equal(arm.geometry.index.count, 6)
    assert.equal(arm.geometry.attributes.uv.count, 4)
    assert.equal(arm.material.map, model.material.map)
    assert.notEqual(arm.material, model.material)
    const weights = arm.geometry.attributes.skinWeight
    for (let i = 0; i < weights.count; i++)
      assert.ok(Math.abs(weights.getX(i) + weights.getY(i) - 1) < 1e-5)
  }
  const rest = arms[1].skeleton.bones[1].quaternion.clone()
  update(1, 2, 81.4, 1, 80)
  assert.deepEqual(labels.slice(-3), ['SCAN', '03', '81%'])
  assert.ok(rest.angleTo(arms[1].skeleton.bones[1].quaternion) > 0.1)
  assert.equal(model.geometry.index.count, 18)
  assert.ok(model.skeleton.bones[4].quaternion.equals(new T.Quaternion()))
  const previous = labels.length
  update(1.02, 2, 81.7, 0, 120)
  assert.equal(labels.length, previous)
})

test('incompatible models leave the camera unchanged', () => {
  const camera = new T.PerspectiveCamera()
  assert.throws(() => steelHands(camera, new T.Group()), /forearms/)
  assert.equal(camera.children.length, 0)
})
