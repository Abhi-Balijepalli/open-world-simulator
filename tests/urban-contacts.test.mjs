import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import { campusWalks, districtRoads } from '../src/urbanNetwork.ts'
import { stride, shoeContact, heelStrike, walkingLane, walkPose } from '../src/urbanStride.ts'

test('a planted shoe stays fixed through a sloped path turn, with one heel strike per stride', () => {
  const road = campusWalks()[0]
  const person = { lane: walkingLane(road, 0.51), height: 1.05 }
  const grade = (x, z) => 11 + 0.126 * x - 0.073 * z
  // Place mid-stance on either side of a U-turn.
  const center = road.length - 12
  const step = (phase) =>
    shoeContact(person, center + (phase - 0.278) * stride * person.height, phase, -0.092, grade)
  const strike = step(0)
  assert.equal(strike.heel, grade(strike.heelX, strike.heelZ))
  for (let i = 1; i < 56; i++) {
    const planted = step(i / 100)
    for (const axis of ['x', 'y', 'z', 'pitch', 'roll'])
      assert.ok(Math.abs(planted[axis] - strike[axis]) < 1e-8, axis)
  }
  assert.equal(heelStrike(0, 0), false)
  assert.equal(heelStrike(3, 2), false)
  for (const fps of [20, 30, 60, 90]) {
    let n = 0
    for (let i = 1; i <= fps * 4; i++) if (heelStrike(i / fps, (i - 1) / fps)) n++
    assert.equal(n, 4)
  }
})

test('pedestrians follow the miter at the sharp Cedar Street bend without jumping', () => {
  const road = districtRoads().find(
    (r) => r.name === 'CEDAR ST' && r.pieces.some((p) => Math.abs(p.end - 47.318) < 0.01),
  )
  const lane = walkingLane(road, road.width / 2 + 2)
  const person = { lane, height: 1 }
  let prev = walkPose(person, 0)
  for (let s = 0.05; s < lane.span; s += 0.05) {
    const pos = walkPose(person, s)
    assert.ok(Math.hypot(pos.x - prev.x, pos.z - prev.z) <= 0.050001)
    prev = pos
  }
})

test('tires and walkers emit bounded contacts on the actual Seattle paving only once per frame', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture())
  const { pavement, pavementHeight, pavementKind } = await vite.ssrLoadModule('/src/urbanSurface.ts')
  const { cityTraffic, trafficCameraDistance, trafficContacts } =
    await vite.ssrLoadModule('/src/urbanTraffic.ts')
  const { districtMotors } = await vite.ssrLoadModule('/src/flightAudio.ts')
  const { vehiclePose, mountWheels, TireTravel } = await vite.ssrLoadModule('/src/urbanVehicles.ts')
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const roads = districtRoads(),
    paths = campusWalks()
  pavement(scene, roads, paths)
  // The acute 4th W corner previously left a raised sidewalk across both
  // tracks of Denny's eastbound lane, creating an 11 cm jump at the tread.
  const denny = roads.find((r) => r.name === 'DENNY WAY' && r.begin.name === '4TH W AVE')
  for (let d = 1; d < 22; d += 0.25) {
    for (const side of [1.08, 2.7]) {
      const { x, z } = denny.frame(d, side)
      assert.equal(pavementKind(x, z), 'asphalt', 'tire track at ' + [x, z])
    }
  }
  const broad = roads.find((r) => r.name === 'BROAD ST' && r.begin.name === 'DENNY WAY')
  const pose = vehiclePose(new T.Matrix4(), broad.frame(70, -1.9), -1)
  const normal = new T.Vector3().setFromMatrixColumn(pose, 1)
  let wheels = 0
  mountWheels(
    {
      move(matrix) {
        const point = new T.Vector3(-0.034, 0, 0)
          .applyMatrix4(matrix)
          .addScaledVector(normal, -0.339)
        assert.ok(Math.abs(point.y - pavementHeight(point.x, point.z)) < 1e-6)
        wheels++
      },
    },
    pose,
    1.4,
    false,
    0.39,
  )
  assert.equal(wheels, 4)
  const tire = new TireTravel(99.25)
  const spin = tire.spin
  tire.advance(0.25, 100, 0.1)
  assert.ok(Math.abs(Math.sin(tire.spin) - Math.sin(spin - 1 / 0.339)) < 1e-9)
  assert.equal(tire.strength(0, false), 0)
  assert.ok(tire.strength(0.4, true) > 0)
  tire.advance(0.25, 100, 0.1)
  assert.equal(tire.strength(0.4, true), 0)
  // Only the contact shadow gradient requests a canvas. All traffic,
  // suspension, shoe animation and pavement queries use production code.
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({
        createRadialGradient: () => ({ addColorStop() {} }),
        fillRect() {},
      }),
    }),
  }
  t.after(() => {
    delete globalThis.document
  })
  const hits = { foot: 0, tire: 0 }
  const update = cityTraffic(scene, roads, paths, (kind, x, y, z, vx, vz, strength) => {
    assert.ok(Math.abs(y - pavementHeight(x, z)) < 1e-8)
    assert.ok(camera.position.distanceTo(new T.Vector3(x, y, z)) <= 70)
    assert.ok(strength > 0 && strength <= 1)
    const speed = Math.hypot(vx, vz)
    assert.ok(speed > 0 && speed < 13)
    hits[kind]++
  })
  camera.position.set(-63, 42, 115)
  update(0, camera, 2)
  assert.deepEqual(hits, { foot: 0, tire: 0 })
  let worstFoot = 0,
    worstTire = 0
  for (let f = 1; f <= 90; f++) {
    const time = f / 30
    const prev = hits.foot + hits.tire
    trafficCameraDistance(camera.position, new T.Vector3(-60, 42, 117), time)
    assert.equal(hits.foot + hits.tire, prev)
    update(time, camera, 2)
    const report = trafficContacts()
    worstFoot = Math.max(worstFoot, report.maxFootGap)
    worstTire = Math.max(worstTire, report.maxTireGap)
    const count = hits.foot + hits.tire
    update(time, camera, 2)
    assert.equal(hits.foot + hits.tire, count)
  }
  assert.ok(hits.foot > 0 && hits.tire > 0)
  assert.ok(districtMotors.cars.some((car) => car.speed > 0))
  assert.ok(districtMotors.cars.every((car) => car.id > 0 && car.range2 < 65 ** 2))
  const gaps = trafficContacts()
  assert.ok(gaps.feet > 0 && gaps.tires > 0)
  assert.ok(worstFoot < 0.01 && worstTire < 0.02)
  const before = { ...hits }
  camera.position.y += 100
  for (let f = 91; f <= 120; f++) update(f / 30, camera, 2)
  assert.deepEqual(hits, before)
  assert.equal(districtMotors.cars.length, 0)
  assert.deepEqual(trafficContacts(), { feet: 0, tires: 0, maxFootGap: 0, maxTireGap: 0 })
})
