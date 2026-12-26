import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { blades, greenery, scatter } from '../src/grassPatch.ts'
import { dryPatch } from '../src/groundFinish.ts'
import { inside, terrainHeight } from '../src/world.ts'

const eyeAt = (x, z) => new Vector3(x, terrainHeight(x, z) + 1.64, z)
const full = () => 1
const soil = () => 'ground'

test('green foliage is distinct from grey pavement, dark shadows and water', () => {
  assert.ok(greenery(58, 103, 61) > 0.9)
  for (const rgb of [
    [97, 98, 96],
    [2, 5, 3],
    [38, 65, 88],
    [171, 148, 115],
  ]) {
    assert.equal(greenery(...rgb), 0)
  }
})

test('each grass blade narrows, arches outward and lightens at the tip', () => {
  const { geometry } = blades()
  const { position, color } = geometry.attributes
  const point = (i) => new Vector3().fromBufferAttribute(position, i)
  assert.equal(geometry.index.count / 3, 30)
  for (let i = 0; i < position.count; i += 5) {
    const root = point(i).lerp(point(i + 1), 0.5)
    const bend = point(i + 2).lerp(point(i + 3), 0.5)
    const tip = point(i + 4)
    assert.equal(root.y, 0)
    assert.ok(tip.y > bend.y && bend.y > 0)
    assert.ok(color.getY(i + 4) > color.getY(i + 2) && color.getY(i + 2) > color.getY(i))
    assert.ok(point(i).distanceTo(point(i + 1)) > point(i + 2).distanceTo(point(i + 3)))
    assert.ok(
      Math.hypot(tip.x - root.x, tip.z - root.z) > 2 * Math.hypot(bend.x - root.x, bend.z - root.z),
    )
  }
})

test('seeds stay planted across camera moves and clear paving and buildings', () => {
  const eye = eyeAt(-72.7, 68.9)
  const { roots, variation } = blades()
  const ring = [
    [-73, 68],
    [-72, 68],
    [-72, 69],
    [-73, 69],
  ].map(([x, z]) => ({ x, z }))
  const house = { x: -72.5, z: 68.5, w: 1, d: 1, ring }
  const paving = (x, z) => (x < -74 ? 'asphalt' : z < 67 ? 'concrete' : 'ground')
  const sample = () => {
    const count = scatter(eye, 2, full, paving, [house], roots, variation)
    const placed = new Map()
    for (let i = 0; i < count; i++) {
      const x = roots.getX(i),
        z = roots.getZ(i)
      assert.equal(paving(x, z), 'ground')
      assert.ok(!inside(ring, { x, z }))
      const depth = terrainHeight(x, z) - roots.getY(i)
      assert.ok(depth > 0.007 && depth < 0.044)
      if (Math.hypot(x + 72.7, z - 68.9) < 1)
        placed.set(x + ',' + z, [
          roots.getW(i),
          variation.getX(i),
          variation.getY(i),
          variation.getW(i),
        ])
    }
    return placed
  }
  const first = sample()
  assert.ok(first.size > 100)
  eye.x += 0.9
  assert.deepEqual(sample(), first)
})

test('grass density scales with preset on northern terrain, no roots in the bay or tower', () => {
  const { roots, variation } = blades()
  const eye = eyeAt(-638.7, -3203.54)
  const count = (eye, q) => scatter(eye, q, full, soil, [], roots, variation)
  let previous = 0
  for (let quality = 0; quality < 4; quality++) {
    const n = count(eye, quality)
    assert.ok(n > previous && n < roots.count)
    previous = n
  }
  assert.equal(count(eyeAt(-1330, 840), 3), 0)
  assert.equal(count(eyeAt(0, 0), 3), 0)
  eye.y += 38
  assert.equal(count(eye, 3), 0)
})

test('drier lawn patches produce shorter, warmer blades at the same world coordinates', () => {
  const { roots, variation } = blades()
  const count = scatter(eyeAt(-638.7, -3203.54), 2, full, soil, [], roots, variation)
  const dry = { n: 0, tint: 0, height: 0 }
  const lush = { n: 0, tint: 0, height: 0 }
  for (let i = 0; i < count; i++) {
    const value = dryPatch(roots.getX(i), roots.getZ(i))
    assert.ok(value >= 0 && value <= 1)
    const sample = value < 0.28 ? lush : value > 0.72 ? dry : null
    if (!sample) continue
    sample.n++
    sample.tint += variation.getW(i)
    sample.height += roots.getW(i)
  }
  assert.ok(dry.n > 100 && lush.n > 100)
  assert.ok(dry.height / dry.n < lush.height / lush.n)
  assert.ok(dry.tint / dry.n > lush.tint / lush.n)
})

test('retail aprons exclude roots even when the underlying aerial imagery is green', () => {
  const eye = eyeAt(-72.7, 68.9)
  const { roots, variation } = blades()
  const pane = { x: eye.x, z: eye.z, dx: 1.6, dz: 1.2, house: false }
  const shop = { x: eye.x, z: eye.z, w: 8, d: 4, ring: [], windows: [pane], hp: 3 }
  const count = scatter(eye, 2, full, soil, [shop], roots, variation)
  assert.ok(count > 100)
  for (let i = 0; i < count; i++) {
    const x = roots.getX(i) - eye.x,
      z = roots.getZ(i) - eye.z
    const u = 0.8 * x + 0.6 * z,
      v = 0.8 * z - 0.6 * x
    assert.ok(Math.abs(u) >= 1.94 || v < -0.84 || v > 6.36)
  }
  shop.hp = 2
  assert.equal(scatter(eye, 2, full, soil, [shop], roots, variation), count)
  pane.house = true
  assert.ok(scatter(eye, 2, full, soil, [shop], roots, variation) > count)
})
