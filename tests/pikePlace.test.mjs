import test from 'node:test'
import assert from 'node:assert/strict'
import { postAlleyFront } from '../src/pikePostAlley.ts'
import { businessesAt } from '../src/businesses.ts'
import { footprints } from '../src/footprints.ts'
import { pikeLots, pikePlace } from '../src/pikePlace.ts'
import { streetEnvelope } from '../src/passages.ts'
import { collisionGrid } from '../src/structure.ts'
import { foundation } from '../src/foundation.ts'
import { grid, inside, land } from '../src/world.ts'

const markets = pikeLots(footprints)
function build(row) {
  const coords = footprints[row][1]
  const h = markets.get(row).height
  const correction = streetEnvelope(row, false, coords[0])
  const ring = correction?.ring ?? coords.map(([lat, lon]) => grid(lat, lon))
  const bounds = (key) => {
    const values = ring.map((p) => p[key])
    return [Math.min(...values), Math.max(...values)]
  }
  const [left, right] = bounds('x'),
    [near, far] = bounds('z')
  const x = (left + right) / 2,
    z = (near + far) / 2
  assert.ok(land(x, z))
  const { base: grade, bottom } = foundation(ring, x, z, h)
  const passage = correction?.passage
  const base = passage ? Math.max(grade, passage.underside + 0.43 - h) : grade
  // Nonzero starting offset, as when shared with another lot.
  const g = {
    positions: [0, 0, 0],
    colors: [0, 0, 0],
    uv: [0, 0],
    faces: Array.from({ length: 8 }, () => []),
  }
  const fixtures = []
  pikePlace(g, row, ring, base, h, bottom, passage, fixtures)
  return { row, g, fixtures, x, z, w: right - left, d: far - near, ring, h, base, passage, hp: 3 }
}

test('Pike Place uses the original Seattle outlines only as an intact group', () => {
  assert.equal(markets.size, 8)
  assert.equal(pikeLots([]).size, 0)
  const altered = footprints.slice()
  altered[4851] = [3, [[47, -122], ...footprints[4851][1].slice(1)]]
  assert.equal(pikeLots(altered).size, 0)
})

test('Market trim, lettering, stalls and roof fixtures stay inside the damage and drawing budgets', () => {
  let triangles = 0
  for (const row of markets.keys()) {
    const { g, fixtures, ring } = build(row)
    assert.equal(g.positions.length, g.colors.length)
    assert.equal(2 * g.positions.length, 3 * g.uv.length)
    assert.ok([g.positions, g.colors, g.uv].every((buf) => buf.every(Number.isFinite)))
    for (const indices of g.faces) {
      assert.equal(indices.length % 3, 0)
      assert.ok(indices.every((i) => i > 0 && i < g.positions.length / 3))
      triangles += indices.length / 3
    }
    for (const mat of [4, 5, 7]) assert.ok(g.faces[mat].length)
    for (const part of fixtures) {
      assert.ok(part.h > 0)
      for (const corner of part.ring) assert.ok(inside(ring, corner))
    }
  }
  assert.ok(triangles < 46000)
})

test('Pilots can fly below the clock, strike its frame and land on the hotel', () => {
  const arcade = build(237)
  const cast = collisionGrid([arcade])
  const along = (y) => cast({ x: -88, y, z: 1475.75 }, { x: -103, y, z: 1475.75 }, 0, 0)
  const hotel = () => cast({ x: -99, y: 60, z: 1491 }, { x: -99, y: 40, z: 1491 }, 0, 0)
  const frame = along(46)
  assert.equal(frame.index, 0)
  assert.ok(Math.abs(-88 - 15 * frame.t + 102.15) < 0.05)
  assert.equal(along(50).index, -1)
  assert.ok(Math.abs(60 - 20 * hotel().t - 49.92) < 0.01)
  const street = () => cast({ x: -67, y: 38, z: 1471 }, { x: -67, y: 38, z: 1478 })
  assert.equal(street().index, -1)
  arcade.hp = 0
  assert.equal(along(46).index, -1)
  assert.equal(hotel().index, -1)
  arcade.hp = 3
  assert.equal(along(46).index, 0)
})

test('Post Alley uses the actual chowder storefront and keeps other businesses on their lot', () => {
  const ring = footprints[4441][1].map(([lat, lon]) => grid(lat, lon))
  const shops = businessesAt(0, 4441)
  const g = {
    positions: [0, 0, 0],
    colors: [0, 0, 0],
    uv: [0, 0],
    faces: Array.from({ length: 8 }, () => []),
  }
  assert.equal(postAlleyFront(g, ring, []), undefined)
  assert.equal(postAlleyFront(g, ring.slice().reverse(), shops), undefined)
  assert.equal(g.positions.length, 3)
  const front = postAlleyFront(g, ring, shops)
  assert.equal(front.edge, 3)
  assert.equal(front.other.length, shops.length - 2)
  assert.ok(!front.other.some((t) => t.id === 2397497113 || t.id === 4249290890))
  assert.ok(
    g.faces[6].some(
      (i) =>
        Math.abs(g.positions[3 * i] + 95.6) < 0.15 &&
        Math.abs(g.positions[3 * i + 2] - 1372.06) < 0.5 &&
        Math.abs(g.positions[3 * i + 1] - 40.154) < 0.16,
    ),
  )
  assert.ok([g.positions, g.colors, g.uv].every((buf) => buf.every(Number.isFinite)))
  assert.ok(g.faces.flat().length / 3 < 5000)
  assert.ok(g.faces[7].length > 0)
})
