import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { footprints } from '../src/footprints.ts'
import { foundation } from '../src/foundation.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { grainTerminal, smithCove } from '../src/smithCove.ts'
import { grid, inside, land } from '../src/world.ts'

test('grain bins, headhouse and distribution gallery use one damage span and bounded fixtures', () => {
  const polygon = footprints[4500][1]
  assert.deepEqual(polygon[1], [47.626612, -122.371876])
  const ring = polygon.map((p) => grid(...p))
  const h = 130 * 0.3048
  const { base, bottom } = foundation(ring, -1095.25, -1357.34, h)
  const g = {
    positions: [1, 2, 3],
    uv: [0, 0],
    colors: [1, 1, 1],
    faces: Array.from({ length: 8 }, () => []),
  }
  const fixtures = []
  grainTerminal(g, ring, base, h, bottom, fixtures)
  assert.equal(fixtures.length, 2)
  assert.equal(g.colors.length, g.positions.length)
  assert.equal(g.uv.length * 3, g.positions.length * 2)
  assert.ok([g.positions, g.colors, g.uv].every((a) => a.every(Number.isFinite)))
  for (const group of g.faces) {
    assert.equal(group.length % 3, 0)
    assert.ok(group.every((v) => v > 0 && v < g.positions.length / 3))
  }
  assert.ok(g.faces[4].length > 68 * 16 * 2 * 3)
  assert.ok(g.faces[5].length > 0)
  assert.ok(g.faces.flat().length < 12500 * 3)
  const heights = g.positions.filter((_, i) => i > 2 && i % 3 === 1)
  assert.ok(Math.abs(Math.min(...heights) - bottom) < 1e-4)
  assert.ok(Math.abs(Math.max(...heights) - 232 * 0.3048) < 1e-4)
  for (const f of fixtures) {
    assert.ok(f.ring.every((p) => inside(ring, p)))
    assert.ok(f.base >= base + h && f.h > 0)
  }
})

test('moored ships, Pier 90 and loaders stay solid and the two navigation channels stay open', () => {
  const scene = new Scene(),
    root = smithCove(scene)
  const world = (x, y, z) => root.localToWorld(new Vector3(x, y, z))
  const far = new Vector3(2500, 200, 1000)
  root.userData.updateTerrain(far, 3)
  const collision = landmarkCollision(scene)
  const hit = (x, z) => collision.sweep(world(x, 100, z), world(x, -1, z)).name
  for (const [x, z, name] of [
    [450, 803, 'Smith Cove cruise liner'],
    [700, 594, 'Pier 90'],
    [679, 663, 'West trawler'],
    [800, 583, 'East trawler'],
    [1475, 1260, 'Terminal 86 grain pier'],
    [1453, 1282, 'Grain carrier'],
    [660, 760, ''],
    [850, 700, ''],
  ]) {
    const p = world(x, 0, z)
    assert.equal(land(p.x, p.z), false)
    assert.equal(hit(x, z), name)
  }
  let draws = 0,
    triangles = 0,
    solid = 0
  root.traverse((o) => {
    if (!o.isMesh) return
    const a = o.geometry
    assert.ok(a.attributes.position.array.every(Number.isFinite))
    assert.ok(a.attributes.normal.array.every(Number.isFinite))
    assert.equal(a.attributes.color.count, a.attributes.position.count)
    assert.equal(o.parent.visible, !!o.userData.campusSolid)
    draws++
    triangles += a.index.count / 3
    if (o.userData.campusSolid) solid += a.index.count / 3
  })
  assert.ok(draws <= 24 && triangles < 40000 && solid < 6000)
  root.userData.updateTerrain(world(451, 75, 803), 0)
  assert.ok(
    root.children.filter((o) => o.name === 'Smith Cove cruise liner').every((o) => o.visible),
  )
  assert.ok(root.children.some((o) => o.name === 'Grain carrier' && !o.visible))
})
