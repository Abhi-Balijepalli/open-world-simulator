import { test } from 'node:test'
import assert from 'node:assert/strict'
import { footprints } from '../src/footprints.ts'
import { grid, terrainHeight } from '../src/world.ts'
import { plazaDetails, plazaDistrict } from '../src/plaza.ts'

test('only the two plaza wings use the rotunda treatment and share indexed material ranges', () => {
  const found = []
  for (const [index, [h, locations]] of footprints.entries()) {
    const ring = locations.map((p) => grid(...p))
    const [x, z] = ['x', 'z'].map((k) => {
      const positions = ring.map((p) => p[k])
      return (Math.min(...positions) + Math.max(...positions)) / 2
    })
    const wing = plazaDistrict(x, z, h)
    if (!wing) continue
    found.push([index, wing])
    const g = { positions: [], colors: [], uv: [], faces: Array.from({ length: 7 }, () => []) }
    const base = terrainHeight(x, z)
    assert.ok(plazaDetails(g, ring, x, z, base, h, base - 4))
    const count = g.positions.length / 3
    assert.ok(g.positions.every(Number.isFinite))
    assert.equal(g.colors.length, count * 3)
    assert.equal(g.uv.length, count * 2)
    assert.equal(g.faces[0].length, ring.length * 6)
    assert.equal(g.faces[4].length, (ring.length - 2) * 3)
    assert.ok(g.faces[6].length > 0)
    const faces = g.faces.flat()
    assert.ok(faces.length < 20000 * 3 && faces.every((i) => i >= 0 && i < count))
    const ymax = Math.max(...g.positions.filter((_, i) => i % 3 === 1))
    assert.ok(ymax > base + h && ymax < base + h + 8)
  }
  assert.deepEqual(found, [
    [2195, 'rotunda'],
    [5514, 'annex'],
  ])
  assert.equal(plazaDistrict(13, 160, 53), undefined)
})
