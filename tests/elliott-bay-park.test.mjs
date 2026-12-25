import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { grid, land, terrainHeight } from '../src/world.ts'
import { paths } from '../src/streets.ts'
import { walkPose } from '../src/urbanStride.ts'
import {
  elliottBayPark,
  elliottLawn,
  elliottPaved,
  elliottTrees,
  elliottWalkers,
} from '../src/elliottBayPark.ts'

const scene = new T.Scene()
elliottBayPark(scene)
const park = scene.getObjectByName('Centennial and Myrtle Edwards parks')
const paving = scene.getObjectByName('Elliott Bay paths and gravel')

test('Elliott Bay walking and cycling surfaces track the playable DEM', () => {
  for (const p of [
    paths[10][1],
    paths[5391][1],
    paths[5398][1],
    paths[5395][1],
    { x: -988, z: -854 },
  ]) {
    assert.equal(elliottPaved(p.x, p.z), true)
    const ray = new T.Raycaster(new T.Vector3(p.x, 30, p.z), new T.Vector3(0, -1, 0))
    const [hit] = ray.intersectObject(paving)
    assert.ok(hit)
    assert.ok(Math.abs(hit.point.y - terrainHeight(p.x, p.z) - 0.024) < 0.012)
  }
  for (const mesh of [paving, scene.getObjectByName('Elliott Bay lawns')]) {
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      assert.ok(land(p.getX(i), p.getZ(i)))
      assert.ok(Number.isFinite(p.getY(i)))
    }
  }
  assert.equal(elliottPaved(0, 0), false)
})

test('shade trees and benches stay on land, with the trails open', () => {
  const trees = elliottTrees()
  assert.ok(trees.length > 20)
  assert.deepEqual(trees, elliottTrees())
  for (const [e, s] of trees) {
    const { x, z } = grid(47.6205 - s / 111200, -122.3493 + e / 75000)
    assert.ok(land(x, z) && !elliottPaved(x, z))
  }
  for (const layer of park.children.filter((m) => m.isInstancedMesh)) {
    const t = new T.Matrix4()
    for (let i = 0; i < layer.count; i++) {
      layer.getMatrixAt(i, t)
      const { x, z } = new T.Vector3().setFromMatrixPosition(t)
      assert.ok(land(x, z), layer.name + ' ' + i)
    }
  }
})

test('shoreline furniture is batched and drops first on the low quality tier', () => {
  assert.ok(park.children.length <= 6)
  const logs = scene.getObjectByName('Weathered beach logs')
  park.userData.updateTerrain(new T.Vector3(-890, 9, -453), 0)
  assert.ok(park.visible && logs.visible)
  park.userData.updateTerrain(new T.Vector3(-1400, 20, -453), 0)
  assert.ok(park.visible && !logs.visible)
  park.userData.updateTerrain(new T.Vector3(800, 60, -453), 0)
  assert.equal(park.visible, false)
})

test('two-way pedestrians stay on the walking path clear of benches, driftwood and beds', () => {
  const people = elliottWalkers(4)
  assert.ok(people.length >= 50 && people.length <= 90)
  assert.ok(people.some((p) => p.speed > 1.9))
  assert.ok(people.some((p) => p.speed < 1.5))
  assert.ok(people.every((p) => p.index >= 0 && p.index < 4))
  const props = park.children
    .filter((m) => m.isInstancedMesh && /furniture|pollinator|logs/.test(m.name))
    .flatMap((m) =>
      Array.from({ length: m.count }, (_, i) => {
        const t = new T.Matrix4()
        m.getMatrixAt(i, t)
        return new T.Vector3().setFromMatrixPosition(t)
      }),
    )
  for (const lane of new Set(people.map((p) => p.lane))) {
    const person = people.find((p) => p.lane === lane)
    const { bounds } = person
    const near = props.filter((q) => Math.hypot(q.x - bounds.x, q.z - bounds.z) < bounds.r + 2)
    let last
    for (let d = 0; d < 2 * lane.span; d += 0.5) {
      const p = walkPose(person, d)
      assert.ok(land(p.x, p.z) && elliottPaved(p.x, p.z))
      assert.equal(elliottLawn(p.x, p.z), false)
      assert.ok(Math.hypot(p.x - bounds.x, p.z - bounds.z) < bounds.r)
      const y = terrainHeight(p.x, p.z)
      if (last !== undefined) assert.ok(Math.abs(y - last) < 0.11)
      last = y
      for (const q of near) assert.ok((q.x - p.x) ** 2 + (q.z - p.z) ** 2 > 1)
    }
  }
})

test('grass stays off the path and flower beds use one close-range draw', () => {
  const plants = park.getObjectByName('Myrtle Edwards pollinator banks')
  assert.ok(plants.count >= 300 && (plants.geometry.index.count / 3) * plants.count < 50000)
  assert.ok(plants.geometry.attributes.color)
  assert.equal(elliottLawn(-886.4, -413.56), false)
  assert.ok(elliottLawn(-882, -413.56))
  park.userData.updateTerrain(new T.Vector3(-886, 6, -414), 2)
  assert.ok(plants.visible)
  park.userData.updateTerrain(new T.Vector3(-886, 250, -414), 2)
  assert.ok(!plants.visible && park.visible)
})
