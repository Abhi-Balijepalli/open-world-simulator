import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { createServer } from 'vite'
import { ballardBridge } from '../src/ballardBridge.ts'
import { northRoute } from '../src/northTraffic.ts'
import { sharedStreetProfiles, streetKind } from '../src/streetProfiles.ts'
import { spawn } from '../src/world.ts'

function setup(t) {
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture())
  const { root, from, to, height } = ballardBridge(new T.Scene())
  const route = northRoute(root.matrix, from, to, height)
  return { route, from, to, frame: root.matrix, height }
}

test('four lanes stay on asphalt and cross both Ballard Bridge abutments without heading jumps', (t) => {
  const { route, frame, from, to } = setup(t)
  const inverse = frame.clone().invert()
  const pavement = sharedStreetProfiles()
  const local = new T.Vector3()
  assert.ok(route.length > 7500 && route.length < 7600)
  assert.equal(route.near(new T.Vector3().copy(spawn()), 640), false)
  for (const offset of [-4.8, -1.6, 1.6, 4.8]) {
    const p = {}
    let prev,
      span = 0
    for (let s = 0; s < route.length; s += 0.5) {
      route.lane(s, offset, p)
      p.y = route.surface(p.x, p.z)
      local.copy(p).applyMatrix4(inverse)
      if (local.z < from || local.z > to) assert.equal(streetKind(pavement, p.x, p.z), 'asphalt')
      else {
        assert.ok(Math.abs(local.x - offset) < 0.03)
        span += 0.5
      }
      if (prev) {
        const step = Math.hypot(prev.x - p.x, prev.z - p.z)
        assert.ok(step > 0.39 && step < 0.61)
        assert.ok(Math.abs(prev.y - p.y) < 0.06)
        assert.ok(prev.dx * p.dx + prev.dz * p.dz > 0.9998)
      }
      prev = { ...p }
    }
    assert.ok(Math.abs(span - (to - from)) < 1)
  }
})

test('the moving fleet follows grade with four grounded tires per car and sleeps over Seattle Center', async (t) => {
  const { route, frame, from, to, height } = setup(t)
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { ballardTraffic, tickBallardTraffic } = await vite.ssrLoadModule('/src/ballardTraffic.ts')
  const { bridgeMotors } = await vite.ssrLoadModule('/src/flightAudio.ts')
  const scene = new T.Scene()
  ballardTraffic(scene, frame, from, to, height)
  const vehicles = scene.children.filter((m) => m.name.endsWith('District traffic'))
  const wheels = scene.children.filter((m) => m.name.endsWith('Road wheels'))
  const shadows = scene.getObjectByName('Ballard Bridge Contact shadows')
  const count = (ms) => ms.reduce((n, m) => n + m.count, 0)
  const point = {},
    eye = new T.Vector3(),
    pose = new T.Matrix4(),
    hub = new T.Vector3()
  for (const s of [1600, 3100, 4350, 5010, 5700, 6500]) {
    route.lane(s, 0, point)
    eye.set(point.x, 32, point.z)
    tickBallardTraffic(87, eye)
    assert.ok(count(vehicles) > 45 && count(vehicles) < 65)
    assert.equal(count(wheels), count(vehicles) * 4)
    for (const m of wheels)
      for (let i = 0; i < m.count; i++) {
        m.getMatrixAt(i, pose)
        hub.set(-0.034, 0, 0).applyMatrix4(pose)
        assert.ok(Math.abs(hub.y - 0.339 - route.surface(hub.x, hub.z)) < 0.008)
      }
    // Match the moving cars through changes in detail and visibility order.
    const centers = () =>
      Array.from({ length: shadows.count }, (_, i) => {
        shadows.getMatrixAt(i, pose)
        return new T.Vector3().setFromMatrixPosition(pose)
      })
    const start = centers().filter((p) => p.distanceTo(eye) < 120)
    assert.ok(start.length > 3)
    assert.ok(bridgeMotors.cars.length > 0)
    for (const car of bridgeMotors.cars) {
      const source = eye.clone().add(new T.Vector3(car.x, car.y - 0.55 + 0.028, car.z))
      assert.ok(start.some((center) => center.distanceTo(source) < 0.001))
      assert.ok(car.id < 0 && (car.speed === 10.7 || car.speed === 13.3))
    }
    tickBallardTraffic(87.125, eye)
    const end = centers()
    for (const p of start) {
      const travel = Math.min(...end.map((q) => q.distanceTo(p)))
      assert.ok(travel > 1 && travel < 2)
    }
  }
  tickBallardTraffic(89, eye.copy(spawn()))
  assert.equal(bridgeMotors.cars.length, 0)
  assert.ok(scene.children.every((m) => !m.visible))
})
