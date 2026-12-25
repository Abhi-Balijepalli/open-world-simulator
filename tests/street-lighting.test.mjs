import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import {
  emitter,
  lampGrid,
  lampIrradiance,
  lampSources,
  lightCells,
  lightPitch,
} from '../src/lampField.ts'

test('lamp optics throw light along the curb and limit spill behind the pole', () => {
  const { west, north, side, span } = lampGrid
  const pitch = span / side
  const bulb = { x: west + 1100.5 * pitch, z: north + 2010.5 * pitch }
  for (const { x, z } of [
    { x: 1, z: 0 },
    { x: 0, z: -1 },
  ]) {
    const pixels = lampIrradiance([bulb], [{ x, z }])
    const light = (out, along = 0) =>
      pixels[(2010 + out * z + along * x) * side + 1100 + out * x - along * z]
    assert.equal(light(0), 255)
    assert.ok(light(0, 3) > light(3))
    assert.ok(light(3) > light(-3))
    assert.equal(light(-4), 0)
    assert.equal(light(0, 5), light(0, -5))
    assert.equal(light(0, -8), 0)
  }
})

test('the local grid follows boosted travel without stale, moving or duplicate highlights', () => {
  const lamps = [
    new T.Vector3(14, 17, -3),
    new T.Vector3(18, 18, -3),
    new T.Vector3(9, 14, -3),
    new T.Vector3(-1204, 74, -6181),
  ]
  const { origin, map, update } = lampSources(lamps)
  const data = map.image.data
  const sample = (x, z) => {
    const i = Math.floor((x - origin.x) / lightPitch + lightCells / 2)
    const j = Math.floor((z - origin.y) / lightPitch + lightCells / 2)
    const at = (j * lightCells + i) * 8
    return [at, at + 4]
      .filter((a) => data[a + 3] > 0)
      .map((a) => new T.Vector3().fromArray(data, a))
  }
  assert.equal(data.byteLength, 128 * 1024)
  update({ x: 1, z: 0 })
  assert.deepEqual(sample(15, -2), lamps.slice(0, 2))
  const version = map.version
  update({ x: 15, z: 0 })
  assert.equal(map.version, version)
  update({ x: 17, z: 0 })
  assert.ok(map.version > version)
  assert.deepEqual(sample(15, -2), lamps.slice(0, 2))
  update({ x: -1200, z: -6204 })
  assert.deepEqual(sample(-1204, -6181), [lamps[3]])
  update({ x: 0, z: 3200 })
  assert.equal(data.some(Boolean), false)
})

test('both streetlight batches keep the luminous face below the shell and above the same point', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  t.mock.method(T.TextureLoader.prototype, 'load', () => new T.Texture())
  const { streetLamp } = await vite.ssrLoadModule('/src/urbanFixtures.ts')
  const scene = new T.Scene()
  const lamps = streetLamp()
  lamps.park(new T.Matrix4())
  lamps.mount(scene)
  assert.equal(scene.children.length, 2)
  for (const [index, batch] of scene.children.entries()) {
    const g = batch.geometry
    assert.equal(g.groups.length, 0)
    assert.ok(g.index.count / 3 <= (index ? 48 : 1200))
    const mesh = new T.Mesh(g, new T.MeshBasicMaterial())
    const ray = new T.Raycaster()
    for (const side of [-1, 1]) {
      for (const up of [true, false]) {
        ray.set(
          new T.Vector3(emitter.x, up ? 0 : 10, 0.08 * side),
          new T.Vector3(0, up ? 1 : -1, 0),
        )
        const [hit] = ray.intersectObject(mesh)
        assert.equal(g.attributes.uv.getY(hit.face.a), up ? 1 : 0)
        if (up) assert.ok(Math.abs(hit.point.y - emitter.y) < 0.05)
      }
    }
  }
})
