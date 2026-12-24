import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { campus, campusSites, landmarkFootprint } from '../src/campus-sites.ts'
import { needle } from '../src/campus-needle.ts'
import { museum, arena } from '../src/campus-halls.ts'
import { monorail } from '../src/campus-transit.ts'
import { stadium } from '../src/campus-stadium.ts'
import { court } from '../src/campus-court.ts'
import { nightLighting } from '../src/campus-kit.ts'
import { grid } from '../src/world.ts'

test('Seattle Center keeps the mapped Needle and arena control points', () => {
  assert.equal(campus.needle.x, 0)
  assert.equal(campus.needle.z, 0)
  const { x, z } = grid(47.6221, -122.354)
  assert.ok(Math.hypot(campus.arena.x - x, campus.arena.z - z) < 1)
  for (const site of campusSites) assert.ok(landmarkFootprint(site.x, site.z), site.name)
  assert.equal(landmarkFootprint(144, 227), false)
})

test('landmark elevations, solid geometry and monorail clearance through MoPOP', (t) => {
  // CPU tests use real meshes. Only the lettering and panel texture are stubbed.
  const original = globalThis.document
  globalThis.document = {
    createElement() {
      return {
        getContext() {
          return { fillText() {}, fillRect() {} }
        },
      }
    },
  }
  t.after(() => {
    globalThis.document = original
  })
  const scene = new T.Scene()
  needle(scene)
  arena(scene)
  stadium(scene)
  museum(scene)
  const ride = monorail(scene),
    spray = court(scene)
  ride(0)
  spray(0)
  scene.updateMatrixWorld(true)
  for (const site of campusSites) {
    const group = scene.getObjectByName(site.name)
    assert.ok(
      group.children.some((o) => o.userData.campusSolid),
      site.name,
    )
    const bounds = new T.Box3().setFromObject(group)
    assert.ok(Number.isFinite(bounds.max.y))
    if (site === campus.needle) assert.ok(Math.abs(bounds.max.y - 226) < 0.4)
    if (site === campus.arena) assert.ok(Math.abs(bounds.max.y - 75) < 2)
  }
  const crown = scene.getObjectByName('Space Needle interior').material
  nightLighting(1)
  assert.ok(crown.emissiveIntensity > 1)
  nightLighting(0)
  assert.equal(crown.emissiveIntensity, 0)
  const leading = scene.getObjectByName('Monorail guideway').children.find((c) => c.isGroup)
  const shells = scene.getObjectByName(campus.museum.name)
  const ray = new T.Raycaster()
  ray.far = 3.24
  for (let sample = 0; sample <= 40; sample++) {
    ride(14 + sample * 0.15)
    for (const h of [1.4, 2.7, 4.1]) {
      const a = leading.localToWorld(new T.Vector3(-1.62, h, 0))
      const b = leading.localToWorld(new T.Vector3(1.62, h, 0))
      ray.set(a, b.sub(a).normalize())
      assert.equal(ray.intersectObjects(shells.children).length, 0, 'car width at sample ' + sample)
    }
  }
})
