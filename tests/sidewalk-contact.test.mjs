import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import { roadbeds } from '../src/distantStreets.ts'
import { pavedLane } from '../src/urbanStride.ts'
import { pavementIndex } from '../src/sidewalkContact.ts'
import { districtRoads, campusWalks } from '../src/urbanNetwork.ts'
import { terrainHeight } from '../src/world.ts'

test('contact handles negative grid edges, opposite windings, overlaps and vertical curbs', () => {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        -6, 1, -6, 6, 2, -6, 6, 3, 6, -6, 2, 6, -3, 4, -3, -3, 4, 3, 3, 4, -3, -6, 25, -6, -6, 25,
        6, -6, -2, -6,
      ],
      3,
    ),
  )
  g.setIndex([0, 1, 2, 3, 2, 0, 4, 5, 6, 7, 8, 9])
  const ground = pavementIndex(g)
  assert.equal(ground(-6, -6, 0), 1)
  assert.equal(ground(-6, 0, 0), 1.5)
  assert.equal(ground(6, 6, 0), 3)
  assert.equal(ground(-2, -2, 0), 4)
  assert.equal(ground(3, 3, 0), 2.5)
  assert.equal(ground(3, 3, 7), 7)
  assert.equal(ground(6.01, 6, 0), 0)
  assert.equal(ground(-600, 6, 9), 9)
})

test('the indexed supporting surface matches downward rays against real campus paving', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  // Only skip image loading. Use production geometry, including the real
  // clipped corners, triangulation and terrain in both batches.
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture())
  const { pavement, pavementHeight, pavementKind } =
    await vite.ssrLoadModule('/src/urbanSurface.ts')
  const scene = new T.Scene()
  const roads = districtRoads(),
    paths = campusWalks()
  const broad = roads.find((r) => r.name === 'BROAD ST' && r.begin.name === 'DENNY WAY')
  const sample = broad.frame(70, -9.1)
  assert.equal(pavementHeight(sample.x, sample.z), terrainHeight(sample.x, sample.z))
  assert.equal(pavementKind(sample.x, sample.z), 'ground')
  pavement(scene, roads, paths)
  assert.equal(pavementKind(sample.x, sample.z), 'concrete')
  const [street, sidewalk] = scene.children.map((mesh) => mesh.material.userData)
  assert.equal(street.walk, false)
  assert.equal(sidewalk.walk, true)
  assert.ok(street.pavingField.isDataTexture)
  assert.equal(street.pavingField, sidewalk.pavingField)
  await t.test(
    'nearby fixture contact stays attached across camera and altitude changes',
    async () => {
      const { fixtureSpan } = await vite.ssrLoadModule('/src/pavementShader.ts')
      const { map, origin } = sidewalk.pavingOcclusion
      const cam = new T.PerspectiveCamera()
      const lamp = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 1)
      lamp.name = 'Streetlights'
      lamp.setMatrixAt(0, new T.Matrix4().makeTranslation(sample.x, 0, sample.z))
      scene.add(lamp)
      const redraw = (x, h = 2) => {
        cam.position.set(x, terrainHeight(x, sample.z) + h, sample.z)
        scene.children[1].onBeforeRender(null, scene, cam)
      }
      const shade = (x) => {
        const { data, width, height } = map.image
        const u = Math.floor(width * (0.5 + (x - origin.x) / fixtureSpan))
        const v = Math.floor(height * (0.5 + (sample.z - origin.y) / fixtureSpan))
        return data[v * width + u]
      }
      redraw(sample.x)
      const first = map.version
      assert.ok(shade(sample.x) > 210)
      const side = shade(sample.x + 0.38)
      assert.ok(side > 20 && side < 180)
      assert.equal(shade(sample.x + 2), 0)
      redraw(sample.x)
      redraw(sample.x + 12, 120)
      assert.equal(map.version, first, 'avoid uploads at rest and at altitude')
      redraw(sample.x + 12)
      assert.equal(map.version, first + 1)
      assert.equal(shade(sample.x + 0.38), side, 'world-locked texels')
      scene.remove(lamp)
    },
  )
  scene.updateMatrixWorld(true)
  const ray = new T.Raycaster()
  function check({ x, z }, lift) {
    ray.set(new T.Vector3(x, 250, z), new T.Vector3(0, -1, 0))
    const hit = ray.intersectObjects(scene.children)[0]
    const base = terrainHeight(x, z)
    assert.ok(hit, 'expected a pavement surface near ' + [x, z])
    const indexed = pavementHeight(x, z)
    assert.equal(pavementKind(x, z), hit.object.material.userData.walk ? 'concrete' : 'asphalt')
    assert.ok(
      Math.abs(indexed - Math.max(base, hit.point.y)) < 1e-6,
      'index disagrees with ray at ' + [x, z],
    )
    if (lift !== undefined)
      assert.ok(Math.abs(indexed - base - lift) < 0.0001, 'lift ' + [x, z, indexed - base, lift])
    return indexed - base
  }
  await t.test('curb returns and divided streets clear the actual traffic lanes', () => {
    const section = (a, dx, dz, length, width) => {
      const offset = Math.min(2.7, width / 2 - 1)
      const n = Math.ceil(length / 0.83)
      for (let i = 0; i < n; i++) {
        const along = (length * (i + 0.5)) / n
        for (const v of [0, -offset, offset]) {
          const x = a.x + dx * along - dz * v,
            z = a.z + dz * along + dx * v
          assert.equal(pavementKind(x, z), 'asphalt')
        }
      }
    }
    for (const r of roads)
      for (const s of r.pieces) section(s.a, s.dx, s.dz, s.end - s.start, r.width)
    // Outside campus the concrete mesh can still overhang adjoining
    // streets painted on the terrain. Check both sides of that seam.
    for (const { width, points } of roadbeds) {
      if (!points.some((p) => Math.abs(p.x) < 1250 && Math.abs(p.z) < 1250)) continue
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1],
          b = points[i],
          dx = b.x - a.x,
          dz = b.z - a.z
        const span = Math.hypot(dx, dz)
        if (span) section(a, dx / span, dz / span, span, width)
      }
    }
    // Opposite directions on Seventh are too close to support two inner
    // sidewalks. Probe the rendered triangles and the resited walkers.
    const divided = roads.filter((r) => /^7TH (NB|SB) AVE N$/.test(r.name))
    assert.equal(divided.length, 4)
    for (const r of divided) {
      check(r.frame(r.length * 0.5, 0), 0.028 + r.width * 0.0004)
      const middle = r.frame(r.length * 0.47, r.name.includes('NB') ? -2.3 : 2.3)
      ray.set(new T.Vector3(middle.x, 250, middle.z), new T.Vector3(0, -1, 0))
      assert.equal(
        ray.intersectObjects(scene.children).length,
        1,
        'one asphalt layer across both directions',
      )
      for (const side of [-1, 1]) {
        const lane = pavedLane(
          r,
          side * (r.width * 0.5 + 1.7),
          (x, z) => pavementKind(x, z) === 'concrete',
        )
        assert.ok(lane && lane.span > 70)
        for (let d = 0; d <= lane.span; d += 0.5) {
          const p = lane.frame(d, 1, 2)
          assert.equal(pavementKind(p.x, p.z), 'concrete')
        }
      }
    }
  })
  await t.test(
    'Aurora traffic and sidewalks cross SR 99 on the measured deck, preserving the cut',
    async () => {
      const road = roads.find((r) => r.name === 'AURORA AVE N' && r.begin.name === 'HARRISON ST')
      assert.ok(terrainHeight(463, -7) < 16)
      assert.ok(check({ x: 463, z: -7 }) > 9)
      const { vehiclePose, mountWheels, tireGap } =
        await vite.ssrLoadModule('/src/urbanVehicles.ts')
      let previous
      for (let s = 38; s <= 108; s++) {
        const p = road.frame(s, 0)
        const y = pavementHeight(p.x, p.z)
        if (previous) assert.ok(Math.abs(y - previous) < 0.09)
        previous = y
        for (const side of [-1, 1]) {
          const q = road.frame(s, side * 6)
          assert.equal(pavementKind(q.x, q.z), 'concrete')
          assert.ok(Math.abs(pavementHeight(q.x, q.z) - y) < 0.5)
        }
      }
      for (const side of [-1, 1]) {
        const p = road.frame(70, side * 1.9)
        const pose = vehiclePose(new T.Matrix4(), p, side)
        assert.ok(Math.abs(pose.elements[13] - 24.54) < 0.1)
        let count = 0
        mountWheels({ move() {} }, pose, 0.78, false, 0, undefined, (wheel, spin) => {
          assert.ok(tireGap(wheel, spin, true) < 0.01)
          count++
        })
        assert.equal(count, 4)
      }
      for (const s of [20, 135]) check(road.frame(s, 0), 0.0316)
    },
  )
  const roadLift = 0.028 + broad.width * 0.0004
  check(broad.frame(70, 0), roadLift)
  check(sample, roadLift + 0.12)
  for (const sign of [-1, 1]) {
    const at = (d) => check(broad.frame(broad.begin.inset + d, sign * (broad.width * 0.5 + 1.5)))
    const low = at(2),
      ramp = at(3.54),
      high = at(5)
    assert.ok(low < ramp && ramp < high)
  }
  check(broad.frame(broad.pieces[1].end, 9.1))
  const local = (east, south) => ({
    x: Math.sqrt(0.75) * east - 0.5 * south,
    z: 0.5 * east + Math.sqrt(0.75) * south,
  })
  check(local(12, 155.6), 0.032)
  check(local(62, 92), 0.1516)
  check(local(90, 76), 0.126)
  check(paths[0].frame(paths[0].length * 0.5, 0), paths[0].walkLift)
  assert.equal(pavementHeight(-3600, 2400), terrainHeight(-3600, 2400))
  assert.equal(pavementKind(-3600, 2400), 'ground')
  // Rebuilding a scene must not keep the previous city's geometry indexed.
  assert.equal(pavementKind(sample.x, sample.z), 'concrete')
  pavement(new T.Scene(), [], [])
  assert.equal(pavementKind(sample.x, sample.z), 'ground')
  assert.equal(pavementHeight(sample.x, sample.z), terrainHeight(sample.x, sample.z))
})
