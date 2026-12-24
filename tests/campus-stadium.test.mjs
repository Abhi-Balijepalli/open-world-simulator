import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { campus, landmarkFootprint } from '../src/campus-sites.ts'
import { stadium } from '../src/campus-stadium.ts'
import { grid } from '../src/world.ts'
import { footprints } from '../src/footprints.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'

test('new stadium replaces the obsolete single-block outline without absorbing east parking structures', () => {
  const site = campus.stadium
  assert.equal(site.base, 27)
  for (const index of [3752, 3753, 3754]) {
    const pts = footprints[index][1].map(([lat, lon]) => grid(lat, lon))
    const center = (key) => {
      const values = pts.map((p) => p[key])
      return (Math.min(...values) + Math.max(...values)) / 2
    }
    assert.equal(landmarkFootprint(center('x'), center('z')), index === 3753)
  }
})

test('Memorial Stadium has a flyable opening, solid southern cantilever and unfinished grade', () => {
  const scene = new T.Scene()
  stadium(scene)
  const group = scene.getObjectByName(campus.stadium.name)
  const m = landmarkCollision(scene)
  const p = (x, y, z) => group.localToWorld(new T.Vector3(x, y, z))
  assert.equal(group.children.length, 3)
  assert.ok(group.children.every((o) => o.userData.campusSolid))
  assert.ok(group.children.reduce((n, o) => n + o.geometry.index.count / 3, 0) < 45000)
  assert.equal(m.sweep(p(-45, 6, 0), p(36, 6, 0)).name, '')
  const down = (x, z) => {
    const hit = m.scan(new T.Ray(p(x, 55, z), new T.Vector3(0, -1, 0)), 65)
    assert.ok(hit, 'expected roof or field at ' + [x, z])
    return 55 - hit.distance
  }
  assert.ok(Math.abs(down(0, 0) - 0.24) < 0.02)
  assert.ok(down(15, 40) < 3)
  assert.ok(down(15, 42) > 17)
  assert.ok(down(15, 55) > 17)
  assert.ok(down(80, 0) > 9)
})
