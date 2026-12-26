import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { aquariumPlaza, aquariumTrees } from '../src/aquariumPlaza.ts'
import { onPromenade, promenade, promenadeName } from '../src/aquariumPromenade.ts'
import { aquariumWalkers } from '../src/aquariumWalkers.ts'
import { surfaceLink } from '../src/distantStreets.ts'
import { footprints } from '../src/footprints.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { streetEnvelope } from '../src/passages.ts'
import { pavementIndex } from '../src/sidewalkContact.ts'
import { sharedStreetProfiles, streetKind } from '../src/streetProfiles.ts'
import { streets, activeStreets, aquariumWalk, nearby } from '../src/streets.ts'
import { walkPose } from '../src/urbanStride.ts'
import { grid, terrainHeight, inside, land, move, sole, spawn } from '../src/world.ts'

const scene = new T.Scene()
const plaza = aquariumPlaza(scene)
const deck = plaza.getObjectByName(promenadeName)
const ground = pavementIndex(deck.geometry)
const collision = landmarkCollision(scene)
const map = sharedStreetProfiles()

test('only the former Alaskan Way branch through the Pavilion becomes promenade', () => {
  assert.equal(streets[1787], aquariumWalk)
  assert.equal(surfaceLink(aquariumWalk), false)
  assert.deepEqual(activeStreets, streets.filter((road) => road !== aquariumWalk))
  assert.equal(streetKind(map, -271.1, 1466.9), 'concrete')
  assert.equal(streetKind(map, -229.5, 1466.9), 'asphalt')
  assert.equal(streetKind(map, -215.4, 1546.7), 'asphalt')
})

test('the entire east paving edge stays outside the live Alaskan Way lanes', () => {
  assert.equal(streetKind(map, -280.97, 1365.84), 'asphalt')
  assert.equal(ground(-280.97, 1365.84, -Infinity), -Infinity)
  for (let i = 1; i < promenade.length; i++) {
    const [z, , x] = promenade[i - 1]
    const [endZ, , endX] = promenade[i]
    const count = Math.ceil(Math.hypot(endX - x, endZ - z) / 0.1)
    for (let n = 0; n <= count; n++) {
      const u = n / count
      const p = nearby(x + u * (endX - x), z + u * (endZ - z))
      assert.equal(p.name, 'ALASKAN WAY')
      assert.ok(p.clearance > 0.1)
    }
  }
})

test('Aquarium plaza is bounded and spans the old shoreline trough', () => {
  let triangles = 0
  let meshes = 0
  plaza.traverse((m) => {
    if (!m.isMesh) return
    meshes++
    const { position } = m.geometry.attributes
    const index = m.geometry.index
    assert.ok(position.array.every(Number.isFinite))
    assert.ok(index.array.every((i) => i < position.count))
    triangles += index.count / 3
  })
  assert.equal(meshes, 4)
  assert.ok(triangles <= 11500)
  for (const tree of aquariumTrees()) {
    const lift = tree.y - ground(tree.x, tree.z, -Infinity)
    assert.ok(lift > 0.33 && lift < 0.68)
  }
  const x = -286,
    z = 1488,
    y = ground(x, z, -Infinity)
  assert.ok(y > terrainHeight(x, z) + 1.2 && y < 5.1)
  const ray = new T.Raycaster(new T.Vector3(x, 10, z), new T.Vector3(0, -1, 0))
  const hit = ray.intersectObject(deck)[0]
  assert.ok(Math.abs(hit.point.y - y) < 0.005)
})

test('the grounded suit can cross paving seams and the flush metal inlays', () => {
  const floor = (x, z) => ground(x, z, terrainHeight(x, z))
  const previous = new T.Vector3()
  for (const [x, z, yaw] of [
    [-286, 1488, -1.57],
    [-271.6, 1476, 2.83],
    [-247, 1524, 1.416],
    [-265, 1495, -1.571],
  ]) {
    const p = {
      ...spawn(),
      x,
      z,
      yaw,
      y: floor(x, z) + sole,
      grounded: true,
      pitch: 0,
      vx: 0,
      vy: 0,
      vz: 0,
    }
    for (let i = 0; i < 312; i++) {
      previous.copy(p)
      move(p, 1, 0, 0, false, 1 / 120, false, false, floor)
      collision.collide(p, previous)
      assert.ok(p.grounded)
      assert.ok(Math.abs(p.y - floor(p.x, p.z) - sole) < 0.005)
    }
    assert.ok(Math.hypot(p.x - x, p.z - z) > 5.6)
  }
})

test('both directions of each Aquarium walk clear the doors, planters and benches', () => {
  const people = aquariumWalkers(4)
  assert.equal(people.length, 30)
  const lanes = new Set(people.map((p) => p.lane))
  assert.equal(lanes.size, 3)
  const supports = streetEnvelope(2435, false, footprints[2435][1][0]).passage.supports
  const rings = [...supports, ...[234, 235].map((i) => footprints[i][1].map((p) => grid(...p)))]
  for (const lane of lanes) {
    const person = people.find((p) => p.lane === lane)
    let prev
    for (let s = 0; s < 2 * lane.span; s += 0.25) {
      const p = walkPose(person, s)
      const y = ground(p.x, p.z, -Infinity)
      assert.ok(land(p.x, p.z) && onPromenade(p.x, p.z))
      assert.equal(streetKind(map, p.x, p.z), 'concrete')
      assert.ok(y >= terrainHeight(p.x, p.z))
      assert.ok(rings.every((r) => !inside(r, p)))
      if (prev !== undefined) assert.ok(Math.abs(y - prev) < 0.055)
      const contact = collision.sweep({ ...p, y: y + 2.5 }, { ...p, y: y + 0.19 }, 0.35, 0)
      assert.equal(contact.name, '')
      prev = y
    }
  }
})
