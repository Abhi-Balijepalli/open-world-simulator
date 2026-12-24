import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { court } from '../src/campus-court.ts'
import { arena } from '../src/campus-halls.ts'
import { campus } from '../src/campus-sites.ts'

test('surveyed hall heights, rooftop silhouettes and four draw batches per venue', (t) => {
  const doc = globalThis.document
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillText() {} }) }) }
  t.after(() => {
    globalThis.document = doc
  })
  const scene = new T.Scene()
  const update = court(scene)
  update(1)
  arena(scene)
  scene.updateMatrixWorld(true)
  for (const site of [campus.science, campus.armory, campus.arena]) {
    const group = scene.getObjectByName(site.name)
    const physical = group.children.filter((o) => o.userData.campusSolid)
    assert.equal(group.children.length, 4)
    assert.ok(physical.every((o) => o.geometry.attributes.position.array.every(Number.isFinite)))
    const ray = new T.Raycaster()
    const roof = (x, z, expected, tolerance = 0.32) => {
      ray.set(group.localToWorld(new T.Vector3(x, 55, z)), new T.Vector3(0, -1, 0))
      const hit = ray.intersectObjects(physical)[0]
      assert.ok(hit, site.name)
      const height = hit.point.y - site.base
      assert.ok(
        Math.abs(height - expected) < tolerance,
        site.name + ' at ' + [x, z] + ' got ' + height,
      )
    }
    if (site === campus.science) {
      roof(-51, -36, 16.3)
      roof(29, -36, 16.5)
      roof(-65, 5, 10.4)
      roof(42, 13, 10.4)
      roof(-30, 40, 15.9)
      roof(69.28, -43.86, 15.9)
      roof(82, -66, 8.5)
    }
    if (site === campus.armory) {
      roof(0, 5, 22.6)
      roof(20, 5, 18.3)
      roof(-20, 5, 18.3)
    }
    if (site === campus.arena) {
      roof(34, 72, 7.8)
      roof(0, 73, 7.6)
    }
  }
})
