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

test('the 8th & Howell parent leaves the narrower 152 m and 160 m hotel parts exposed', () => {
  const b = part(footprints[5907])
  assert.equal(b.h, 38)
  assert.equal(towerHeight(b.x, b.z, 158, 35, 60), 158)
  assert.equal(part(footprints[6207]).h, 160)
  assert.equal(part(footprints[6208]).h, 152)
})

test('F5 roof falls southeast and Municipal Tower vault arches above the eaves', () => {
  function profile(index) {
    const { ring, x, z, h, base } = part(footprints[index])
    const g = { positions: [], colors: [], uv: [], faces: Array.from({ length: 7 }, () => []) }
    towerDetails(g, ring, x, z, base, h, base - 8)
    return (filter) => {
      let top = -Infinity
      for (let i = 0; i < g.positions.length; i += 3) {
        if (filter(g.positions[i] - x, g.positions[i + 2] - z))
          top = Math.max(top, g.positions[i + 1] - base)
      }
      assert.ok(Number.isFinite(top))
      return top
    }
  }
  const f5 = profile(5780),
    vault = profile(5762)
  const fall = f5((x, z) => x < -15 && z < -15) - f5((x, z) => x > 15 && z > 15)
  assert.ok(fall > 18 && fall < 24)
  const eaves = vault((_, z) => Math.abs(z) > 19)
  const deck = vault((x, z) => Math.abs(x) < 10 && Math.abs(z) < 4)
  assert.ok(eaves > 180 && eaves < 194)
  assert.ok(deck > 205 && deck < 210)
})

test('only the ten mapped towers produce custom, bounded district geometry', () => {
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
    assert.ok(g.uv.every(Number.isFinite) && g.colors.every(Number.isFinite))
    assert.ok(g.faces.every((f) => f.length % 3 === 0 && f.every((idx) => idx >= 0 && idx < count)))
    const top = Math.max(...g.positions.filter((_, j) => j % 3 === 1)) - base
    assert.ok(Math.abs(top - h) < 4, 'height at ' + i)
  }
  assert.deepEqual(
    ids,
    [
      4917, 5045, 5758, 5762, 5764, 5765, 5769, 5775, 5780, 5889, 5890, 5920, 5921, 5922, 5923,
      5924, 5959, 5960, 6075, 6076, 6077, 6130, 6207, 6208, 6243, 6244, 6246, 6338, 6339, 6340,
      6341, 6342, 6343, 6344, 6345, 6346, 6347, 6348, 6350, 6352, 6353, 6354, 6355, 6356, 6357,
      6359, 6360, 6361, 6362, 6366,
    ],
  )
})
