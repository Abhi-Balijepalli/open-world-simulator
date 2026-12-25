import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { campus } from '../src/campus-sites.ts'
import { needle } from '../src/campus-needle.ts'
import { viewpoints } from '../src/viewpoints.ts'
import { monorail } from '../src/campus-transit.ts'
import { move, spawn, sole } from '../src/world.ts'
import { radius } from '../src/structure.ts'

const v = (x, y, z) => new T.Vector3(x, y, z)
function near(actual, expected, tolerance = 0.001) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} vs ${expected}`)
}

function bridge() {
  const scene = new T.Scene()
  const g = new T.Group()
  g.name = 'Station'
  g.position.set(-32, 120, 8)
  scene.add(g)
  for (const x of [-2, 2]) {
    const post = new T.Mesh(new T.BoxGeometry(0.04, 10, 0.04))
    post.position.x = x
    post.userData.campusSolid = true
    g.add(post)
  }
  const sheet = new T.Mesh(new T.PlaneGeometry(6, 6).toNonIndexed())
  sheet.rotation.x = -Math.PI / 2
  sheet.position.y = 5
  sheet.userData.campusSolid = true
  g.add(sheet)
  const lamp = new T.Mesh(new T.BoxGeometry(1, 3, 1))
  lamp.userData.campusSolid = false
  g.add(lamp)
  return landmarkCollision(scene)
}

test('continuous contacts catch thin columns, preserve slide, and let pilots and cameras through openings', () => {
  const b = bridge()
  const from = v(-32, 120, -80),
    to = v(-32, 120, 160)
  assert.equal(b.sweep(from, to).name, '')
  assert.equal(b.scan(new T.Ray(from, v(0, 0, 1)), 1800), undefined)
  from.x = to.x = -30
  const hit = b.sweep(from, to)
  assert.equal(hit.name, 'Station')
  near(from.z + (to.z - from.z) * hit.t, 8 - 0.02 - radius)
  near(hit.nz, -1)
  const camera = b.sweep(v(-30, 120, 5), v(-30, 120, 10), 0.17, 0.17)
  near(5 + camera.t * 5, 8 - 0.02 - 0.17)
  const p = { ...spawn(), x: -30, y: 120.12, z: 10, vx: 0, vy: 13, vz: 400 }
  assert.match(b.collide(p, v(-30, 120, 6)), /Station/)
  near(p.z, 8 - 0.02 - radius)
  near(p.vz, 0)
  near(p.vy, 13)
  near(p.y, 120.12)
  near(p.speed, 13)
  assert.equal(b.sweep(p, v(-30, 120, 1)).name, '')
})

test('two-sided canopy supports a landing, remains solid overhead and releases on takeoff', () => {
  const b = bridge()
  const p = { ...spawn(), x: -32, y: 124, z: 8, vy: -400 }
  b.collide(p, v(-32, 128, 8))
  near(p.y, 125 + sole)
  assert.equal(p.grounded, true)
  near(p.vy, 0)
  for (let frame = 0; frame < 90; frame++) {
    const previous = v(p.x, p.y, p.z)
    move(p, frame > 20 ? 1 : 0, 0, 0, false, 1 / 120)
    b.collide(p, previous)
    near(p.y, 125 + sole)
    assert.equal(p.grounded, true)
  }
  assert.ok(p.z > 8.6)
  const previous = v(p.x, p.y, p.z)
  move(p, 0, 0, 1, false, 1 / 120)
  b.collide(p, previous)
  assert.ok(p.y > previous.y)
  assert.equal(p.grounded, false)
  const up = { ...spawn(), x: -32, y: 127, z: 8, vy: 400 }
  b.collide(up, v(-32, 122, 8))
  near(up.y, 125 - sole)
  near(up.vy, 0)
  assert.equal(up.grounded, false)
})

test('angled triangle resolves from either side, leaves the opposite half of its bounds clear', () => {
  const scene = new T.Scene()
  const plane = new T.BufferGeometry()
  plane.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 10, 0, 10, 0, 10, 0], 3))
  const mesh = new T.Mesh(plane)
  mesh.userData.campusSolid = true
  scene.add(mesh)
  const m = landmarkCollision(scene)
  const hit = m.sweep(v(4, 2, -9), v(4, 2, 9))
  near(hit.nx, Math.SQRT1_2)
  near(hit.nz, -Math.SQRT1_2)
  near(hit.t * 18 - 9, 4 - radius * 2)
  assert.equal(m.sweep(v(8, 8, -9), v(8, 8, 9)).name, '')
  const scan = m.scan(new T.Ray(v(4, 2, 1000), v(0, 0, -1)), 999)
  near(scan.distance, 996)
  assert.equal(m.scan(new T.Ray(v(4, 2, 1000), v(0, 0, -1)), 994), undefined)
})

test('Space Needle crown, open waist, lobby and mast use production mesh geometry', () => {
  const scene = new T.Scene()
  needle(scene)
  const m = landmarkCollision(scene)
  const y = campus.needle.base
  const hit = m.scan(new T.Ray(v(0, y + 300, 0), v(0, -1, 0)), 1000)
  assert.equal(hit.name, 'Space Needle')
  near(300 - hit.distance, 184.4)
  const p = { ...spawn(), x: 0, y: y + 150, z: 0, vy: -400 }
  m.collide(p, v(0, y + 190, 0))
  near(p.y, y + 184.4 + sole)
  assert.equal(p.grounded, true)
  const cross = (x, h) => m.sweep(v(x, y + h, -40), v(x, y + h, 40))
  assert.equal(cross(12, 80).name, '')
  assert.equal(cross(12, 3).name, 'Space Needle')
  assert.equal(cross(0, 80).name, 'Space Needle')
  assert.equal(cross(12, 154).name, 'Space Needle')
})

test('the real 5th Avenue monorail beams block flight at rail height and clear the road below', (t) => {
  const previous = globalThis.document
  t.after(() => {
    globalThis.document = previous
  })
  globalThis.document = {
    createElement() {
      return {
        getContext() {
          return { fillText() {} }
        },
      }
    },
  }
  const scene = new T.Scene()
  const train = monorail(scene)
  train(25)
  const m = landmarkCollision(scene)
  const guideway = scene.getObjectByName('Monorail guideway')
  const p = (x, y) => guideway.localToWorld(v(x, y, 61))
  assert.equal(m.sweep(p(115, 39), p(139, 39)).name, '')
  assert.equal(m.sweep(p(115, 45), p(139, 45)).name, 'Monorail guideway')
  const below = m.scan(new T.Ray(p(129.45, 39), v(0, 1, 0)), 10)
  assert.equal(below.name, 'Monorail guideway')
  assert.ok(below.distance > 5 && below.distance < 6)
})

test('a nearer building wins a sweep, while an unobstructed path avoids a second building query', () => {
  const b = bridge()
  const p = { ...spawn(), x: -30, y: 120, z: 10, vz: 400 }
  b.collide(p, v(-30, 120, 6), () => ({ t: 0.1 }))
  near(p.z, 10)
  near(p.vz, 400)
  p.x = -32
  b.collide(p, v(-32, 120, 6), () => assert.fail('unexpected duplicate sweep'))
})

test('a full boost from Needle flyby clears the tower and can brake just past it', () => {
  const scene = new T.Scene()
  needle(scene)
  const m = landmarkCollision(scene)
  const p = { ...viewpoints.find((view) => view.name === 'Needle flyby').player }
  let nearest = Infinity
  for (let i = 0; i < 360; i++) {
    const previous = v(p.x, p.y, p.z)
    move(p, 1, 0, 0, true, 1 / 120, p.z >= 0)
    assert.equal(m.sweep(previous, v(p.x, p.y, p.z)).name, '')
    const distance = Math.hypot(p.x - campus.needle.x, p.z - campus.needle.z)
    nearest = Math.min(distance, nearest)
    if (distance < 40) assert.ok(p.speed > 345)
  }
  assert.ok(nearest > 25 && nearest < 40)
  assert.ok(p.y > 80 && p.z > 45 && p.z < 100)
  assert.equal(p.speed, 0)
})

test('observation deck supports walking against the raked glass and vertical departure', () => {
  const scene = new T.Scene()
  needle(scene)
  const m = landmarkCollision(scene)
  const p = { ...viewpoints.find((view) => view.name === 'Needle observation deck').player }
  const step = (forward, up = 0) => {
    const previous = v(p.x, p.y, p.z)
    move(p, forward, 0, up, false, 1 / 120)
    m.collide(p, previous)
  }
  step(0)
  const floor = campus.needle.base + 157.63 + sole
  near(p.y, floor)
  for (let i = 0; i < 180; i++) {
    step(1)
    near(p.y, floor)
    assert.equal(p.grounded, true)
  }
  assert.ok(Math.hypot(p.x, p.z) > 16.5)
  assert.ok(Math.hypot(p.x, p.z) < 17.25)
  for (let i = 0; i < 45; i++) step(0, 1)
  assert.ok(p.y > floor + 5)
  assert.equal(p.grounded, false)
})
