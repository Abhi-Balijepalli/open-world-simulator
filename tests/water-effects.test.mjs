import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { diveWake } from '../src/diveWake.ts'
import { bedWash } from '../src/bedWash.ts'
import { bedHeight } from '../src/bathymetry.ts'
import { surfaceSplash } from '../src/splash.ts'
import { particles } from '../src/effects.ts'
import { move, spawn, sole } from '../src/world.ts'

const field = new T.DataTexture(new Uint8Array(256 * 256 * 4).fill(255), 256, 256)

function fixture(t) {
  const group = new T.Scene(),
    camera = new T.PerspectiveCamera()
  const p = { ...spawn(), x: -1200, z: 160 }
  const engine = (side = 0) => ({
    position: new T.Vector3(p.x + side, bedHeight(p.x + side, p.z) + 0.03, p.z),
    axis: new T.Vector3(0, -1, 0),
    level: 1,
  })
  t.after(() =>
    group.traverse((m) => {
      if (!m.isMesh) return
      m.geometry.dispose()
      m.material.map?.dispose()
      m.material.dispose()
    }),
  )
  return { group, camera, p, engine }
}

test('both outlets stir the same sediment at frame rates synchronous with the emission rate', (t) => {
  for (const hz of [26, 52, 104, 156]) {
    const { group, camera, p, engine } = fixture(t)
    const stir = bedWash(group, field),
      mesh = group.getObjectByName('Disturbed sediment')
    assert.equal(mesh.count, 0)
    p.y = bedHeight(p.x, p.z) + sole
    const pair = [engine(-1), engine(1)]
    for (let i = 0; i < hz / 2; i++) stir(1 / hz, camera, p, pair)
    const matrix = new T.Matrix4()
    let left = 0
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      if (matrix.elements[12] < p.x) left++
    }
    assert.equal(mesh.count, 2 * left)
    assert.ok(left >= 12)
    stir(0, camera, p, undefined)
    assert.equal(mesh.count, 0)
    assert.ok(!mesh.visible)
    stir(0.1, camera, p, [engine()])
    p.x += 200
    stir(0.1, camera, p, undefined)
    assert.equal(mesh.count, 0)
  }
})

test('high-speed repeated dives contain the wash between surface and sloping bed', (t) => {
  for (const hz of [10, 60, 144]) {
    const { group, camera, p, engine } = fixture(t)
    const wake = diveWake(group),
      foam = surfaceSplash(group)
    const plume = group.getObjectByName('Submerged propwash'),
      ring = group.getObjectByName('Surface splash')
    const e = engine()
    Object.assign(p, { y: 12, vy: -320, speed: 320 })
    let wet = false,
      transitions = 0
    for (let frame = 0; frame < 4 * hz; frame++) {
      const steps = Math.ceil(120 / hz)
      for (let step = 0; step < steps; step++) {
        move(p, 0, 0, frame >= hz && frame < 2.25 * hz ? 1 : -1, true, 1 / (steps * hz))
        if (p.y < 0 !== wet) {
          wet = !wet
          transitions++
          foam.splash(p, 320)
        }
      }
      camera.position.set(p.x, p.y + 0.25, p.z + 3)
      camera.lookAt(p.x, p.y, p.z)
      camera.rotateZ(frame * 0.18)
      camera.updateMatrixWorld()
      e.position.y = p.y - 0.83
      wake(1 / hz, camera, p, [e], 3)
      const a = plume.geometry.attributes.position
      for (let i = 0; i < (plume.geometry.drawRange.count * 2) / 3; i += 13) {
        const h = a.getY(i)
        assert.ok(h <= 0 && h >= bedHeight(a.getX(i), a.getZ(i)))
      }
      camera.position.y = 2
      foam.tick(1 / hz, camera)
      const spray = ring.geometry.attributes.position
      for (let i = 0; i < (ring.geometry.drawRange.count * 2) / 3; i += 7)
        assert.ok(spray.getY(i) >= 0)
    }
    assert.equal(transitions, 3)
  }
})

test('a wet reset clears spray without deleting debris or disabling subsequent impacts', (t) => {
  const { group, camera, p } = fixture(t)
  const fx = particles(group)
  const spray = group.getObjectByName('Surface splash')
  const solid = group.getObjectByName('Fractured concrete')
  camera.position.set(p.x, 2, p.z)
  fx.emit('concrete', p.x, 5, p.z, 2, 1)
  fx.splash(p, 32)
  fx.tick(0.05, camera)
  assert.ok(spray.visible && solid.visible)
  fx.clearWater()
  assert.ok(!spray.visible && solid.visible)
  fx.splash(p, 13)
  fx.tick(0.05, camera)
  assert.ok(spray.visible)
})

test('a recalled or disabled nozzle cannot keep an old jet or spoil later emissions', (t) => {
  const { group, p, camera, engine } = fixture(t)
  const stir = bedWash(group, field),
    wake = diveWake(group)
  const bed = group.getObjectByName('Disturbed sediment')
  const trail = group.getObjectByName('Submerged propwash')
  p.y = bedHeight(p.x, p.z) + sole
  const e = engine()
  function step(dt) {
    camera.position.set(p.x, p.y, p.z + 3)
    camera.updateMatrixWorld()
    stir(dt, camera, p, [e])
    wake(dt, camera, p, [e], 2)
  }
  step(0.1)
  assert.ok(bed.visible && trail.visible)
  p.x += 20
  p.y = bedHeight(p.x, p.z) + sole
  step(0.1)
  assert.ok(!bed.visible && !trail.visible)
  e.position.set(p.x, p.y - 0.94, p.z)
  e.level = Infinity
  step(0.1)
  assert.ok(!bed.visible)
  e.level = 0.95
  step(0.1)
  assert.ok(bed.visible && trail.visible)
  e.level = 0
  for (let i = 0; i < 42; i++) step(0.1)
  assert.ok(!bed.visible && !trail.visible)
  step(0)
  assert.equal(trail.geometry.drawRange.count, 0)
  assert.equal(bed.count, 0)
})
