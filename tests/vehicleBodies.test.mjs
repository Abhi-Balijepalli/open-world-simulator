import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { createServer } from 'vite'

// Mount the actual merged meshes so the test also covers StreetKit's
// packed light channels and its assignment of near and distant variants.
test('sedans and utility cars have curved reflective glazing and aligned running lights', async () => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  try {
    const { automobile } = await vite.ssrLoadModule('/src/urbanVehicles.ts')
    for (const utility of [false, true])
      for (const parked of [false, true]) {
        const scene = new Scene()
        automobile(0x853329, utility, parked).mount(scene, 1)
        assert.equal(scene.children.length, 2)
        for (const [lod, { geometry: g }] of scene.children.entries()) {
          const { position: p, normal: n, uv } = g.attributes
          assert.ok(p.array.every(Number.isFinite) && uv.array.every(Number.isFinite))
          assert.ok(g.index.count / 3 <= (lod ? 220 : 9800))
          assert.ok(g.index.array.every((i) => i < p.count))
          g.computeBoundingBox()
          assert.ok(Math.abs(g.boundingBox.max.y - (utility ? 1.74 : 1.45)) < 0.05)
          const rear = new Set(),
            front = new Set(),
            mirrors = new Set()
          let rearGlass = false
          for (let i = 0; i < p.count; i++) {
            assert.ok(Math.abs(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) - 1) < 0.0001)
            const x = p.getX(i),
              y = p.getY(i),
              z = p.getZ(i)
            const mode = uv.getY(i)
            if (parked) assert.ok(mode <= 0)
            if (mode === 2 && z > 1.75 && Math.abs(x) > 0.47) rear.add(Math.sign(x))
            if (mode === 1 && z < -2.1 && Math.abs(x) > 0.42) front.add(Math.sign(x))
            if (mode === -3 && Math.abs(x) > 1) mirrors.add(Math.sign(x))
            if (mode === -2 && z > 1 && y > 1) rearGlass = true
          }
          if (!parked) {
            assert.equal(rear.size, 2)
            assert.equal(front.size, 2)
          }
          if (!lod) assert.equal(mirrors.size, 2)
          assert.ok(rearGlass)
        }
      }
  } finally {
    await vite.close()
  }
})
