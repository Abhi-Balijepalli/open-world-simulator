import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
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
