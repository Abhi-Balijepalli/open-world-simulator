import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { glassTile, legend } from '../src/storefrontAtlas.ts'
import { storefronts } from '../src/storefronts.ts'
import { terrainHeight } from '../src/world.ts'

test('the baked display strip covers exactly one atlas row', () => {
  const data = readFileSync(new URL('../assets/architecture/shop_interiors.webp', import.meta.url))
  assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8 ')
  const [x, y, w, h] = glassTile(7)
  assert.equal(data.readUInt16LE(26) & 0x3fff, x + w)
  assert.equal(data.readUInt16LE(28) & 0x3fff, y + h)
  assert.equal(glassTile(0, true)[1], y + h)
})

test('storefronts use business-specific interior tiles and reserve door six for homes', () => {
  const x = 70,
    z = 72
  const selections = new Set()
  for (let seed = 0; seed < 256 && selections.size < 14; seed++) {
    const g = { positions: [], colors: [], uv: [], faces: Array.from({ length: 8 }, () => []) }
    assert.ok(
      storefronts(
        g,
        x,
        z,
        Math.cos(2.824),
        Math.sin(2.824),
        14.1,
        terrainHeight(x, z) + 15,
        seed,
        4,
      ),
    )
    const has = ([u, v]) =>
      g.faces[7].some((j) => g.uv[2 * j] * 2048 === u + 3 && (1 - g.uv[2 * j + 1]) * 1024 === v + 3)
    const sign = Array.from({ length: 14 }, (_, i) => i).find((i) => has(legend(i)))
    assert.notEqual(sign, undefined)
    selections.add(sign)
    assert.equal(has(glassTile(6, true)), false)
    assert.equal(has(glassTile(6)), sign === 11)
    if (sign === 1) assert.ok(has(glassTile(1)))
    if (sign === 2) assert.ok(has(glassTile(4)))
  }
  assert.equal(selections.size, 14)
})
