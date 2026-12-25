import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import * as T from 'three'
import { createServer } from 'vite'
import { propagation } from '../src/weaponAudio.ts'
import { spawn } from '../src/world.ts'
import { chargeSeconds } from '../src/coreCharge.ts'

let vite, damage, pilotWeapons, coreBeam
before(async () => {
  vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  ;({ damage } = await vite.ssrLoadModule('/src/damage.ts'))
  ;({ pilotWeapons } = await vite.ssrLoadModule('/src/pilotWeapons.ts'))
  ;({ coreBeam } = await vite.ssrLoadModule('/src/coreBeam.ts'))
})
after(() => vite.close())

const ignore = () => {}
function fixture() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera()
  camera.position.set(0, 53, 0)
  camera.lookAt(0, 53, 20)
  const panel = new T.Mesh(new T.PlaneGeometry(16, 16))
  panel.name = 'Canopy'
  panel.position.set(0, 53, 8)
  panel.userData.campusSolid = true
  scene.add(panel)
  const events = []
  const cue = (event, power, position, side) => events.push({ event, power, position, side })
  const physics = damage(scene, [], new T.DirectionalLight(), cue)
  const guns = pilotWeapons(scene, camera, physics, ignore, cue)
  const names = () => events.map((e) => e.event)
  return { scene, camera, physics, guns, events, cue, names }
}

test('palm cues wait for discharge, with two hands but just one contact on a dual shot', () => {
  const { guns, events, names } = fixture()
  const pilot = { dual: true, shoot: ignore, activePalm: 0 }
  guns.shoot(pilot, 0)
  guns.prepare(pilot, 0.22)
  assert.deepEqual(names(), [])
  guns.prepare(pilot, 0.01)
  guns.prepare(pilot, 1)
  assert.deepEqual(names(), ['pulse', 'pulse', 'impact'])
  assert.deepEqual(
    events.slice(0, 2).map((e) => e.side),
    [-1, 1],
  )
  assert.equal(events[2].position.z, 8)
  pilot.dual = false
  guns.shoot(pilot, 1)
  guns.prepare(pilot, 1)
  assert.equal(events[3].side, -1)
  assert.ok(events[4].power > events[2].power)
  guns.shoot(pilot, 2)
  assert.deepEqual(names().slice(3), ['blast', 'impact', 'scanner'])
  guns.prepare(pilot, 1)
  guns.shoot(pilot, 0)
  guns.reset()
  guns.prepare(pilot, 1)
  assert.equal(events.length, 6)
})

test('each shoulder reports release and actual contact once, with no sound for denied launches', () => {
  const { guns, events, names } = fixture()
  const model = new T.Group()
  model.position.set(0, 53, 0)
  const pilot = { model }
  guns.deploy(pilot)
  guns.prepare(pilot, 0.01)
  guns.update(1, false)
  for (const side of ['R', 'L']) {
    const bone = new T.Bone()
    bone.name = 'Launcher_' + side
    model.add(bone)
  }
  guns.deploy(pilot)
  guns.prepare(pilot, 0.01)
  guns.update(0.205, false)
  assert.deepEqual(names(), [])
  guns.update(0.01, false)
  assert.deepEqual(names(), ['rocket'])
  guns.update(0.125, false)
  assert.deepEqual(
    events.map((e) => e.side),
    [1, -1],
  )
  guns.update(2, false)
  assert.deepEqual(names(), ['rocket', 'rocket', 'impact', 'impact'])
  for (const hit of events.slice(2)) assert.ok(Math.abs(hit.position.z - 8) < 1e-6)
})

test('misses and scans have no impact cue, and the three weapons distinguish the waterline', () => {
  const { camera, physics, guns, events, names } = fixture()
  const end = new T.Vector3()
  const direction = new T.Vector3(0, 1, 0)
  camera.lookAt(0, 550, 0)
  guns.shoot(undefined, 0)
  guns.prepare(undefined, 0.1)
  physics.breach(camera.position, direction, 1, end)
  physics.projectile(camera.position, direction, 30)
  camera.position.set(-1330, 30, 840)
  camera.lookAt(-1330, 0, 840)
  physics.use(camera, 2, end)
  assert.deepEqual(names(), ['pulse'])
  direction.negate()
  physics.use(camera, 0, end)
  physics.breach(camera.position, direction, 1, end)
  physics.projectile(camera.position, direction, 31)
  end.set(1, 1, 1)
  assert.deepEqual(names(), ['pulse', 'water', 'water', 'water'])
  for (const hit of events.slice(1)) assert.ok(Math.abs(hit.position.y) < 0.001)
})

test('a partial core discharge carries the actual charge and fires only once', (t) => {
  const { scene, camera, physics, events, names, cue } = fixture()
  const previous = globalThis.document
  globalThis.document = {
    getElementById: () => ({ classList: { toggle: ignore }, style: { setProperty: ignore } }),
  }
  t.after(() => {
    if (previous) globalThis.document = previous
    else delete globalThis.document
  })
  const beam = coreBeam(scene, camera, physics, ignore, cue)
  const p = { ...spawn(), x: 0, y: 53, z: 0, yaw: 0 }
  let elapsed = 0
  const step = (dt) => {
    elapsed += dt
    const spent = beam.prepare(undefined, dt, p.speed)
    beam.render(undefined, p, false, !!spent, elapsed)
  }
  assert.equal(beam.state.begin(0), false)
  assert.ok(beam.state.begin(100))
  step(chargeSeconds / 2)
  assert.deepEqual(names(), [])
  beam.state.release()
  step(0.02)
  step(0.02)
  assert.deepEqual(names(), ['core', 'impact'])
  assert.equal(events[0].power, 0.5)
})

test('the listener hears the emitting hand and distance, orientation and depth affect contact sound', () => {
  const camera = new T.PerspectiveCamera()
  const mix = (x, wet = false) => propagation(camera, { x, y: 0, z: 0 }, 0, wet)
  const left = propagation(camera, undefined, -1, false)
  const right = propagation(camera, undefined, 1, false)
  assert.ok(left.pan < 0 && right.pan === -left.pan)
  assert.equal(left.delay, 0)
  assert.equal(mix(343).delay, 1)
  assert.ok(mix(343).amplitude < mix(12).amplitude && mix(343).filter < mix(12).filter)
  assert.ok(mix(12, true).filter < mix(12).filter)
  assert.equal(mix(148, true).delay, 0.1)
  assert.equal(mix(0).pan, 0)
  assert.ok(mix(12).pan > 0)
  camera.rotation.y = Math.PI
  camera.updateMatrixWorld()
  assert.ok(mix(12).pan < 0)
})
