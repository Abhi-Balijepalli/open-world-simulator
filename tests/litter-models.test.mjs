import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { litterGeometry } from '../src/litterModels.ts'

for (const [kind, dimensions] of Object.entries({
  bag: [0.52, 0.62, 0.5],
  cup: [0.18, 0.1, 0.1],
  can: [0.135, 0.066, 0.066],
  carton: [0.29, 0.25, 0.31],
})) {
  test(kind + ' has a single indexed mesh, usable lighting normals and pavement contact', () => {
    const g = litterGeometry(kind)
    const { position, normal, color } = g.attributes
    assert.ok(g.index.count > 0 && g.index.count % 3 === 0 && g.index.count / 3 <= 1500)
    assert.equal(g.groups.length, 0)
    assert.equal(position.count, normal.count)
    assert.equal(position.count, color.count)
    for (const channel of color.array) assert.ok(channel >= 0 && channel <= 1)
    const center = g.boundingBox.getCenter(new T.Vector3())
    const size = g.boundingBox.getSize(new T.Vector3()).toArray()
    assert.ok(Math.abs(center.x) + Math.abs(center.z) < 1e-6)
    assert.ok(Math.abs(g.boundingBox.min.y) < 1e-6)
    size.forEach((s, i) => assert.ok(Math.abs(s / dimensions[i] - 1) < 0.1))
    const normalVector = new T.Vector3()
    const contact = []
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(normalVector.fromBufferAttribute(normal, i).length() - 1) < 1e-5)
      if (position.getY(i) < 1e-6) contact.push(position.getX(i))
    }
    // The tapered cup needs both the lid and rolled foot on the street.
    const drink = kind === 'cup' || kind === 'can'
    assert.ok(Math.max(...contact) - Math.min(...contact) > size[0] * (drink ? 0.7 : 0.5))
    const triangle = new T.Triangle()
    for (let i = 0; i < g.index.count; i += 3) {
      triangle.a.fromBufferAttribute(position, g.index.getX(i))
      triangle.b.fromBufferAttribute(position, g.index.getX(i + 1))
      triangle.c.fromBufferAttribute(position, g.index.getX(i + 2))
      assert.ok(triangle.getArea() > 1e-9)
    }
  })
}

test('the bag cinches above the shoulders and the can has a visible side dent', () => {
  function span(g, select, measure) {
    const p = g.attributes.position
    const values = []
    for (let i = 0; i < p.count; i++) {
      const vertex = new T.Vector3().fromBufferAttribute(p, i)
      if (select(vertex)) values.push(measure(vertex))
    }
    return Math.max(...values) - Math.min(...values)
  }
  const bag = litterGeometry('bag')
  const neck = span(
    bag,
    (p) => p.y > 0.48 && p.y < 0.5,
    (p) => p.x,
  )
  const shoulder = span(
    bag,
    (p) => p.y > 0.31 && p.y < 0.36,
    (p) => p.x,
  )
  assert.ok(neck > 0.04 && neck < shoulder * 0.4)
  const dent = span(
    litterGeometry('can'),
    (p) => Math.abs(p.x) < 0.02,
    (p) => Math.hypot(p.y - 0.033, p.z),
  )
  assert.ok(dent > 0.009)
})
