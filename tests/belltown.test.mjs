import test from 'node:test'
import assert from 'node:assert/strict'
import { footprints } from '../src/footprints.ts'
import { belltownStyle, belltownHeight, belltownDetails } from '../src/belltown.ts'
import { grid, terrainHeight } from '../src/world.ts'

function measure([height, coords]) {
  const ring = coords.map(([lat, lon]) => grid(lat, lon))
  const extent = (key) => {
    const values = ring.map((p) => p[key])
    const a = Math.min(...values),
      b = Math.max(...values)
    return [(a + b) / 2, b - a]
  }
  const [x, w] = extent('x'),
    [z, d] = extent('z')
  const base = terrainHeight(x, z)
  return { ring, x, z, w, d, base, height, h: belltownHeight(x, z, height, w, d) }
}
test("McKenzie's elliptical shaft rises above the whole-site outline and below its own roof", () => {
  const lot = measure(footprints[5584])
  assert.equal(lot.height, 136)
  assert.equal(lot.h, 13)
  assert.equal(belltownHeight(lot.x, lot.z, lot.height, 30, 40), 136)
  assert.deepEqual(
    [6091, 6093, 6092].map((i) => measure(footprints[i]).h),
    [122, 129, 133],
  )
  assert.deepEqual(
    [5736, 6114, 6117].map((i) => measure(footprints[i]).h),
    [10, 10, 10],
  )
})
test('Spire, Insignia and McKenzie emit indexed geometry in their own damage ranges', () => {
  const ids = []
  const g = { positions: [], colors: [], uv: [], faces: Array.from({ length: 7 }, () => []) }
  for (const [i, row] of footprints.entries()) {
    const { ring, x, z, h, base } = measure(row)
    if (belltownStyle(x, z, h) === undefined) continue
    ids.push(i)
    const start = g.positions.length / 3
    const first = g.faces.map((f) => f.length)
    assert.ok(belltownDetails(g, ring, x, z, base, h, base - 4))
    const end = g.positions.length / 3
    assert.ok(end > start)
    for (const [slot, f] of g.faces.entries()) {
      assert.equal(f.length % 3, 0)
      assert.ok(f.slice(first[slot]).every((v) => v >= start && v < end))
    }
    const top = Math.max(...g.positions.slice(start * 3).filter((_, j) => j % 3 === 1))
    assert.ok(Math.abs(top - base - h) < 0.001)
  }
  assert.deepEqual(
    ids,
    [5584, 5734, 5735, 6091, 6092, 6093, 6112, 6113, 6115, 6116, 6120, 6121, 6384, 6385, 6386],
  )
  assert.ok(g.faces.reduce((n, f) => n + f.length / 3, 0) < 50000, 'district triangle budget')
  assert.equal(g.positions.length, g.colors.length)
  assert.equal(g.uv.length * 3, g.positions.length * 2)
  assert.ok([g.positions, g.uv, g.colors].every((a) => a.every(Number.isFinite)))
  assert.ok(g.faces[0].length && g.faces[4].length && g.faces[5].length && g.faces[6].length)
})
