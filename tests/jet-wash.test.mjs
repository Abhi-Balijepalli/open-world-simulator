import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { jetContact, jetWash } from '../src/jetWash.ts'
import { viewpoints, startingView } from '../src/viewpoints.ts'
import { land } from '../src/world.ts'

const foot = (x, y, z, level = 1) => ({
  position: new T.Vector3(x, y, z),
  axis: new T.Vector3(0, -1, 0),
  level,
})

test('banked thrust meets the sloping street and carries lateral momentum', () => {
  const e = foot(0, 13, 0)
  e.axis.set(0.5, -0.8, -0.3).normalize()
  const grade = (x, z) => 10 + 0.15 * x + 0.09 * z
  const sample = jetContact(e, grade)
  const t = 3 / (-e.axis.y + 0.15 * e.axis.x + 0.09 * e.axis.z)
  assert.equal(sample.water, false)
  assert.ok(Math.abs(sample.x - e.axis.x * t) < 0.005)
  assert.ok(Math.abs(sample.z - e.axis.z * t) < 0.005)
  assert.equal(sample.y, grade(sample.x, sample.z))
  assert.ok(sample.vx > 0 && sample.vz < 0)
  assert.ok(sample.strength > 0 && sample.strength < jetContact({ ...e, level: 2 }, grade).strength)
  assert.equal(jetContact({ ...e, level: 0 }, grade), undefined)
  assert.equal(jetContact(foot(0, 25, 0), grade), undefined)
  e.axis.set(1, 0, 0)
  assert.equal(jetContact(e, grade), undefined)
})

test('only the active boot pair raises dust and takeoff produces a short burst', () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(),
    hits = []
  const run = jetWash(
    scene,
    () => 12,
    (h) => hits.push(h),
  )
  const p = { grounded: false, y: 15 }
  const engines = [foot(0, 14, 0), foot(1, 14, 0, 0), foot(2, 14, 0), foot(3, 14, 0)]
  run(1 / 60, camera, p, true, engines)
  assert.equal(hits.length, 1)
  const launch = hits[0]
  for (let i = 0; i < 60; i++) run(1 / 60, camera, p, false, engines)
  assert.ok(hits.length >= 6 && hits.length <= 12)
  assert.ok(hits.every((h) => h.x === 0 && !h.water))
  assert.ok(launch.strength > hits.at(-1).strength)
  assert.equal(scene.getObjectByName('Jet wash on water').visible, false)
  hits.length = 0
  run(0.2, camera, { ...p, grounded: true }, false, engines)
  run(0.2, camera, p, false)
  assert.equal(hits.length, 0)
})

test('Bay hover starts above open water within range of both boot jets', () => {
  const p = viewpoints[startingView('bay-hover')].player
  assert.equal(p.grounded, false)
  for (const dx of [-0.18, 0.18]) {
    const e = foot(p.x + dx, p.y - 1, p.z)
    const hit = jetContact(e, () => assert.fail('Unexpected land under the pilot'))
    assert.ok(e.position.y > 0 && hit.water && hit.strength > 0.5)
  }
})

test('Elliott Bay receives bounded, expanding foam and spray that vanish after engine cutoff', () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const floor = () => assert.fail('the street height field extends offshore')
  const tick = jetWash(scene, floor, () => assert.fail('no road dust offshore'))
  const e = foot(-1330, 1.9, 840)
  assert.ok(!land(e.position.x, e.position.z))
  camera.position.set(-1330, 3, 842)
  const p = { grounded: false, y: 2.8 }
  const mesh = scene.getObjectByName('Jet wash on water')
  tick(0.02, camera, p, false, [e])
  const g = mesh.geometry,
    positions = g.attributes.position
  const r0 = positions.getX(0)
  tick(0.11, camera, p, false, [e])
  assert.ok(mesh.visible && positions.getX(0) > r0)
  tick.clear()
  assert.ok(!mesh.visible && g.drawRange.count === 0)
  tick(0.02, camera, p, false, [e])
  assert.ok(mesh.visible && g.drawRange.count > 0)
  assert.equal(mesh.material.depthWrite, false)
  assert.ok(Math.max(...positions.array.filter((_, i) => i % 3 === 1)) > 0.1)
  e.position.y = -0.87
  const surfaced = jetContact(e, floor)
  assert.ok(surfaced.water && surfaced.strength < 0.4)
  for (let i = 0; i < 300; i++) {
    tick(1 / 60, camera, { ...p, y: 0 }, false, [e, e])
    assert.ok(mesh.visible && g.drawRange.count > 0 && g.drawRange.count <= g.index.count)
  }
  for (let i = 0; i < 120; i++) tick(1 / 60, camera, { ...p, y: -0.01 }, false, [e, e])
  assert.equal(mesh.visible, false)
})

test('boot spray stays above the surface even with motion blur at takeoff and reentry', () => {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera()
  camera.position.set(-1330, 2, 842)
  const tick = jetWash(
    scene,
    () => 0,
    () => assert.fail('unexpected road dust'),
  )
  const mesh = scene.getObjectByName('Jet wash on water')
  const { position } = mesh.geometry.attributes
  const boot = foot(-1330, 0.15, 840, 2)
  for (const rate of [24, 60, 120, 165, 240]) {
    tick.clear()
    for (let i = 0; i < rate; i++) {
      camera.rotation.z = 0.5 * Math.sin((i / rate) * 6)
      tick(1 / rate, camera, { y: 1.2, grounded: false }, false, [boot, boot])
      assert.ok(mesh.visible)
      const count = (mesh.geometry.drawRange.count * 2) / 3
      for (let j = 0; j < count; j++) assert.ok(position.getY(j) >= 0)
    }
  }
})

test('street particles use real jet contacts or the legacy speed fallback, never both', async (t) => {
  const { createServer } = await import('vite')
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  t.after(() => vite.close())
  const { streetParticles } = await vite.ssrLoadModule('/src/streetParticles.ts')
  const { pavementHeight } = await vite.ssrLoadModule('/src/urbanSurface.ts')
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const before = globalThis.location
  globalThis.location = { search: '?renderer=webgl' }
  t.after(() => {
    if (before === undefined) delete globalThis.location
    else globalThis.location = before
  })
  const particles = streetParticles(scene)
  const p = { x: 0, y: pavementHeight(0, 0) + 3, z: 0, grounded: false, vx: 18, vy: 0, vz: 0 }
  const boot = foot(0, p.y - 1, 0, 0)
  particles.update(1 / 60, camera, p, 0, false, [boot])
  assert.equal(particles.stats().emitted, 0)
  boot.level = 1
  particles.update(1 / 60, camera, p, 0, false, [boot])
  assert.equal(particles.stats().jet, 1)
  assert.equal(particles.stats().impact, 0)
  assert.ok(particles.stats().active > 0)
  particles.update(1 / 60, camera, p, 0, false)
  assert.equal(particles.stats().impact, 1)
  assert.equal(particles.stats().jet, 1)
  assert.equal(particles.stats().backend, 'cpu')
})
