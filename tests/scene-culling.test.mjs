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
    assert.equal(mesh.visible, angle < 0)
    scene.onAfterRender(renderer, scene, camera)
    assert.equal(mesh.visible, true)
  }
})
