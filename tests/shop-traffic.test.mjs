import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import { shopTraffic } from '../src/shopTraffic.ts'
import { advance } from '../src/urbanRoutes.ts'
import { sharedStreetProfiles, streetKind } from '../src/streetProfiles.ts'
import { grid, inside } from '../src/world.ts'
import { footprints, northFootprints } from '../src/footprints.ts'
import { viewpoints } from '../src/viewpoints.ts'

const places = [
  [287.8, -5922.284], // Ballard Ave NW at the shops approaching Market
  [349.654, -5699.81], // Ballard Ave NW at Vernon
  [476.652, -5308.762], // Leary
  [349.128, 1652.108], // Fifth
]
const map = sharedStreetProfiles()
test('all six closed circuits stay on SDOT pavement and slow into corners', () => {
  const traffic = shopTraffic(4)
  assert.equal(traffic.routes.length, 6)
  for (const [i, route] of traffic.routes.entries()) {
    if (i < 3) assert.ok(route.length > 800 && route.cars.length >= 10)
    else assert.ok(route.length > 380 && route.cars.length >= 4)
    for (let i = 0; i < route.length; i += 0.8) {
      const p = route.curve.getPointAt(i / route.length)
      const t = route.curve.getTangentAt(i / route.length)
      for (const side of [-1, 1])
        assert.equal(streetKind(map, p.x - side * t.z, p.z + side * t.x), 'asphalt')
    }
  }
  const slow = new Set()
  for (let i = 0; i < 900; i++) {
    traffic.approach()
    for (const route of traffic.routes) {
      advance(route, i / 10, 0.1)
      for (const [j, c] of route.cars.entries()) {
        if (c.cruise < 5.5) slow.add(route)
        const next = route.cars[(j + 1) % route.cars.length]
        assert.ok((next.at - c.at + route.length) % route.length > 6.3999)
      }
    }
  }
  assert.equal(slow.size, traffic.routes.length)
})

test('shop walkers keep to concrete outside building outlines on both passes', () => {
  const { walkers } = shopTraffic(4)
  const rings = [...footprints, ...northFootprints].map(([, ring]) =>
    ring.map(([lat, lon]) => grid(lat, lon)),
  )
  for (const lane of new Set(walkers.map((w) => w.lane))) {
    const center = lane.frame(lane.span / 2, 1, 2)
    const near = rings.filter(
      (r) =>
        Math.abs(r[0].x - center.x) < lane.span / 2 + 135 &&
        Math.abs(r[0].z - center.z) < lane.span / 2 + 135,
    )
    for (const sign of [1, -1])
      for (let s = 0; s < lane.span; s += 0.79) {
        const p = lane.frame(s, sign, Math.min(s, lane.span - s))
        assert.equal(streetKind(map, p.x, p.z), 'concrete')
        assert.ok(!near.some((r) => inside(r, p)), 'inside storefront at ' + [p.x, p.z])
      }
  }
})

test('street viewpoints have a clear 20 m takeoff run and room for the chase camera', () => {
  const { parked } = shopTraffic(4)
  for (const { frame: p } of parked) {
    for (const longitudinal of [-2.1, 2.1])
      for (const lateral of [-0.98, 0.98]) {
        const x = p.x + longitudinal * p.dx - lateral * p.dz
        const z = p.z + longitudinal * p.dz + lateral * p.dx
        assert.equal(streetKind(map, x, z), 'asphalt')
      }
  }
  for (const name of ['Ballard Avenue', 'Fifth Avenue', 'Market Street']) {
    const { player: p } = viewpoints.find((v) => v.name === name)
    for (let d = -6; d <= 20; d += 0.5) {
      const x = p.x - d * Math.sin(p.yaw),
        z = p.z + d * Math.cos(p.yaw)
      for (const { frame } of parked) assert.ok(Math.hypot(frame.x - x, frame.z - z) > 3, name)
    }
  }
})

test('rolling tires and walking shoes contact mapped grades and stop emitting above the district', async (t) => {
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { pavementHeight } = await vite.ssrLoadModule('/src/urbanSurface.ts')
  const { cityTraffic, trafficContacts } = await vite.ssrLoadModule('/src/urbanTraffic.ts')
  globalThis.document = {
    createElement: () => ({
      getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }),
    }),
  }
  t.after(() => {
    delete globalThis.document
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const hits = { foot: 0, tire: 0 }
  // Empty campus inputs isolate the new districts while retaining production
  // suspension, shoe geometry, instancing, environmental contact and culling.
  const update = cityTraffic(scene, [], [], (kind, x, y, z) => {
    assert.ok(Math.abs(y - pavementHeight(x, z)) < 1e-8)
    assert.ok(camera.position.distanceTo(new T.Vector3(x, y, z)) < 70)
    hits[kind]++
  })
  let time = 0
  for (const [x, z] of places) {
    camera.position.set(x, pavementHeight(x, z) + 1.93, z)
    hits.foot = hits.tire = 0
    for (let frame = 0; frame < 160; frame++) {
      time += 0.1
      update(time, camera, 2)
      const gaps = trafficContacts()
      assert.ok(gaps.maxFootGap < 0.01 && gaps.maxTireGap < 0.02)
    }
    assert.ok(hits.foot > 0 && hits.tire > 0, 'missing impacts near ' + [x, z])
  }
  camera.position.y += 950
  hits.foot = hits.tire = 0
  update(time + 0.1, camera, 2)
  assert.deepEqual(hits, { foot: 0, tire: 0 })
  for (const o of scene.children) if (o.isInstancedMesh) assert.equal(o.count, 0, o.name)
})
