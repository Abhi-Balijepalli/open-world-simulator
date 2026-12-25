import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {
  buckle,
  crush,
  failureZone,
  rubbleGeometry,
  rubbleHeight,
  shellGeometry,
} from '../src/fracture.ts'
import { emitter } from '../src/particles.ts'
import { debris } from '../src/debris.ts'

const block = {
  x: 0,
  z: 0,
  base: 50,
  h: 80,
  ring: [
    { x: -12, z: -10 },
    { x: 12, z: -10 },
    { x: 12, z: 10 },
    { x: -12, z: 10 },
  ],
}
const strike = (y, x = 12) => ({ x, y: block.base + y, z: 0, joules: 450000 })

test('a cluster fails at its own floor, tilting the free block while the lower storeys still hold', (t) => {
  const hits = [strike(52), strike(53), strike(6)]
  const { low, high } = failureZone(block, hits).interval(75)
  assert.ok(low > 40 && high < 59)
  const shell = shellGeometry(block, hits)
  t.after(() => shell.dispose())
  const pos = shell.attributes.position,
    rest = pos.array.slice()
  const fall = crush(block, shell, hits)
  const { height } = fall(1)
  let minRoof = Infinity,
    fold = 0
  for (let i = 0; i < pos.count; i++) {
    const x = rest[i * 3],
      y = rest[i * 3 + 1],
      z = rest[i * 3 + 2]
    if (y < block.base + 40) {
      assert.equal(pos.getX(i), x)
      assert.equal(pos.getY(i), y)
      assert.equal(pos.getZ(i), z)
    }
    if (y === 130) minRoof = Math.min(minRoof, pos.getY(i))
    if (y > 95 && y < 108)
      fold = Math.max(fold, Math.abs(x - pos.getX(i)), Math.abs(z - pos.getZ(i)))
  }
  assert.ok(fold > 1 && minRoof < block.base + height - 0.1)
  assert.ok(Math.abs(shell.boundingBox.max.y - block.base - height) < 1e-4)
  assert.ok(fall(8).settled)
  assert.ok(Math.abs(shell.boundingBox.max.y - block.base - rubbleHeight(block)) < 1e-4)
})

test('opposite failure locations leave distinct rubble that replays exactly from hit history', (t) => {
  const a = rubbleGeometry(block, [strike(20)]),
    b = rubbleGeometry(block, [strike(20, -12)])
  const copy = rubbleGeometry(block, [strike(20)])
  t.after(() => [a, b, copy].forEach((g) => g.dispose()))
  assert.deepEqual(a.attributes.position.array, copy.attributes.position.array)
  assert.notDeepEqual(a.attributes.color.array, b.attributes.color.array)
  assert.notDeepEqual(a.attributes.position.array, b.attributes.position.array)
})

test('large debris and dust issue from the active break, then descend with the wreckage', () => {
  const hits = [strike(52), strike(53)]
  const { pool, emit } = emitter()
  const fx = debris(emit)
  fx.collapse(42, block, 75, 1, false, hits)
  const first = pool.length
  assert.ok(pool.some((p) => p.kind === 'steel'))
  assert.ok(
    pool.filter((p) => p.kind === 'dust' || p.kind === 'panel').every((p) => p.y > 90 && p.y < 110),
  )
  fx.collapse(42, block, 10, 3.8, false, hits)
  assert.ok(pool.slice(first).every((p) => p.y < 65 && p.source === 42))
})

test('repeated partial strikes keep the moving geometry and its raycast bounds in sync', (t) => {
  const hits = [strike(52), strike(55), strike(54)]
  const g = shellGeometry(block, hits)
  t.after(() => g.dispose())
  const pt = new T.Vector3()
  for (const hit of hits) {
    const sag = buckle(block, g, hit)
    for (const age of [0.2, 0.55, Infinity]) {
      sag(age)
      for (let i = 0; i < g.attributes.position.count; i += 13) {
        pt.fromBufferAttribute(g.attributes.position, i)
        assert.ok(g.boundingBox.containsPoint(pt) && g.boundingSphere.containsPoint(pt))
      }
    }
  }
  const fall = crush(block, g, hits)
  fall(0.65)
  const sample = g.attributes.position.array.slice()
  fall(1.45)
  fall(0.65)
  assert.deepEqual(g.attributes.position.array, sample)
})

test('a strike at a corner scatters the glass within its finite wall', () => {
  const { pool, emit } = emitter()
  const hit = { ...strike(14, 7), z: 9.9 }
  debris(emit).breach(2, hit, 8, { x: 1, y: 0, z: 0 }, block)
  assert.ok(pool.length && pool.every((q) => q.x > 12 && q.z <= 10 && q.z >= -10 && q.vx > 0))
})
