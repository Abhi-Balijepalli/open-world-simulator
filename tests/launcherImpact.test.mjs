import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { createServer } from 'vite'
import { sole, spawn, terrainHeight } from '../src/world.ts'
import { overlaps, radius } from '../src/structure.ts'
import { shoulderJets } from '../src/shoulderJets.ts'
import { reticleTop } from '../src/reticle.ts'

let vite, damage
before(async () => {
  vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  })
  ;({ damage } = await vite.ssrLoadModule('/src/damage.ts'))
})
after(() => vite.close())

const v = (x, y, z) => new T.Vector3(x, y, z)
function building(z) {
  const material = new T.MeshStandardMaterial()
  return {
    x: 0,
    z,
    w: 24,
    d: 20,
    h: 32,
    base: 38,
    ring: [
      { x: -12, z: z - 10 },
      { x: 12, z: z - 10 },
      { x: 12, z: z + 10 },
      { x: -12, z: z + 10 },
    ],
    hp: 3,
    wall: material,
    roof: material,
    paint() {},
  }
}
function fixture(t, buildings = [], shield = false, snapshot = null) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const saves = []
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => snapshot,
      setItem: (_, value) => saves.push(JSON.parse(value)),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera()
  camera.position.set(0, 53, 0)
  camera.lookAt(0, 53, 20)
  if (shield) {
    const panel = new T.Mesh(new T.PlaneGeometry(16, 16))
    panel.name = 'Transit canopy'
    panel.position.set(0, 53, 8)
    panel.userData.campusSolid = true
    scene.add(panel)
  }
  return { scene, camera, saves, physics: damage(scene, buildings, new T.DirectionalLight()) }
}

test('punches only reach a nearby facade, with no damage through protected landmarks', (t) => {
  const block = building(30)
  const { physics, saves } = fixture(t, [block], true)
  const aim = v(0, 0, 1)
  assert.equal(physics.punch(v(0, 53, 18.7), aim, 1), undefined)
  assert.equal(physics.punch(v(0, 53, 19), aim, NaN), undefined)
  assert.equal(physics.punch(v(0, 53, 19), v(0, 0, 0), 1), undefined)
  assert.match(physics.punch(v(0, 53, 7), aim, 1), /Protected/)
  assert.equal(saves.length, 0)
  assert.match(physics.punch(v(0, 53, 19), aim, 1), /Structure/)
  assert.ok(block.hp > 0 && block.hp < 3)
  assert.equal(saves[0][0][1][0].joules, 138000)
})

test('chase sights clear a low roof and helmet sights return to the center ray', (t) => {
  const low = { ...building(18), h: 15.4 }
  const far = building(45)
  const { camera, physics } = fixture(t, [low, far])
  camera.rotateZ(0.13)
  assert.equal(reticleTop(camera, false), '39%')
  for (const [fov, aspect] of [[57, 16 / 9], [74, 4 / 3]]) {
    camera.fov = fov
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    const target = physics.aim(camera)
    assert.ok(Math.abs(target.z - 35) < 1e-6)
    const projected = target.clone().project(camera)
    assert.ok(Math.abs(projected.x) < 1e-6 && Math.abs(projected.y - 0.22) < 1e-6)
    const scan = new T.Vector3()
    physics.use(camera, 2, scan)
    assert.ok(scan.distanceTo(target) < 1e-6)
  }
  physics.use(camera, 0)
  assert.equal(low.hp, 3)
  assert.ok(far.hp < 3)
  assert.equal(reticleTop(camera, true), '50%')
  assert.ok(physics.aim(camera).distanceTo(v(0, 53, 8)) < 1e-6)
})

test('aim and scanner follow the cut, falling facade, rubble and restored wall', (t) => {
  const block = building(30)
  const { camera, physics, saves } = fixture(t, [block])
  assert.equal(physics.aim(camera).z, 20)
  physics.use(camera, 0)
  const cut = physics.aim(camera).z
  assert.ok(cut > 20)
  physics.use(camera, 0)
  assert.ok(physics.aim(camera).z > cut)
  assert.ok(Math.abs(saves.at(-1)[0][1][1].z - cut) < 1e-4)
  const end = v(0, 0, 0)
  assert.match(physics.breach(camera.position, v(0, 0, 1), 1, end), /Collapse/)
  assert.equal(saves.at(-1)[0][1].at(-1).failed, true)
  assert.match(physics.use(camera, 2), /Collapsing/)
  physics.tick(4, camera)
  camera.position.set(0, 90, 30)
  camera.lookAt(0, 0, 30)
  assert.match(physics.use(camera, 2), /Rubble/)
  physics.reset()
  assert.match(physics.use(camera, 2), /100% intact/)
})

test('jet sweep includes its endpoint and damages only the first wall', (t) => {
  const near = building(30),
    far = building(80)
  const { scene, camera, saves, physics } = fixture(t, [far, near])
  const point = physics.aim(camera)
  assert.ok(point.distanceTo(v(0, 53, 20)) < 1e-6)
  assert.match(physics.use(camera, 2), /20 m .*100% intact/)
  assert.equal(physics.projectile(camera.position, v(0, 0, 0), 20), false)
  assert.equal(physics.projectile(camera.position, v(0, 0, 1), Infinity), false)
  assert.equal(physics.projectile(camera.position, v(0, 0, 1), 19.999), false)
  assert.equal(saves.length, 0)
  assert.equal(physics.projectile(camera.position, v(0, 0, 1), 20), true)
  assert.ok(near.hp > 0 && near.hp < 3)
  assert.equal(far.hp, 3)
  const hit = saves[0][0][1][0]
  assert.equal(hit.z, 20)
  assert.ok(scene.getObjectByName('Fractured exterior'))
  physics.tick(0.02, camera)
  assert.ok(scene.children.some((o) => o.isInstancedMesh && o.count > 0))
  physics.reset()
  assert.equal(near.hp, 3)
  assert.match(physics.use(camera, 0), /Structure/)
})

function overpass() {
  const block = building(30)
  block.base = 59
  block.foundationBottom = 44
  block.passage = {
    underside: 65,
    supports: [
      [
        { x: 5, z: 23 },
        { x: 7, z: 23 },
        { x: 7, z: 25 },
        { x: 5, z: 25 },
      ],
    ],
  }
  return block
}

test('street remains open under damaged supports until collapse, then reopens on repair', (t) => {
  const block = overpass()
  const { camera, saves, physics, scene } = fixture(t, [block])
  const pilot = { ...spawn(), x: 0, y: 53, z: 30, vx: 4, speed: 4 }
  physics.collide(pilot, v(0, 53, 29))
  const depth = (x) => physics.cameraDistance(v(x, 53, 0), v(x, 53, 48))
  const through = () => physics.projectile(camera.position, v(0, 0, 1), 48)
  assert.equal(depth(0), 48)
  assert.ok(Math.abs(depth(6) - 22.83) < 1e-6)
  assert.equal(through(), false)
  assert.equal(physics.projectile(v(0, 53, 30), v(0, 1, 0), 11.99), false)
  assert.equal(physics.projectile(v(0, 53, 30), v(0, 1, 0), 12), true)
  assert.equal(saves[0][0][1][0].y, 65)
  assert.ok(block.hp > 0 && block.hp < 3)
  assert.equal(depth(0), 48)
  assert.equal(through(), false)
  assert.equal(pilot.z, 30)
  assert.equal(pilot.speed, 4)
  // Check the rendered shell as well as the swept contacts and scanner.
  const mesh = scene.getObjectByName('Fractured exterior')
  const cast = (eye, direction) => new T.Raycaster(eye, direction, 0, 48).intersectObject(mesh)
  assert.equal(cast(v(0, 53, 0), v(0, 0, 1)).length, 0)
  assert.equal(cast(v(6, 53, 0), v(0, 0, 1))[0].point.z, 23)
  assert.ok(cast(v(0, 53, 30), v(0, 1, 0))[0].point.y > 65)
  camera.position.x = 6
  assert.ok(physics.aim(camera).distanceTo(v(6, 53, 23)) < 1e-6)
  camera.position.x = 0
  for (let i = 0; i < 24 && block.hp; i++)
    assert.equal(physics.projectile(v(0, 53, 30), v(0, 1, 0), 12), true)
  assert.equal(block.hp, 0)
  assert.ok(!overlaps(block.ring, pilot, 3 + radius))
  assert.equal(pilot.speed, 0)
  assert.equal(pilot.grounded, true)
  assert.equal(pilot.y, terrainHeight(pilot.x, pilot.z) + sole)
  physics.tick(4, camera)
  assert.ok(Math.abs(depth(0) - 19.83) < 1e-6)
  physics.reset()
  assert.equal(block.hp, 3)
  assert.equal(depth(0), 48)
  assert.equal(through(), false)
  assert.equal(physics.projectile(v(6, 53, 0), v(0, 0, 1), 23), true)
  assert.equal(saves.at(-1)[0][1][0].z, 23)
})

test('a ceiling impact cannot undo the relocation when the span fails around the pilot', (t) => {
  const block = overpass()
  const neighbor = building(51)
  const { physics } = fixture(t, [block, neighbor])
  const pilot = { ...spawn(), x: 0, y: 67, z: 30, vy: 370, speed: 370 }
  physics.collide(pilot, v(0, 61, 30))
  assert.equal(block.hp, 0)
  assert.equal(pilot.y, terrainHeight(pilot.x, pilot.z) + sole)
  assert.ok(!overlaps(block.ring, pilot, radius))
  assert.ok(!overlaps(neighbor.ring, pilot, radius))
  assert.equal(pilot.grounded, true)
})

test('a remote collapse never cancels flight outside the opening', (t) => {
  const block = overpass()
  const { physics } = fixture(t, [block])
  const pilot = { ...spawn(), x: 0, y: 53, z: 13, vz: 8, speed: 8 }
  physics.collide(pilot, v(0, 53, 12))
  const before = { ...pilot }
  for (let i = 0; i < 24 && block.hp; i++) physics.projectile(v(0, 53, 30), v(0, 1, 0), 12)
  assert.equal(block.hp, 0)
  assert.deepEqual(pilot, before)
})

test('both pods reach a locked wall during a slow frame and stop after one impact each', (t) => {
  const { scene, camera, saves, physics } = fixture(t, [building(30)])
  const jets = shoulderJets(scene)
  const rig = new T.Group()
  rig.position.copy(camera.position)
  for (const side of ['L', 'R']) {
    const pod = new T.Bone()
    pod.name = 'Launcher_' + side
    pod.position.x = side === 'L' ? 0.25 : -0.25
    rig.add(pod)
  }
  assert.ok(jets.launch(rig, physics.aim(camera)))
  jets.tick(1.8, physics.projectile)
  assert.equal(saves.length, 2)
  assert.equal(saves[1][0][1].length, 2)
  for (const hit of saves[1][0][1])
    assert.ok(v(hit.x, hit.y, hit.z).distanceTo(v(0, 53, 20)) < 1e-6)
})

test('a protected panel ahead of a building stops jets and the existing scanner names it', (t) => {
  const block = building(30)
  const { physics, camera, saves } = fixture(t, [block], true)
  assert.ok(physics.aim(camera).distanceTo(v(0, 53, 8)) < 1e-6)
  assert.equal(physics.use(camera, 2), 'Transit canopy • 8 m')
  assert.equal(physics.use(camera, 0), 'Transit canopy • Protected')
  assert.equal(physics.projectile(camera.position, v(0, 0, 1), 7.999), false)
  assert.equal(physics.projectile(camera.position, v(0, 0, 1), 8), true)
  assert.equal(physics.projectile(camera.position, v(0, 0, 1), 80), true)
  assert.equal(block.hp, 3)
  assert.equal(saves.length, 0)
})

test('aim respects terrain and water, including an uphill crossing with two clear endpoints', (t) => {
  const { physics, camera, saves } = fixture(t)
  // Eastward segment crosses a surveyed rise southeast of the Needle.
  const from = v(0, 43, 10),
    to = v(40, 43, 10)
  assert.ok(from.y > terrainHeight(from.x, from.z) && to.y > terrainHeight(to.x, to.z))
  assert.equal(physics.projectile(from, v(1, 0, 0), 40), true)
  camera.position.copy(from)
  camera.lookAt(to)
  const hill = physics.aim(camera)
  assert.ok(hill.x > 0 && hill.x < 40)
  assert.ok(Math.abs(hill.y - terrainHeight(hill.x, hill.z)) < 1e-5)
  camera.position.set(-1330, 36, 840)
  camera.rotation.x = -Math.PI / 2
  camera.rotation.y = 0
  camera.rotation.z = 0
  assert.ok(physics.aim(camera).distanceTo(v(-1330, 0, 840)) < 1e-5)
  assert.equal(physics.projectile(camera.position, v(0, -1, 0), 35.99), false)
  assert.equal(physics.projectile(camera.position, v(0, -1, 0), 36), true)
  camera.rotation.x = Math.PI / 2
  assert.ok(physics.aim(camera).distanceTo(v(-1330, 256, 840)) < 1e-5)
  assert.equal(saves.length, 0)
})

test('beam ends at the first hit, opens a cooling breach, then collapses it on full charge', (t) => {
  const near = building(30),
    far = building(80)
  const { physics, scene, camera, saves } = fixture(t, [far, near])
  const end = v(0, 0, 0)
  const strike = (power) => physics.breach(camera.position, v(0, 0, 8), power, end)
  assert.match(strike(0.64), /intact/)
  assert.ok(end.distanceTo(v(0, 53, 20)) < 1e-6)
  assert.equal(far.hp, 3)
  assert.ok(near.hp > 0 && near.hp < 3)
  const shell = scene.getObjectByName('Fractured exterior')
  const geometry = shell.geometry
  const vertices = geometry.getAttribute('position')
  const original = vertices.array.slice()
  assert.ok(shell.material[3].color.r > 1)
  physics.tick(0.75, camera)
  assert.ok(shell.material[3].color.r < 2)
  assert.ok(vertices.array.every(Number.isFinite))
  assert.ok(vertices.array.some((p, i) => i % 3 === 1 && p < original[i] - 0.09))
  geometry.computeBoundingBox()
  assert.equal(geometry.boundingBox.max.y, near.base + near.h)
  assert.equal(saves[0][0][1][0].charge, 0.64)
  const cast = new T.Raycaster(camera.position, v(0, 0, 1)).intersectObject(shell, false)[0]
  assert.ok(cast.distance > 20.3)
  assert.match(strike(1), /Collapse/)
  assert.ok(end.distanceTo(cast.point) < 1e-6)
  assert.equal(near.hp, 0)
  assert.equal(far.hp, 3)
  const stack = scene.getObjectByName('Fractured exterior')
  physics.tick(0.5, camera)
  stack.geometry.computeBoundingBox()
  assert.ok(stack.geometry.boundingBox.max.y < near.base + near.h)
  physics.tick(4, camera)
  stack.geometry.computeBoundingBox()
  assert.ok(stack.geometry.boundingBox.max.y < near.base + 7)
  physics.reset()
  assert.equal(near.hp, 3)
  assert.equal(scene.getObjectByName('Fractured exterior'), undefined)
  assert.deepEqual(saves.at(-1), [])
})

test('beam respects protected surfaces, passage soffits, terrain, water and the maximum range', (t) => {
  const block = building(30)
  const { physics, saves, camera } = fixture(t, [block], true)
  const end = v(0, 0, 0)
  assert.match(physics.breach(camera.position, v(0, 0, 1), 1, end), /Protected/)
  assert.equal(end.z, 8)
  assert.equal(block.hp, 3)
  physics.breach(v(-1330, 30, 840), v(0, -1, 0), 1, end)
  assert.ok(Math.abs(end.y) < 1e-5)
  physics.breach(v(0, 90, 0), v(0, -1, 0), 1, end)
  assert.ok(Math.abs(end.y - terrainHeight(0, 0)) < 1e-5)
  physics.breach(camera.position, v(0, 2, 0), 1, end)
  assert.equal(end.y, camera.position.y + 1800)
  assert.equal(saves.length, 0)
  const open = fixture(t, [overpass()])
  open.physics.breach(v(0, 53, 30), v(0, 1, 0), 0.4, end)
  assert.equal(end.y, 65)
  assert.equal(open.physics.cameraDistance(v(0, 53, 0), v(0, 53, 48)), 48)
})

test('saved partial breaches restore cold and stable without replaying the blast', (t) => {
  const start = fixture(t, [building(30)])
  const wall = building(30)
  const end = v(0, 0, 0)
  start.physics.breach(start.camera.position, v(0, 0, 1), 0.7, end)
  start.physics.tick(3, start.camera)
  const saved = JSON.stringify(start.saves.at(-1))
  const restored = fixture(t, [wall], false, saved)
  const shell = restored.scene.getObjectByName('Fractured exterior')
  assert.deepEqual(
    shell.geometry.attributes.position.array,
    start.scene.getObjectByName('Fractured exterior').geometry.attributes.position.array,
  )
  assert.ok(shell.material[3].color.r < 0.1)
  assert.ok(wall.hp > 0 && wall.hp < 3)
  assert.match(restored.physics.breach(restored.camera.position, v(0, 0, 1), 1, end), /Collapse/)
  const rubble = building(30)
  const replay = fixture(t, [rubble], false, JSON.stringify(restored.saves.at(-1)))
  assert.equal(rubble.hp, 0)
  replay.physics.reset()
  assert.equal(rubble.hp, 3)
})
