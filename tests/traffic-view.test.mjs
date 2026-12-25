import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import { trafficView } from '../src/trafficView.ts'
import { districtRoads, campusWalks } from '../src/urbanNetwork.ts'
import { headlights } from '../src/headlights.ts'

for (const system of [T.WebGLCoordinateSystem, T.WebGPUCoordinateSystem]) {
  test('traffic retains every edge instance and its dye, including shear, system ' + system, () => {
    const scene = new T.Scene()
    const camera = new T.PerspectiveCamera(90, 1, 0.12, 250000)
    camera.coordinateSystem = system
    camera.updateProjectionMatrix()
    const mesh = new T.InstancedMesh(new T.BoxGeometry(2, 2, 2), new T.MeshBasicMaterial(), 6)
    // Last sleeve extends across the right side plane despite the origin
    // being well outside. Other two visible instances overlap opposite sides.
    const poses = [
      new T.Matrix4().makeTranslation(0, 0, 5),
      new T.Matrix4().makeTranslation(0, 0, -7),
      new T.Matrix4().makeTranslation(-24, 0, -5),
      new T.Matrix4().makeTranslation(-7.8, 0, -6),
      new T.Matrix4().makeTranslation(26, 0, 0),
      new T.Matrix4().makeShear(0, 0, 5, 0, 0, 0).setPosition(10, 0, -5),
    ]
    poses.forEach((pose, i) => {
      mesh.setMatrixAt(i, pose)
      mesh.setColorAt(i, new T.Color(i, 0, 0))
    })
    scene.add(mesh)
    const matrices = mesh.instanceMatrix.array.slice(),
      colors = mesh.instanceColor.array.slice()
    const checkFull = () => {
      assert.equal(mesh.count, 6)
      assert.ok(mesh.visible)
      assert.deepEqual(mesh.instanceMatrix.array, matrices)
      assert.deepEqual(mesh.instanceColor.array, colors)
    }
    let completed = 0
    scene.onBeforeRender = checkFull
    scene.onAfterRender = () => {
      completed++
      checkFull()
    }
    const recover = trafficView(scene, [mesh])
    const before = () => scene.onBeforeRender({}, scene, camera)
    const after = () => scene.onAfterRender({}, scene, camera)
    before() // Native compile has no after hook.
    checkFull()
    before()
    after()
    before()
    assert.equal(mesh.count, 3)
    assert.deepEqual(mesh.instanceMatrix.updateRanges, [{ start: 0, count: 48 }])
    assert.deepEqual(mesh.instanceColor.updateRanges, [{ start: 0, count: 9 }])
    for (const [i, id] of [1, 3, 5].entries()) {
      assert.equal(mesh.instanceColor.getX(i), id)
      const m = new T.Matrix4()
      mesh.getMatrixAt(i, m)
      assert.deepEqual(m.elements, poses[id].elements.map(Math.fround))
    }
    after()
    camera.rotation.y = Math.PI
    camera.updateMatrixWorld()
    before()
    assert.equal(mesh.count, 1)
    assert.equal(mesh.instanceColor.getX(0), 0)
    after()
    camera.position.y = 80
    camera.updateMatrixWorld()
    before()
    assert.equal(mesh.visible, false)
    assert.equal(mesh.count, 0)
    recover()
    checkFull()
    mesh.castShadow = true
    before()
    checkFull()
    after()
    mesh.castShadow = false
    camera.layers.set(2)
    before()
    checkFull()
    after()
    assert.equal(completed, 5)
  })
}

test('Broad Street culling preserves the full offscreen headlight and chase data', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { cityTraffic, trafficCameraDistance } = await vite.ssrLoadModule('/src/urbanTraffic.ts')
  const original = globalThis.document
  t.after(() => {
    globalThis.document = original
  })
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {},
      }),
    }),
  }
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(57, 1.6, 0.12, 250000)
  camera.position.set(-87.974, 41.3, 124.947)
  camera.updateMatrixWorld()
  const traffic = cityTraffic(scene, districtRoads(), campusWalks())
  const vehicles = scene.children.slice(),
    beams = headlights(scene)
  const poses = () => {
    beams.update(camera.position, 900)
    return beams.poses.map((p) => p.toArray())
  }
  const triangles = () =>
    vehicles.reduce((n, m) => n + (m.visible ? (m.geometry.index.count / 3) * m.count : 0), 0)
  const pivot = new T.Vector3(-87.19, 41.2, 123.52)
  const cameraTip = new T.Vector3(0, 0.13, 3.07)
    .applyEuler(new T.Euler(0.018, 2.63844, 0, 'YXZ'))
    .add(pivot)
  const sweep = () => trafficCameraDistance(pivot, cameraTip)
  scene.onBeforeRender({}, scene, camera)
  scene.onAfterRender({}, scene, camera)
  for (let quality = 0; quality < 4; quality++) {
    traffic(quality / 30, camera, quality)
    for (const m of vehicles) assert.ok(m.count <= m.instanceMatrix.count, m.name)
    const full = triangles(),
      lights = poses(),
      collision = sweep()
    assert.ok(Number.isFinite(collision))
    assert.ok(
      lights.some(([, z]) => z > camera.position.z),
      'at least one car behind the pilot',
    )
    scene.onBeforeRender({}, scene, camera)
    assert.ok(triangles() > 0 && triangles() < full)
    for (const m of vehicles) {
      if (!m.visible) continue
      assert.deepEqual(m.instanceMatrix.updateRanges, [{ start: 0, count: m.count * 16 }])
      if (m.instanceColor)
        assert.deepEqual(m.instanceColor.updateRanges, [{ start: 0, count: m.count * 3 }])
    }
    scene.onAfterRender({}, scene, camera)
    assert.equal(triangles(), full)
    assert.deepEqual(poses(), lights)
    assert.equal(sweep(), collision)
  }
})
