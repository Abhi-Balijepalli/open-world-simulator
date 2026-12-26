import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { court } from '../src/campus-court.ts'
import { arena } from '../src/campus-halls.ts'
import { forecourtSlab } from '../src/campus-roofs.ts'
import { campus } from '../src/campus-sites.ts'
import { pavementIndex } from '../src/sidewalkContact.ts'
import { terrainHeight } from '../src/world.ts'

test('campus paving stays 14 cm above every terrain break, including clipped edges', () => {
  for (const [site, x, z, w, d] of [
    [campus.science, 5, -64, 80, 20],
    [campus.armory, 0, 57.7, 51, 10.2],
    [campus.arena, 0, 89.7, 99, 11.6],
  ]) {
    const p = new T.Vector3(site.x, site.base, site.z)
    const slab = forecourtSlab(p, x, z, w, d)
    const contact = pavementIndex(slab)
    const axis = new T.Vector3(0, 1, 0)
    const point = new T.Vector3()
    for (let u = x - w / 2 + 0.01; u < x + w / 2; u += 0.25) {
      for (let v = z - d / 2 + 0.01; v < z + d / 2; v += 0.25) {
        point
          .set(u, contact(u, v, -Infinity), v)
          .applyAxisAngle(axis, -Math.PI / 6)
          .add(p)
        const height = point.y - terrainHeight(point.x, point.z)
        assert.ok(Math.abs(height - 0.14) < 0.00001, site.name)
      }
    }
    assert.ok(slab.index.count / 3 < 2 * Math.ceil(w / 1.65) * Math.ceil(d / 1.65))
    slab.dispose()
  }
})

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
