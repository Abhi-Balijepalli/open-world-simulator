import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { needle } from '../src/campus-needle.ts'
import { campus } from '../src/campus-sites.ts'

test('Needle keeps its open waist, five finishes and geometry budget', () => {
  const scene = new T.Scene()
  needle(scene)
  const root = scene.getObjectByName(campus.needle.name)
  assert.equal(root.children.length, 5)
  assert.ok(root.children.reduce((n, o) => n + o.geometry.index.count / 3, 0) <= 34648)
  const geo = scene.getObjectByName('Space Needle wash').geometry
  const p = geo.attributes.position
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) > 68 && p.getY(i) < 84) assert.ok(Math.hypot(p.getX(i), p.getZ(i)) < 8.5)
  }
  const boxes = new T.Box3().setFromObject(root)
  assert.ok(Math.abs(boxes.max.y - campus.needle.base - 184.4) < 0.001)
})
