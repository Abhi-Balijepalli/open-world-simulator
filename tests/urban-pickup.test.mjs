import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { createServer } from 'vite'
import { cameraSweep } from '../src/trafficCamera.ts'
import { districtRoads, campusWalks } from '../src/urbanNetwork.ts'

async function load(t, file) {
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => server.close())
  return server.ssrLoadModule('/src/' + file)
}

test('pickup detail levels retain an open bed, short cab and aligned lamp channels', async (t) => {
  const { automobile } = await load(t, 'urbanVehicles.ts')
  for (const parked of [false, true]) {
    const scene = new T.Scene()
    automobile(0xf0f1e8, true, parked, 'pickup').mount(scene, 1)
    assert.equal(scene.children.length, 2)
    for (const [lod, { geometry }] of scene.children.entries()) {
      const { position: p, uv, normal } = geometry.attributes
      assert.ok(geometry.index.count / 3 <= (lod ? 220 : 9800))
      const front = new Set(),
        rear = new Set()
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i)
        assert.ok(Number.isFinite(x + y + z) && y > 0)
        assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(normal, i).length() - 1) < 1e-4)
        const mode = uv.getY(i)
        if (parked) assert.ok(mode <= 0)
        if (mode === -2) assert.ok(z < 0.52)
        if (mode === 1 && z < -2.1) front.add(Math.sign(x))
        if (mode === 2 && z > 2.1) rear.add(Math.sign(x))
      }
      if (!parked) {
        assert.deepEqual(front, new Set([-1, 1]))
        assert.deepEqual(rear, front)
      }
      const shell = new T.Mesh(geometry)
      const height = (x, z) =>
        new T.Raycaster(new T.Vector3(x, 3, z), new T.Vector3(0, -1, 0)).intersectObject(shell)[0]
          .point.y
      assert.ok(height(0.48, 1.78) < 0.71, 'exposed bed floor')
      assert.ok(height(0.76, 1.78) > 1.14, 'rail rises above the bed')
      assert.ok(height(0, -0.07) > 1.84, 'work bar')
      if (!lod) {
        assert.ok(height(0.02, 1.69) > 1.29, 'gathered bag')
        assert.ok(height(-0.485, 1.801) > 1.32, 'cone')
      }
    }
  }
  const sweep = cameraSweep()
  for (const [z, y, clear] of [
    [1.63, 1.8, true],
    [1.63, 1.25, false],
    [0, 1.8, false],
  ]) {
    sweep.begin(new T.Vector3(-3, y, z), new T.Vector3(3, y, z))
    sweep.check(new T.Matrix4(), 'pickup')
    assert.equal(sweep.distance === Infinity, clear)
  }
})

test('the existing chassis pools carry four wheels and both Broad Street collection stops', async (t) => {
  const { cityTraffic } = await load(t, 'urbanTraffic.ts')
  const previous = globalThis.document
  t.after(() => {
    globalThis.document = previous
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
    camera = new T.Camera()
  const render = cityTraffic(scene, districtRoads(), campusWalks())
  const groups = scene.children.filter((m) =>
    ['Curbside parking', 'District traffic'].includes(m.name),
  )
  assert.equal(groups.length, 24)
  for (const group of groups) group.geometry.computeBoundingBox()
  const tint = new T.Color(),
    colours = new Set()
  for (const [x, z, dx, dz, parked] of [
    [25.7213, 70.0899, -0.9491, 0.3118, true],
    [-121.9135, 133.3424, 0.9456, -0.3253, true],
    [72.8514, -482.437, -0.8632, -0.5023, false],
  ]) {
    camera.position.set(x, 41, z)
    render(0, camera, 3)
    const body = groups.find(
      (m) =>
        m.name === (parked ? 'Curbside parking' : 'District traffic') &&
        m.geometry.boundingBox.max.y > 1.84 &&
        m.geometry.index.count > 2000,
    )
    assert.ok(body?.count > 0)
    const pose = new T.Matrix4()
    body.getMatrixAt(0, pose)
    const a = pose.elements
    assert.ok(Math.hypot(a[12] - x, a[14] - z) < 0.001)
    assert.ok(Math.hypot(-a[8] - dx, -a[10] - dz) < 0.001)
    const inv = pose.clone().invert(),
      offset = new T.Vector3()
    let wheels = 0
    for (const m of scene.children.filter((m) => m.name === 'Road wheels')) {
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, pose)
        offset.setFromMatrixPosition(pose).applyMatrix4(inv)
        if (
          Math.abs(Math.abs(offset.x) - 0.844) < 0.03 &&
          Math.abs(Math.abs(offset.z) - 1.375) < 0.05
        )
          wheels++
      }
    }
    assert.equal(wheels, 4)
    for (const m of groups)
      if (m.instanceColor)
        for (let i = 0; i < m.count; i++) {
          m.getColorAt(i, tint)
          colours.add(tint.getHex())
        }
  }
  assert.deepEqual(colours, new Set([0xdedfdc, 0x202529, 0x853329, 0x264360]))
})
