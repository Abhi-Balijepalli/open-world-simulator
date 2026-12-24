import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import { cameraSweep } from '../src/trafficCamera.ts'
import { districtRoads } from '../src/urbanNetwork.ts'

const v = (x, y, z) => new T.Vector3(x, y, z)
test('chase boom clears sloping glass, low hoods and parked cars on inclined streets', () => {
  const path = cameraSweep()
  const pose = new T.Matrix4()
    .makeRotationFromEuler(new T.Euler(0.18, -1.77, 0.16, 'YXZ'))
    .setPosition(-120, 35, 180)
  const cast = (a, b, kind = 'utility') => {
    path.begin(a.applyMatrix4(pose), b.applyMatrix4(pose))
    assert.ok(path.near(-120, 180))
    path.check(pose, kind)
    return path.distance
  }
  // The same sight line clears the coupe roof but clips an SUV.
  assert.equal(cast(v(-4, 1.8, 0), v(3, 1.8, 0), 'coupe'), Infinity)
  assert.ok(cast(v(-4, 1.8, 0), v(3, 1.8, 0)) < 4)
  assert.equal(cast(v(-4, 1.45, -1.85), v(3, 1.45, -1.85)), Infinity)
  const glass = cast(v(0, 1.48, -4), v(0, 1.48, 0))
  assert.ok(glass > 2.5 && glass < 3)
  assert.equal(cast(v(-1.1, 0.6, 0), v(0, 0.6, 0)), 0)
  assert.equal(cast(v(-1.1, 0.6, 0), v(-4, 0.6, 0)), Infinity)
  assert.equal(cast(v(0, 1, 0), v(0, 3, 0)), Infinity)
  assert.equal(cast(v(0, 1, -4), v(0, 1, -4)), Infinity)
  assert.equal(cast(v(-4, 1, 0), v(-2, 1, 0)), Infinity)
  path.begin(v(-6, 1, 0), v(4, 1, 0))
  path.check(new T.Matrix4(), 'utility')
  path.check(new T.Matrix4().makeTranslation(-3, 0, 0), 'sedan')
  assert.ok(path.distance > 1.6 && path.distance < 1.9)
})

test('parked and moving cars clip against the same transforms as their drawn instances', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { cityTraffic, trafficCameraDistance } = await vite.ssrLoadModule('/src/urbanTraffic.ts')
  // The traffic shadow texture is the only canvas dependency.
  const before = globalThis.document
  t.after(() => {
    globalThis.document = before
  })
  globalThis.document = {
    createElement() {
      return {
        getContext() {
          return {
            createRadialGradient() {
              return { addColorStop() {} }
            },
            fillRect() {},
          }
        },
      }
    },
  }
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const traffic = cityTraffic(scene, districtRoads(), [])
  camera.position.set(-87.974, 41.3, 124.947)
  traffic(0, camera, 3)
  // Broad Street, 0.8 s into the sidewalk walk. The front inspection
  // angle crossed the parked car's windshield. The next shoulder is clear.
  const pivot = v(-87.19, 41.2, 123.52)
  const clearance = (turn) => {
    const offset = v(0, 0.13, 3.07).applyEuler(new T.Euler(0.018, 2.63844 + turn, 0, 'YXZ'))
    return trafficCameraDistance(pivot, offset.add(pivot))
  }
  assert.ok(clearance(0) > 0.8 && clearance(0) < 1.2)
  assert.equal(clearance(-Math.PI / 6), Infinity)
  const parked = 'Curbside parking',
    moving = 'District traffic'
  const fleet = scene.children.filter((m) => m.name === parked || m.name === moving)
  const pose = new T.Matrix4()
  const samples = new Set()
  let active
  for (const m of fleet) {
    // Only inspect close meshes, skipping the distant LOD.
    if (m.geometry.index.count < 2000 || !m.count) continue
    m.geometry.computeBoundingBox()
    const roof = m.geometry.boundingBox.max.y
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, pose)
      const from = v(0, 3, 0).applyMatrix4(pose),
        to = v(0, 0.4, 0).applyMatrix4(pose)
      const gap = 3 - roof - trafficCameraDistance(from, to)
      assert.ok(gap > 0.23 && gap < 0.26, 'roof gap ' + gap)
      samples.add(m.name)
      if (m.name === moving) active = { m, i, from, to, was: pose.clone() }
    }
  }
  assert.deepEqual(samples, new Set([moving, parked]))
  // Probe before drawing. Drawing twice at the same time must neither advance
  // traffic twice nor rescale a cached pose when generating its shadow.
  const { m, i, from, to, was } = active
  const next = trafficCameraDistance(from, to, 0.1)
  traffic(0.1, camera, 3)
  m.getMatrixAt(i, pose)
  assert.ok(!pose.equals(was))
  assert.equal(next, trafficCameraDistance(from, to))
  assert.equal(
    trafficCameraDistance(from.clone().addScalar(5000), to.clone().addScalar(5000)),
    Infinity,
  )
  traffic(0.1, camera, 3)
  const again = new T.Matrix4()
  m.getMatrixAt(i, again)
  assert.deepEqual(again, pose)
})
