import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { createServer } from 'vite'
import { reactions } from '../src/pedestrianReaction.ts'
import { campusWalks, districtRoads } from '../src/urbanNetwork.ts'

test('a finisher near a wall or curb deflects along the sidewalk and rejoins the route', () => {
  const wall = {
    x: 1.5,
    z: 0,
    w: 1,
    d: 12,
    ring: [
      { x: 1, z: -6 },
      { x: 2, z: -6 },
      { x: 2, z: 6 },
      { x: 1, z: 6 },
    ],
  }
  for (const lots of [[], [wall]]) {
    const ground = (x, z) => 0.08 * z + (!lots.length && x > 1 ? 0.18 : 0)
    const crowd = reactions(lots, ground)
    const person = { delay: 8, speed: 1.3, height: 1, offset: 0 }
    crowd.show(person, 0, 0, 0)
    const target = crowd.targets[0]
    assert.equal(crowd.strike(target, 0, 0, 1.65), false)
    assert.ok(crowd.strike(target, 1, 0, 1.65))
    for (let i = 1; i < 204; i++) {
      const time = i / 60
      crowd.update(time)
      const frame = { x: 0, z: 0, yaw: 0, dx: 0, dz: -1 }
      const reaction = crowd.pose(person, frame, 0.86, false)
      assert.ok(frame.x < 0.7)
      if (i === 60) {
        assert.equal(reaction.fallen, 1)
        assert.ok(Math.abs(frame.z) > 0.9)
        assert.ok(frame.x - frame.dx * 0.87 < 0.8)
      }
      if (i < 202) assert.ok(Math.abs(person.delay + time * person.speed - 8) < 1e-8)
    }
    assert.equal(crowd.live.size, 0)
    crowd.reset()
    assert.equal(person.delay, 8)
  }
})

test('street instances stagger, fall with grounded shoes and shadows, then walk again', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture())
  const { pavement, pavementHeight } = await vite.ssrLoadModule('/src/urbanSurface.ts')
  const { cityTraffic, pedestrianTargets, strikePedestrian, resetPedestrians } =
    await vite.ssrLoadModule('/src/urbanTraffic.ts')
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const roads = districtRoads(),
    paths = campusWalks()
  pavement(scene, roads, paths)
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
    }),
  }
  t.after(() => {
    delete globalThis.document
  })
  const update = cityTraffic(scene, roads, paths, undefined, [])
  camera.position.set(-63, 42, 115)
  update(0, camera, 2)
  const nearest = () =>
    pedestrianTargets()
      .slice()
      .sort((a, b) => camera.position.distanceTo(a) - camera.position.distanceTo(b))[0]
  const target = nearest()
  const start = { ...target }
  assert.ok(target.height > 1.5 && target.height < 2)
  assert.equal(target.y, pavementHeight(target.x, target.z))
  const visible = () => pedestrianTargets().some((p) => p.id === target.id)
  for (const [time, power] of [
    [0, 1],
    [0.46, 1.18],
    [0.92, 1.65],
  ]) {
    update(time, camera, 2)
    assert.ok(visible())
    assert.ok(strikePedestrian(target, 1, 0, power))
    assert.equal(strikePedestrian(target, 1, 0, power), false)
    update(time + 0.14, camera, 2)
    assert.equal(visible(), false)
  }
  assert.ok(target.x - start.x > 0.6)
  update(1.67, camera, 2)
  assert.equal(visible(), false)
  const matrix = new T.Matrix4(),
    vertex = new T.Vector3()
  const contacts = []
  for (const mesh of scene.children) {
    if (
      ![
        'Sidewalk visitors',
        'Coat sleeves',
        'Walking shoes',
        'Lower legs',
        'Trouser legs',
        'Street contact shadows',
      ].includes(mesh.name)
    )
      continue
    const torso = mesh.name === 'Sidewalk visitors'
    const a = mesh.geometry.attributes.position
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      vertex.set(0, torso ? 0.885 : 0, 0).applyMatrix4(matrix)
      if (Math.hypot(vertex.x - target.x - 1.03, vertex.z - target.z) > 0.92) continue
      let gap = Infinity
      for (let j = 0; j < a.count; j++) {
        vertex.fromBufferAttribute(a, j).applyMatrix4(matrix)
        gap = Math.min(gap, vertex.y - pavementHeight(vertex.x, vertex.z))
      }
      assert.ok(gap > -0.025, mesh.name + ' pavement gap ' + gap)
      if (torso) {
        vertex.set(0, 1.62, 0).applyMatrix4(matrix)
        assert.ok(vertex.y - pavementHeight(vertex.x, vertex.z) < 0.32)
      }
      if (gap < 0.05) contacts.push(mesh.name)
    }
  }
  assert.ok(contacts.includes('Sidewalk visitors'))
  assert.equal(contacts.filter((n) => n === 'Walking shoes').length, 2)
  assert.equal(contacts.filter((n) => n === 'Street contact shadows').length, 3)
  // Culling and returning must not replay a hit or change the logical target.
  camera.position.y += 800
  update(1.9, camera, 2)
  assert.equal(strikePedestrian(target, 1, 0, 1), false)
  camera.position.y -= 800
  update(4.32, camera, 2)
  assert.ok(visible())
  assert.ok(Math.hypot(target.x - start.x, target.z - start.z) < 0.25)
  update(5, camera, 2)
  assert.ok(Math.hypot(target.x - start.x, target.z - start.z) > 0.5)
  // Downtown and Ballard share the same targets, including streamed lanes.
  for (const [x, z] of [
    [53, 1471],
    [371, -5971],
    [887, -3594],
  ]) {
    camera.position.set(x, pavementHeight(x, z) + 1.7, z)
    update(5, camera, 2)
    const p = nearest()
    assert.ok(p)
    assert.equal(p.y, pavementHeight(p.x, p.z))
    assert.ok(strikePedestrian(p, 0, 1, 1))
    resetPedestrians()
    assert.equal(pedestrianTargets().length, 0)
    update(5, camera, 2)
    assert.ok(pedestrianTargets().includes(p))
  }
})
