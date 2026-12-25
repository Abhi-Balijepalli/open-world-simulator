import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pitchedRoof, roofscape } from '../src/roofscape.ts'
import { inside, grid } from '../src/world.ts'
import { collisionGrid } from '../src/structure.ts'

function batch() {
  return { positions: [], uv: [], colors: [], faces: Array.from({ length: 8 }, () => []) }
}

const house = [
  [-7, -4],
  [-7, 4],
  [7, 4],
  [7, 1],
  [8, 1],
  [8, -2],
  [7, -2],
  [7, -4],
].map(([u, v]) => ({ x: 4 + 0.8 * u - 0.6 * v, z: 8 + 0.6 * u + 0.8 * v }))

test('fitted slopes and caps fit stepped buildings and keep the parent buffer intact', () => {
  let gables = 0,
    hips = 0,
    chimneys = 0
  for (let n = 0; n < 100; n++) {
    const ring = n % 2 ? [...house].reverse() : house
    const g = batch(),
      fixtures = []
    g.positions.push(2, 1, 3, ...ring.flatMap((p) => [p.x, 8, p.z]))
    g.colors.push(1, 2, 3, ...ring.flatMap(() => [1, 1, 1]))
    g.uv.push(8, 9, ...ring.flatMap(() => [0, 0]))
    if (!pitchedRoof(g, ring, 4, 8, 8, 7, n * 10839, 1, fixtures)) continue
    const offset = ring.length + 1
    const vertices = g.positions.length / 3
    assert.ok(vertices <= offset + 46)
    assert.ok(g.faces.flat().length <= 46 * 3)
    assert.equal(g.faces[4].length, 18)
    assert.deepEqual(g.uv.slice(0, 2), [8, 9])
    assert.deepEqual(g.colors.slice(0, 3), [1, 2, 3])
    assert.equal(g.uv.length, vertices * 2)
    assert.equal(g.colors.length, g.positions.length)
    assert.ok([...g.uv, ...g.colors, ...g.positions].every(Number.isFinite))
    for (const i of g.faces.flat()) assert.ok(i >= offset && i < vertices)
    for (const f of fixtures) {
      assert.ok(f.h > 0 && f.h < 2.6)
      for (const p of f.ring) assert.ok(inside(ring, p))
    }
    // A pitched end projects to a triangle in plan. A gable is vertical.
    const faces = g.faces[4]
    const point = (i) => ({ x: g.positions[faces[i] * 3], z: g.positions[faces[i] * 3 + 2] })
    for (let i = 0; i < faces.length; i += 3) {
      const a = point(i),
        b = point(i + 1),
        c = point(i + 2)
      const projected = (b.z - a.z) * (c.x - a.x) - (c.z - a.z) * (b.x - a.x)
      assert.ok(projected >= -1e-7)
      if (i === 6) {
        if (projected < 1e-6) gables++
        else hips++
      }
    }
    if (fixtures.at(-1).h > 2.16) chimneys++
  }
  assert.ok(gables && hips && chimneys)
})

test('roof contacts land within 24 cm of the ridge and vanish with the parent', () => {
  const g = batch(),
    fixtures = []
  assert.ok(pitchedRoof(g, house, 4, 8, 8, 7, 0, undefined, fixtures))
  const centre = fixtures[0].ring.reduce((p, q) => ({ x: p.x + q.x / 4, z: p.z + q.z / 4 }), {
    x: 0,
    z: 0,
  })
  const roof = Math.max(...g.faces[4].map((i) => g.positions[i * 3 + 1]))
  const b = { ...centre, base: 1, h: 7, w: 23, d: 23, hp: 3, ring: house, fixtures }
  const sweep = collisionGrid([b])
  const drop = () => sweep({ ...centre, y: 13 }, { ...centre, y: 3 }, 0, 0)
  const first = drop()
  assert.equal(first.index, 0)
  assert.ok(Math.abs(13 - first.t * 10 - roof) < 0.24)
  b.fixtures = undefined
  assert.equal(drop().t, 0.5)
  b.fixtures = fixtures
  assert.deepEqual(drop(), first)
  b.hp = 0
  assert.equal(drop().index, -1)
})

test('narrow and tall shells keep the original roof untouched', () => {
  const g = batch(),
    fixtures = []
  assert.equal(pitchedRoof(g, house, 4, 8, 20, 14, 0, 0, fixtures), false)
  const strip = [
    [-9, -1],
    [-9, 1],
    [9, 1],
    [9, -1],
  ].map(([x, z]) => ({ x, z }))
  assert.equal(pitchedRoof(g, strip, 0, 0, 8, 7, 0, 0, fixtures), false)
  assert.deepEqual(g, batch())
  assert.deepEqual(fixtures, [])
})

test('stepped parapet contacts stay over the masonry frontage on NW Vernon Place', () => {
  const ring = [
    [47.6662, -122.384128],
    [47.66624, -122.384058],
    [47.666244, -122.384064],
    [47.666287, -122.383988],
    [47.666179, -122.383854],
    [47.666139, -122.383929],
    [47.666128, -122.383919],
    [47.666114, -122.383946],
    [47.666117, -122.383951],
    [47.666092, -122.383999],
  ].map((p) => grid(...p))
  const g = batch(),
    fixtures = []
  roofscape(g, ring, 281.56, -5703.29, 16, 7.8, 3, 13, 1, 0, undefined, () => {}, fixtures)
  const front = fixtures.filter(
    (f) => Math.abs(Math.hypot(f.ring[1].x - f.ring[0].x, f.ring[1].z - f.ring[0].z) - 0.35) < 1e-5,
  )
  assert.ok(front.length >= 2)
  assert.ok(front[0].h < front.at(-1).h)
  for (const part of front) for (const p of part.ring) assert.ok(inside(ring, p))
})
