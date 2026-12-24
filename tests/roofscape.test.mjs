import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitsRoof, roofscape } from '../src/roofscape.ts'
import { inside } from '../src/world.ts'

// A deep internal notch. A rectangle spanning its mouth can have all four
// corners and even its center inside while still crossing the facade.
const block = [
  [0, 0],
  [60, 0],
  [60, 40],
  [21, 40],
  [21, 14],
  [16, 14],
  [16, 40],
  [0, 40],
].map(([x, z]) => ({ x, z }))

test('roof equipment clears facades, narrow notches and building corners', () => {
  assert.equal(fitsRoof(block, { x: 32, z: 24, w: 10, d: 5 }), true)
  assert.equal(fitsRoof(block, { x: 32, z: 24, w: 41, d: 5 }), false)
  assert.equal(fitsRoof(block, { x: 19, z: 24, w: 2, d: 3 }), false)
  assert.equal(fitsRoof(block, { x: 2, z: 11, w: 3, d: 6 }), false)
  assert.equal(fitsRoof([...block].reverse(), { x: 2, z: 11, w: 3, d: 6 }, 0.1), true)
})

test('rotated roof fixtures stay on the host building and reuse district materials', () => {
  const ux = Math.cos(0.71),
    uz = Math.sin(0.71)
  const x = 72,
    z = -39
  const outline = block.map((p) => ({
    x: x + ux * (p.x - 30) - uz * (p.z - 20),
    z: z + uz * (p.x - 30) + ux * (p.z - 20),
  }))
  for (let seed = 0; seed < 70; seed++) {
    const g = {
      positions: [1, 2, 3, ...outline.flatMap((p) => [p.x, 100, p.z])],
      colors: [1, 2, 3, ...outline.flatMap(() => [1, 1, 1])],
      uv: [1, 2, ...outline.flatMap(() => [0, 0])],
      faces: [[], [], [], [], [], [], []],
    }
    let boxes = 0
    function solid(cx, y, cz, w, h, d) {
      boxes++
      assert.ok(y - h / 2 >= 100)
      for (const a of [-w / 2, w / 2])
        for (const b of [-d / 2, d / 2])
          assert.ok(inside(outline, { x: cx + a * ux - b * uz, z: cz + a * uz + b * ux }))
    }
    roofscape(g, outline, x, z, 100, seed % 2 ? 16 : 62, seed % 4, seed, ux, uz, 1, solid)
    assert.ok(boxes > 0)
    assert.deepEqual(g.colors.slice(0, 3), [1, 2, 3])
    assert.deepEqual(g.uv.slice(0, 2), [1, 2])
    assert.equal(g.uv.length / 2, g.positions.length / 3)
    assert.equal(g.colors.length, g.positions.length)
    assert.ok(g.colors.every(Number.isFinite) && g.uv.every(Number.isFinite))
    for (let i = 3; i < g.positions.length; i += 3) {
      if (i < (outline.length + 1) * 3) continue
      assert.ok(inside(outline, { x: g.positions[i], z: g.positions[i + 2] }))
    }
    const triangles = (g.faces[4].length + g.faces[5].length) / 3
    assert.ok(triangles + boxes * 10 < 600)
    assert.equal(g.faces.flat().length, triangles * 3)
    for (const vertex of g.faces.flat())
      assert.ok(vertex > outline.length && vertex < g.positions.length / 3)
  }
})
