import test from 'node:test'
import assert from 'node:assert/strict'
import { footprints } from '../src/footprints.ts'
import { towerStyle, towerHeight, towerDetails } from '../src/towers.ts'
import { grid, terrainHeight } from '../src/world.ts'

function part([source, poly]) {
  const ring = poly.map(([lat, lon]) => grid(lat, lon))
  const axis = (key) => {
    const values = ring.map((p) => p[key])
    const min = Math.min(...values),
      max = Math.max(...values)
    return [(min + max) / 2, max - min]
  }
  const [x, w] = axis('x'),
    [z, d] = axis('z')
  const h = towerHeight(x, z, source, w, d)
  return { x, z, h, ring, base: terrainHeight(x, z), source }
}

test('Rainier Square resolves the oversized parent without hiding the nested 255 m tower', () => {
  const podium = part(footprints[6358]),
    shaft = part(footprints[6362])
  assert.equal(podium.source, 259)
  assert.equal(podium.h, 10)
  assert.equal(shaft.h, 255)
  assert.equal(towerHeight(podium.x, podium.z, 259, 30, 30), 259)
})

test('only the four mapped towers produce custom, bounded district geometry', () => {
  const ids = []
  for (const [i, row] of footprints.entries()) {
    const { ring, x, z, h, base } = part(row)
    const style = towerStyle(x, z, h)
    if (style === undefined) continue
    ids.push(i)
    const g = { positions: [], colors: [], uv: [], faces: Array.from({ length: 7 }, () => []) }
    assert.ok(towerDetails(g, ring, x, z, base, h, base - 8))
    const count = g.positions.length / 3
    assert.ok(count > 0 && g.positions.every(Number.isFinite))
    assert.equal(g.colors.length, 3 * count)
    assert.equal(g.uv.length, 2 * count)
    assert.ok(g.faces.every((f) => f.length % 3 === 0 && f.every((idx) => idx >= 0 && idx < count)))
    const top = Math.max(...g.positions.filter((_, j) => j % 3 === 1)) - base
    assert.ok(Math.abs(top - h) < 4, 'height at ' + i)
  }
  assert.deepEqual(
    ids,
    [
      5045, 5758, 5764, 5765, 5769, 5775, 5920, 5921, 5922, 5923, 5924, 6340, 6341, 6342, 6343,
      6344, 6345, 6346, 6347, 6348, 6350, 6352, 6353, 6354, 6355, 6356, 6357, 6359, 6360, 6361,
      6362, 6366,
    ],
  )
})
