import assert from 'node:assert/strict'
import { test } from 'node:test'
import { footprints } from '../src/footprints.ts'
import { foundation } from '../src/foundation.ts'
import { grid, inside, terrainHeight } from '../src/world.ts'

function lot(index) {
  const [h, polygon] = footprints[index]
  const ring = polygon.map(([lat, lon]) => grid(lat, lon))
  const xs = ring.map((p) => p.x),
    zs = ring.map((p) => p.z)
  const x = (Math.min(...xs) + Math.max(...xs)) / 2
  const z = (Math.min(...zs) + Math.max(...zs)) / 2
  return { x, z, xs, zs, ring, h: h || 3.5 }
}

test('ordinary lots retain their center datum, skirt and damage key', () => {
  const { x, z, ring } = lot(236)
  const grade = terrainHeight(x, z)
  assert.deepEqual(foundation(ring, x, z, 25), {
    base: grade,
    bottom: Math.min(grade, ...ring.map((p) => terrainHeight(p.x, p.z))) - 2,
  })
})

test('steep lots clear the uphill wall and interior ridges without floating downhill', () => {
  for (const index of [236, 2468, 5750]) {
    const { x, z, xs, zs, ring, h } = lot(index)
    const { base, bottom } = foundation(ring, x, z, h)
    assert.ok(base > terrainHeight(x, z))
    let low = Infinity,
      peak = -Infinity
    function check(u, v) {
      const y = terrainHeight(u, v)
      low = Math.min(low, y)
      peak = Math.max(peak, y)
    }
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % ring.length]
      for (let j = 0; j < 500; j++)
        check(a.x + ((b.x - a.x) * j) / 500, a.z + ((b.z - a.z) * j) / 500)
    }
    const east = Math.max(...xs),
      south = Math.max(...zs)
    for (let u = Math.min(...xs); u < east; u += 0.4) {
      for (let v = Math.min(...zs); v < south; v += 0.4) {
        if (inside(ring, { x: u, z: v })) check(u, v)
      }
    }
    assert.ok(base + h - peak > 0.4 && base + h - peak < 1)
    assert.ok(low - bottom > 1.5 && low - bottom < 2.5)
  }
})
