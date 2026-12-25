import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { emitter, integrate } from '../src/particles.ts'
import { debris } from '../src/debris.ts'
import { plumes } from '../src/plumes.ts'
import { inside, terrainHeight } from '../src/world.ts'

const base = terrainHeight(0, 0)
const ring = [
  { x: -10, z: -10 },
  { x: 10, z: -10 },
  { x: 10, z: 10 },
  { x: -10, z: 10 },
]
test('breaches launch outward from a finite wall or roof and respect available energy', () => {
  for (const n of [
    { x: 1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: 0, z: -1 },
  ]) {
    const { pool, emit } = emitter()
    const hit = { x: 0, y: base + 2, z: 0, joules: 450000 }
    debris(emit).breach(87, hit, 10, n, { ring, base, h: 4 })
    assert.deepEqual(
      new Set(pool.map((q) => q.kind)),
      new Set(['glass', 'panel', 'steel', 'concrete', 'dust', 'smoke', 'spark']),
    )
    let work = 0
    for (const q of pool) {
      assert.equal(q.source, 87)
      assert.ok(q.vx * n.x + q.vy * n.y + q.vz * n.z > 0)
      assert.ok(q.y <= base + 4 && q.y >= terrainHeight(q.x, q.z))
      work += 0.5 * q.mass * (q.vx * q.vx + q.vy * q.vy + q.vz * q.vz)
    }
    assert.ok(work > 0 && work <= 0.42 * hit.joules)
  }
})
test('panels fall from both windings of a footprint as dust spreads along grade', () => {
  for (const points of [ring, [...ring].reverse()]) {
    const { pool, emit } = emitter()
    const fx = debris(emit)
    const b = { base, h: 30, ring: points }
    fx.collapse(0, b, 22, 1, false)
    const panels = pool.filter((q) => q.kind === 'panel')
    assert.ok(panels.length > 0)
    for (const q of panels) {
      assert.ok(q.y > base + 19 && q.y <= base + 22)
      assert.ok(!inside(points, q))
      for (let i = 0; i < 120; i++) integrate(q, 1 / 120)
      assert.ok(!inside(points, q) && q.y < base + 20)
    }
    const dust = pool.filter((q) => q.kind === 'dust')
    for (const q of dust) {
      for (let i = 0; i < 120; i++) integrate(q, 1 / 120)
      assert.ok(q.y >= terrainHeight(q.x, q.z))
      assert.ok(!q.sleep && Math.max(Math.abs(q.x), Math.abs(q.z)) > 11)
    }
    for (let i = 0; i < 50; i++) fx.collapse(0, b, 5, 2, true)
    assert.equal(pool.length, 1800)
  }
})
test('plume geometry sorts by depth, culls near-camera dust and clears its last draw', () => {
  const { pool, emit } = emitter()
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera()
  const { order, draw, mesh } = plumes(scene, 4)
  for (const z of [-20, 0, -60, 5]) emit('dust', 0, 0, z, 1, 0)
  order.push(...pool)
  draw(camera)
  const geometry = mesh.geometry
  assert.equal(geometry.drawRange.count, 12)
  assert.equal(geometry.attributes.position.getZ(0), -60)
  assert.equal(geometry.attributes.position.getZ(4), -20)
  assert.ok(geometry.attributes.color.getW(0) < 0.5)
  assert.equal(mesh.material.depthWrite, false)
  draw(camera)
  assert.equal(mesh.visible, false)
})
