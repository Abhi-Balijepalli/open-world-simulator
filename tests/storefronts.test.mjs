import { test } from 'node:test'
import assert from 'node:assert/strict'
import { storefronts, streetFront } from '../src/storefronts.ts'
import { terrainHeight } from '../src/world.ts'

const district = () => ({
  positions: [],
  colors: [],
  uv: [],
  faces: Array.from({ length: 8 }, () => []),
})

test('Broad, First and NW Market Street shop windows face the curb and share a damage range', () => {
  for (const [x, z, angle] of [
    [70, 72, 2.824],
    [-56, 1502, -Math.PI / 2],
    [426, -5957, Math.PI / 6],
  ]) {
    const ux = Math.cos(angle),
      uz = Math.sin(angle)
    const clearance = streetFront(x, z, ux, uz)
    assert.ok(clearance > 0)
    assert.equal(streetFront(x, z, -ux, -uz), undefined)
    const g = district()
    // Start after unrelated vertices, as in the existing district batch.
    g.positions.push(1, 1, 1)
    g.colors.push(1, 1, 1)
    g.uv.push(0, 0)
    const roof = terrainHeight(x, z) + 14
    assert.ok(storefronts(g, x, z, ux, uz, 14.1, roof, 92, clearance))
    assert.equal(g.colors.length, g.positions.length)
    assert.equal(g.uv.length * 3, g.positions.length * 2)
    assert.ok(g.positions.every(Number.isFinite))
    assert.ok(g.uv.every((v) => v >= 0 && v <= 1))
    assert.ok(g.faces.slice(0, 7).every((f) => f.length === 0))
    assert.ok(g.faces[7].every((i) => i >= 1 && i < g.positions.length / 3))
    let panels = 0,
      doors = 0
    for (let i = 0; i < g.faces[7].length; i += 6) {
      const [a, b, c, d, e, f] = g.faces[7].slice(i, i + 6)
      const v = g.uv[2 * a + 1]
      if (v < 0.375) continue
      assert.deepEqual([b, c, d, e, f], [a + 1, a + 2, a, a + 2, a + 3])
      const dx = g.positions[3 * b] - g.positions[3 * a],
        dz = g.positions[3 * b + 2] - g.positions[3 * a + 2]
      assert.ok(dx * ux + dz * uz > 0.65)
      assert.ok(g.positions[3 * c + 1] - g.positions[3 * a + 1] > 1.6)
      if (v < 0.6875) doors++
      panels++
    }
    assert.ok(panels >= 3 && doors >= 1)
  }
})

test('stacked 2nd Avenue building parts reserve only one street entrance', () => {
  const g = district()
  const add = (batch, x, z, width, roof) =>
    storefronts(batch, x, z, 0.05, Math.sqrt(1 - 0.05 ** 2), width, roof, Math.round(roof), 6.6)
  assert.ok(add(g, 81.93, 1933.27, 14.1, 36))
  const count = g.positions.length
  for (const part of [
    [81.96, 1933.89, 15.33, 72],
    [81.88, 1933.07, 13.69, 76],
    [81.85, 1932.21, 11.96, 187],
  ]) {
    assert.equal(add(g, ...part), false)
  }
  assert.equal(g.positions.length, count)
  assert.ok(add(g, 82.65, 1947.35, 14.1, 36))
  assert.ok(add(district(), 81.93, 1933.27, 14.1, 36))
})

test('reject the Pine Street grade separation and low eaves', () => {
  const g = district()
  assert.equal(
    storefronts(g, 790.51, 1302.42, Math.cos(-0.02), Math.sin(-0.02), 14.15, 57.15, 3, 9.17),
    false,
  )
  assert.equal(
    storefronts(g, 70, 72, -0.95, 0.312, 10, terrainHeight(70, 72) + 2.85, 1, 1.65),
    false,
  )
  assert.equal(g.positions.length, 0)
})

test('a house has a single inexpensive timber threshold and no storefront signs', () => {
  const g = district()
  assert.ok(storefronts(g, 70, 72, -0.95, 0.312, 10, terrainHeight(70, 72) + 6, 1, 1.65, 'house'))
  assert.equal(g.faces[7].length, 6)
  assert.equal(Math.floor(g.uv[0] * 8), 6)
  assert.ok(g.uv[1] >= 0.375 && g.uv[1] < 0.6875)
})
