import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { sceneCulling } from '../src/sceneCulling.ts'

for (const system of [T.WebGLCoordinateSystem, T.WebGPUCoordinateSystem]) {
  test(
    'district draws follow the active camera, preserving shadow and damage ranges ' + system,
    () => {
      const scene = new T.Scene()
      const camera = new T.PerspectiveCamera(60, 1, 0.1, 1000)
      camera.coordinateSystem = system
      camera.updateProjectionMatrix()
      const lamp = new T.DirectionalLight()
      lamp.castShadow = true
      lamp.shadow.autoUpdate = false
      const g = new T.BufferGeometry()
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [-1, 0, -10, 0, 1, -10, 1, 0, -10, -1, 0, 10, 0, 1, 10, 1, 0, 10],
          3,
        ),
      )
      g.setIndex([0, 1, 2, 3, 4, 5])
      g.addGroup(0, 3, 0)
      g.addGroup(3, 3, 7)
      const mesh = new T.Mesh(g, [new T.MeshBasicMaterial()])
      scene.add(mesh, lamp)
      sceneCulling(scene, [mesh])
      const original = g.groups
      const renderer = { shadowMap: { enabled: true } }
      function check(expected) {
        camera.updateMatrixWorld()
        scene.onBeforeRender(renderer, scene, camera)
        assert.deepEqual(g.groups, expected)
        scene.onAfterRender(renderer, scene, camera)
        assert.equal(g.groups, original)
      }
      check([original[0]])
      camera.rotation.y = Math.PI
      check([original[1]])
      lamp.shadow.needsUpdate = true
      check(original)
      lamp.shadow.needsUpdate = false
      g.getAttribute('position').needsUpdate = true
      check(original)
    },
  )
}
test('thin rotated 3DEP tiles leave the draw list only when fully beyond the frustum', () => {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(50, 1, 0.1, 500)
  const mesh = new T.Mesh(new T.PlaneGeometry(300, 300).rotateX(-Math.PI / 2).rotateY(-Math.PI / 6))
  mesh.name = '3DEP city'
  mesh.userData.terrain = true
  scene.add(mesh)
  sceneCulling(scene, [])
  const renderer = { shadowMap: { enabled: false } }
  camera.position.y = 40
  for (const angle of [Math.PI / 2, -Math.PI / 2]) {
    camera.rotation.x = angle
    camera.updateMatrixWorld()
    scene.onBeforeRender(renderer, scene, camera)
    assert.equal(mesh.renderOrder, 8)
    assert.equal(mesh.visible, angle < 0)
    scene.onAfterRender(renderer, scene, camera)
    assert.equal(mesh.visible, true)
  }
  camera.coordinateSystem = T.WebGPUCoordinateSystem
  camera.updateProjectionMatrix()
  scene.onBeforeRender(renderer, scene, camera)
  assert.equal(mesh.renderOrder, 0)
  scene.onAfterRender(renderer, scene, camera)
})

test('flight and reflection culling retain nearby storefronts, walls and crowns and recover on braking', () => {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 2000)
  const g = new T.BufferGeometry()
  const coords = []
  for (const [material, z] of [
    [1, -800],
    [5, -350],
    [5, -800],
    [6, -800],
    [7, -40],
    [7, -170],
  ]) {
    g.addGroup(coords.length / 3, 3, material)
    coords.push(-1, 0, z, 0, 1, z, 1, 0, z)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  const index = Array.from({ length: coords.length / 3 }, (_, i) => i)
  g.setIndex(index)
  g.computeBoundingSphere()
  const mesh = new T.Mesh(g)
  scene.add(mesh)
  const update = sceneCulling(scene, [mesh])
  const starts = () => g.groups.map(({ start }) => start)
  const eye = camera.position
  update(eye, 4600, 1160, 230)
  assert.deepEqual(starts(), [0, 3, 6, 9, 12, 15])
  update(eye, 4600, 415, 135)
  assert.deepEqual(starts(), [0, 3, 9, 12])
  camera.userData.shorelineEye = eye
  const renderer = { shadowMap: { enabled: false } }
  scene.onBeforeRender(renderer, scene, camera)
  assert.deepEqual(starts(), [0, 9, 12])
  scene.onAfterRender(renderer, scene, camera)
  assert.deepEqual(starts(), [0, 3, 9, 12])
  update(eye, 4600, 1160, 230)
  assert.deepEqual(starts(), [0, 3, 6, 9, 12, 15])
  assert.deepEqual([...g.index.array], index)
  update(eye.set(11000, 0, 0), 4600, 1160, 230)
  assert.equal(mesh.visible, false)
  update(eye.set(0, 10, -800), 4600, 415, 135)
  assert.equal(mesh.visible, true)
  assert.deepEqual(starts(), [0, 6, 9])
})
