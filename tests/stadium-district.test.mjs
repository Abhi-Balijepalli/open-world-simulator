import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { stadiumDistrict, stadiumDetail } from '../src/stadiumDistrict.ts'
import { stadiumFootprint } from '../src/sodo.ts'
import { grid, terrainHeight } from '../src/world.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { footprints } from '../src/footprints.ts'
import { margin } from '../src/flightArea.ts'

const scene = new T.Scene()
stadiumDistrict(scene)
const shell = landmarkCollision(scene)
const lumen = scene.getObjectByName('Lumen Field')
const park = scene.getObjectByName('T-Mobile Park')
const point = (venue, x, y, z) => venue.localToWorld(new T.Vector3(x, y, z))

test('stadium shell replaces the old blocks and leaves Occidental Avenue clear', () => {
  for (const i of [56, 57, 4907, 4920, 5979, 5980, 34, 5293]) {
    const points = footprints[i][1].map(([lat, lon]) => grid(lat, lon))
    const center = (key) => {
      const values = points.map((p) => p[key])
      return (Math.min(...values) + Math.max(...values)) / 2
    }
    assert.equal(stadiumFootprint(center('x'), center('z')), i !== 34 && i !== 5293, 'row ' + i)
  }
  for (const [venue, lat, lon] of [
    [lumen, 47.59515, -122.33163],
    [park, 47.5914, -122.33245],
  ]) {
    const p = grid(lat, lon)
    assert.ok(Math.hypot(p.x - venue.position.x, p.z - venue.position.z) < 0.1)
    assert.ok(stadiumFootprint(p.x, p.z))
    assert.ok(margin(p).distance > 125)
  }
})

test('the open bowls support landings and allow low passes under both roof systems', () => {
  for (const [venue, ground] of [
    [lumen, 5.76],
    [park, 5.97],
  ]) {
    const at = (x, y, z) => point(venue, x, y, z)
    const hit = shell.sweep(at(0, 142, 0), at(0, -10, 0))
    assert.equal(hit.name, venue.name)
    assert.ok(hit.ny > 0.999)
    assert.ok(Math.abs(142 - 152 * hit.t - (ground + 1.02)) < 0.02)
    assert.equal(shell.sweep(at(-28, 9, 20), at(28, 9, -20)).name, '')
    assert.equal(shell.sweep(at(-126, 112, -4), at(109, 112, 41)).name, '')
    for (let x = -35; x <= 35; x += 5)
      for (let z = -55; z <= 40; z += 5) {
        const p = at(x, ground, z)
        assert.ok(ground > terrainHeight(p.x, p.z))
      }
  }
})

test('arches, roof sheets, north clock, event hall and rail canopy match LiDAR sections', () => {
  const above = (venue, x, z, y, tolerance = 1.8) => {
    const hit = shell.scan(new T.Ray(point(venue, x, 120, z), new T.Vector3(0, -1, 0)), 140)
    assert.equal(hit?.name, venue.name)
    assert.ok(
      Math.abs(120 - hit.distance - y) < tolerance,
      `${venue.name} ${[x, z]} ${120 - hit.distance}`,
    )
  }
  for (const side of [-1, 1]) {
    above(lumen, side * 60.5, 0, 85)
    above(lumen, side * 90, 0, 62)
    above(lumen, side * 90, 70, 55)
  }
  above(lumen, 0, -110, 69)
  above(lumen, -34, 180, 21)
  above(lumen, 44, 234, 26)
  above(park, 106.5, 6.5, 81)
  above(park, 110, 0, 71)
  above(park, -92, 10, 43)
  above(park, -34, 31, 5.97)
})

test('detail culling drops repeated steel and seats without changing the contacts', () => {
  const detail = stadiumDetail(scene)
  assert.equal(scene.children.length, 2)
  detail(point(park, 0, 80, 0), 2100, 320)
  for (const venue of [lumen, park]) {
    assert.ok(venue.visible && venue.children.length <= 8)
    assert.ok(venue.children.some((m) => m.userData.stadiumDetail && m.visible))
    for (const m of venue.children) {
      const g = m.geometry
      assert.ok(g.index && Number.isFinite(g.boundingSphere.radius))
      assert.equal(g.getAttribute('position').count, g.getAttribute('color').count)
      assert.ok(!m.userData.stadiumDetail || !m.userData.campusSolid)
    }
    assert.ok(venue.children.reduce((n, m) => n + m.geometry.index.count / 3, 0) < 50000)
  }
  detail(point(lumen, 0, 900, 0), 2100, 320)
  assert.ok(lumen.visible && lumen.children.some((m) => !m.visible))
  detail(point(lumen, 0, 0, -3500), 2100, 320)
  assert.ok(!lumen.visible && !park.visible)
  for (const venue of [lumen, park])
    assert.equal(shell.sweep(point(venue, 0, 90, 0), point(venue, 0, 1, 0)).name, venue.name)
})
