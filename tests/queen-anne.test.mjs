import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { queenAnne, withinTowerBase } from '../src/queenAnne.ts'
import { footprints } from '../src/footprints.ts'
import { grid, terrainHeight, inside, move, sole } from '../src/world.ts'
import { startingView, viewpoints } from '../src/viewpoints.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'

const sites = [
  ['KIRO-TV', 221.53, -1477.9, 185.3],
  ['KOMO-TV', 344, -1296.84, 171.9],
  ['KING-TV', 517.65, -1158.66, 173.7],
]

test('Queen Anne masts match the survey, registered heights and static draw budget', () => {
  const scene = new T.Scene()
  queenAnne(scene)
  let triangles = 0
  for (const [name, x, z, height] of sites) {
    const tower = scene.getObjectByName(name)
    assert.ok(Math.hypot(tower.position.x - x, tower.position.z - z) < 0.15, name)
    const ground = terrainHeight(tower.position.x, tower.position.z)
    const bounds = new T.Box3().setFromObject(tower)
    assert.ok(bounds.min.y < ground)
    assert.ok(Math.abs(bounds.max.y - ground - height) < 0.001, name)
    assert.equal(tower.children.length, 3)
    assert.ok(tower.getObjectByName(name + ' beacon').isSprite)
    for (const mesh of tower.children) {
      if (mesh.isSprite) continue
      assert.equal(mesh.userData.campusSolid, !mesh.material.isMeshBasicMaterial)
      triangles += mesh.geometry.index.count / 3
    }
  }
  assert.ok(triangles <= 15000, triangles)
})

test('fast flight and scan rays hit actual Queen Anne steelwork and clear the tips', () => {
  const scene = new T.Scene()
  queenAnne(scene)
  const { scan, sweep } = landmarkCollision(scene)
  for (const [name, , , height] of sites) {
    const { x, y, z } = scene.getObjectByName(name).position
    const across = (h) => sweep({ x, y: y + h, z: z + 40 }, { x, y: y + h, z: z - 40 })
    assert.equal(across(82).name, name)
    assert.equal(across(height + 3).name, '')
    const ray = new T.Ray(new T.Vector3(x, y + height - 2, z + 10), new T.Vector3(0, 0, -1))
    assert.equal(scan(ray, 20)?.name, name)
  }
  // The square tower's lower bay has room for the suit beside the feed lines.
  const tower = scene.getObjectByName('KING-TV')
  const point = (x, z) => tower.localToWorld(new T.Vector3(x, 7.5, z))
  assert.equal(sweep(point(0, 18), point(0, -18)).name, tower.name)
  assert.equal(sweep(point(-4.5, 18), point(-4.5, -18)).name, '')
})

test('KIRO has an open south footing and retains the equipment building beyond it', () => {
  const scene = new T.Scene()
  queenAnne(scene)
  const tower = scene.getObjectByName('KIRO-TV')
  const ring = footprints[3258][1].map(([lat, lon]) => grid(lat, lon))
  const pier = tower.localToWorld(new T.Vector3(0, 0, 15.25 / Math.sqrt(3)))
  assert.ok(withinTowerBase(pier.x, pier.z))
  assert.ok(withinTowerBase(229, -1479), 'spurious 33 m crown inside lattice')
  assert.ok(!inside(ring, pier))
  const hut = tower.localToWorld(new T.Vector3(0, 0, 18))
  assert.ok(inside(ring, hut))
  assert.ok(!withinTowerBase(hut.x, hut.z))
})

test('Queen Anne crest, Kerry Park and the Counterbalance match the 2021 lidar', () => {
  // Medians of class 2 points within 5 m, NAVD88. See docs/asset-library/queen-anne.md.
  function sample(lat, lon) {
    const { x, z } = grid(lat, lon)
    return terrainHeight(x, z)
  }
  for (const [name, lat, lon, ground] of [
    ['Roy', 47.6254523, -122.356704, 45.23],
    ['Prospect', 47.6287113, -122.3566827, 91.0],
    ['Highland', 47.629571, -122.356624, 106.04],
    ['Galer', 47.6323147, -122.3567787, 122.85],
    ['Kerry Park', 47.6294658, -122.3599, 103.83],
    ['Crest', 47.6308417, -122.3547667, 143.25],
  ]) {
    const height = sample(lat, lon)
    assert.ok(Math.abs(height - ground) < 0.5, name + ' ground ' + height)
  }
  // The steep 40 m stretch just north of Prospect has a fitted 18.2% grade.
  const rise = sample(47.6291331, -122.3566536) - sample(47.6287734, -122.3566781)
  assert.ok(Math.abs(rise / 40 - 0.182) < 0.01)
})

test('forward thrust from Prospect clears the Counterbalance and the broadcast towers', () => {
  const scene = new T.Scene()
  queenAnne(scene)
  const { sweep } = landmarkCollision(scene)
  for (const boost of [false, true]) {
    const p = { ...viewpoints[startingView('queen-anne-climb')].player }
    for (let i = 0; i < 120 * 10 && p.z > -1520; i++) {
      const from = { ...p }
      move(p, 1, 0, 0, boost, 1 / 120)
      assert.ok(!p.grounded && p.y - sole - terrainHeight(p.x, p.z) > 1.5)
      assert.equal(sweep(from, p).name, '')
    }
    assert.ok(p.z <= -1520)
  }
})
