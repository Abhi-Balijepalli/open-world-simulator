import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { needle } from '../src/campus-needle.ts'
import { liftHeight } from '../src/needle-frame.ts'
import { campus } from '../src/campus-sites.ts'

test('Needle keeps its open waist, five finishes and geometry budget', () => {
  const scene = new T.Scene()
  needle(scene)
  const root = scene.getObjectByName(campus.needle.name)
  const staticShell = root.children.filter((o) => o.isMesh)
  assert.equal(staticShell.length, 5)
  assert.ok(staticShell.reduce((n, o) => n + o.geometry.index.count / 3, 0) <= 34648)
  const geo = scene.getObjectByName('Space Needle wash').geometry
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 70 && p.getY(i) < 84) assert.ok(Math.hypot(p.getX(i), p.getZ(i)) < 9.2)
  }
  const boxes = new T.Box3().setFromObject(root)
  assert.ok(Math.abs(boxes.max.y - campus.needle.base - 184.4) < 0.001)
})

test('the frame follows the radial survey and opens again above the waist', () => {
  const scene = new T.Scene()
  needle(scene)
  const steel = scene.getObjectByName('Space Needle wash')
  // The tower has one south-facing leg and two pointing northwest/northeast.
  // Shoot in local coordinates so tests are independent of the grid rotation.
  const outside = (y, offset) => {
    const ray = new T.Raycaster(new T.Vector3(offset, y, 24), new T.Vector3(0, 0, -1), 0, 22)
    return ray.intersectObject(steel, false)[0]?.point.z
  }
  for (const [h, offset, expected] of [
    [20, 2.62, 13.7],
    [60, 2.13, 9.1],
    [80, 1.95, 6.8],
    [107, 0, 4.6],
    [144, 4.35, 8.6],
  ]) {
    assert.ok(Math.abs(outside(h, offset) - expected) < 0.38, 'height ' + h)
  }
  for (const y of [47, 74, 122, 132]) assert.equal(outside(y, 0), undefined)
})

test('double-deck lifts stay on guide rails, decelerate and dwell at both ends', () => {
  const scene = new T.Scene()
  const animate = needle(scene)
  const cars = scene
    .getObjectByName(campus.needle.name)
    .children.filter((c) => c.name.includes('lift'))
  assert.equal(cars.length, 3)
  assert.equal(liftHeight(1), liftHeight(4))
  assert.equal(liftHeight(49), liftHeight(53))
  assert.ok(liftHeight(8) - liftHeight(7) < liftHeight(16) - liftHeight(15))
  let last = liftHeight(0)
  for (let i = 1; i <= 1040; i++) {
    const t = i / 10
    animate(t)
    const h = liftHeight(t)
    assert.ok(Math.abs(h - last) < 0.41)
    for (const car of cars) {
      assert.ok(Math.abs(Math.hypot(car.position.x, car.position.z) - 4.58) < 0.001)
      assert.ok(car.position.y >= 10 && car.position.y <= 145)
      assert.ok(car.children.every((o) => !o.userData.campusSolid))
    }
    last = h
  }
  assert.equal(last, liftHeight(0))
})
