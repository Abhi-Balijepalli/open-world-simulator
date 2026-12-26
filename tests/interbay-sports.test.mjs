import test from 'node:test'
import assert from 'node:assert/strict'
import { Color } from 'three'
import { northFootprints } from '../src/footprints.ts'
import { grid, terrainHeight } from '../src/world.ts'
import { interbayDetails } from '../src/interbaySports.ts'

function build(row) {
  const [height, outline] = northFootprints[row]
  const ring = outline.map(([lat, lon]) => grid(lat, lon))
  const centre = (key) => {
    const values = ring.map((p) => p[key])
    return (Math.max(...values) + Math.min(...values)) / 2
  }
  const x = centre('x'),
    z = centre('z'),
    base = terrainHeight(x, z)
  const h = height || 4.8
  const g = {
    positions: [0, 0, 0],
    uv: [0, 0],
    colors: [0, 0, 0],
    faces: Array.from({ length: 8 }, () => []),
  }
  // Never claim a changed survey or emit into an adjacent lot's range.
  assert.equal(interbayDetails(g, ring.toReversed(), x, z, base, h, base - 4), false)
  assert.equal(g.positions.length, 3)
  assert.equal(interbayDetails(g, ring, x, z, base, h, base - 4), true)
  assert.equal(g.positions.length, g.colors.length)
  assert.equal(g.positions.length * 2, g.uv.length * 3)
  assert.ok(g.positions.every(Number.isFinite))
  assert.ok(g.faces[5].length && g.faces[6].length)
  assert.ok(g.faces.flat().every((i) => i >= 1 && i < g.positions.length / 3))
  assert.ok(g.faces.flat().length / 3 < 14500)
  const byFinish = (hex) => {
    const c = new Color(hex)
    const levels = new Map()
    for (let i = 3; i < g.colors.length; i += 3) {
      if (c.r !== g.colors[i] || c.g !== g.colors[i + 1] || c.b !== g.colors[i + 2]) continue
      const level = (g.positions[i + 1] - base).toFixed(3)
      levels.set(level, (levels.get(level) || 0) + 1)
    }
    return levels
  }
  return { byFinish, g }
}
test('Interbay Golf Center has 40 tee mats per deck across the curved range', () => {
  const { byFinish } = build(12525)
  const mats = byFinish(0x39865c)
  // Four corners at the top and bottom of every mat.
  assert.deepEqual([...mats.keys()].sort(), ['0.320', '0.390', '4.559', '4.629'])
  for (const count of mats.values()) assert.equal(count, 40 * 4)
})
test('Interbay Stadium has nine terraces across four bench sections and a separate kiosk', () => {
  const { byFinish } = build(12549)
  const benches = byFinish(0xc5c9c6)
  for (let row = 0; row < 9; row++) {
    const top = (0.9 + row * 0.329 + 0.39).toFixed(3)
    assert.ok(benches.get(top) >= 4 * 4)
  }
  const { g } = build(12548)
  assert.ok(g.faces[5].length < 1000)
})
