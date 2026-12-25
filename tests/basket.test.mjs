import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import { basket } from '../src/basket.ts'

test('street baskets keep one batched material, a clear drop path and two outward disposal marks', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { StreetKit } = await vite.ssrLoadModule('/src/urbanKit.ts')
  const kit = new StreetKit()
  basket(kit)
  const g = kit.build()
  const positions = g.attributes.position
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial())
  const ray = new T.Raycaster()
  const first = (x, y, z, dx, dy, dz) => {
    ray.set(new T.Vector3(x, y, z), new T.Vector3(dx, dy, dz))
    return ray.intersectObject(mesh)[0]
  }
  assert.equal(g.groups.length, 0)
  assert.ok(g.index.count / 3 < 2100)
  let outer = 0,
    foot = 0
  for (let i = 0; i < positions.count; i++) {
    const r = Math.hypot(positions.getX(i), positions.getZ(i))
    outer = Math.max(outer, r)
    if (positions.getY(i) < 0.135) foot = Math.max(foot, r)
  }
  assert.ok(outer >= 0.32 && outer <= 0.34)
  assert.ok(Math.abs(foot - 0.29) < 1e-5)
  g.computeBoundingBox()
  assert.ok(Math.abs(g.boundingBox.min.y) < 1e-6)
  assert.ok(Math.abs(g.boundingBox.max.y - 1.05) < 1e-6)
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) * Math.PI) / 12,
      x = Math.cos(a),
      z = Math.sin(a)
    for (const r of [0.001, 0.23]) {
      assert.ok(Math.abs(first(x * r, 1.4, z * r, 0, -1, 0).point.y - 0.13) < 1e-5)
    }
    assert.ok(first(x * 0.31, 1.4, z * 0.31, 0, -1, 0).point.y > 1.045)
    // A ray inside the liner sees the inside of the shell.
    const wall = first(0, 0.73, 0, x, 0, z)
    assert.ok(wall.distance > 0.23 && wall.distance < 0.26)
  }
  for (const s of [-1, 1]) {
    const icon = first(0.55 * s, 0.678, 0.026 * s, -s, 0, 0)
    assert.equal(
      new T.Color().fromBufferAttribute(g.attributes.color, icon.face.a).getHex(),
      0xf3efe1,
    )
    assert.ok(icon.face.normal.x * s > 0.99)
  }
})
