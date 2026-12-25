import { test } from 'node:test'
import assert from 'node:assert/strict'
import { furnish, tilePixels } from '../src/roomFurniture.ts'
import { apertures, roomGLSL, roomWGSL } from '../src/windowRooms.ts'
import { bayCounts, floorPitch } from '../src/wallLayout.ts'

// Collect painted features in atlas coordinates, before the browser uploads them.
function trace(plantTiles = new Set()) {
  const tiles = new Map()
  let tile, index
  const ctx = new Proxy(
    {
      translate(x, y) {
        index = (x + 4 * y) / tilePixels
        tile = []
        tiles.set(index, tile)
      },
      ellipse() {
        plantTiles.add(index)
      },
      rect(x, y, w, h) {
        assert.deepEqual([x, y, w, h], [0, 0, tilePixels, tilePixels])
      },
      createLinearGradient() {
        return { addColorStop() {} }
      },
      createRadialGradient() {
        return { addColorStop() {} }
      },
      fillRect(x, y, w, h) {
        const match = /^rgb\((\d+),(\d+),0\)$/.exec(this.fillStyle)
        if (match) tile.push({ x, y, w, h, light: Number(match[1]), temperature: Number(match[2]) })
      },
    },
    { get: (obj, key) => obj[key] ?? (() => {}) },
  )
  furnish(ctx)
  return tiles
}

test('plants are an occasional silhouette in each of the four room types', () => {
  const plants = new Set()
  trace(plants)
  for (let row = 0; row < 4; row++) {
    const count = [...plants].filter((i) => Math.floor(i / 4) === row).length
    assert.equal(count, 1)
  }
})

test('all sixteen interior arrangements put fixtures above the sill inside the glazed area', () => {
  const tiles = trace()
  assert.deepEqual(tiles, trace())
  assert.equal(tiles.size, 16)
  assert.equal(new Set(Array.from(tiles.values(), (tile) => JSON.stringify(tile))).size, 16)
  for (const [style, [left, bottom, width, height]] of apertures.entries()) {
    const sx = (tilePixels * bayCounts[style]) / 16
    const sy = tilePixels / floorPitch(style)
    const home = style === 1 || style === 3
    for (const [i, tile] of tiles) {
      const residentialTile = i >= 8
      if (home !== residentialTile) continue
      const visible = tile.filter(
        ({ x, y, w, h }) =>
          x + w > left * sx &&
          x < (left + width) * sx &&
          y + h > tilePixels - (bottom + height) * sy &&
          y < tilePixels - bottom * sy,
      )
      assert.ok(
        visible.some((p) => p.light < 32 && p.w > 8 && p.h > 6),
        'substantial foreground silhouette in tile ' + i,
      )
    }
  }
  assert.ok(
    Array.from(tiles.values())
      .flat()
      .some((p) => p.temperature > 210),
  )
  assert.ok(
    Array.from(tiles.values())
      .flat()
      .some((p) => p.temperature < 75 && p.light > 180),
  )
})

test('both renderers sample one interior mip only inside near, visible room boxes', () => {
  for (const [shader, sample] of [
    [roomGLSL, 'textureLod'],
    [roomWGSL, 'textureSampleLevel'],
  ]) {
    assert.equal(shader.split(sample + '(').length, 2)
    const lookup = shader.indexOf(sample + '(')
    assert.ok(shader.indexOf('fwidth(st)') < shader.indexOf('if (glass'))
    assert.match(shader.slice(0, lookup), /if \(detailM<102\. && hit.z>deskDepth\) \{[^}]*$/)
    assert.ok(shader.includes('footprint/span*' + tilePixels + '.'))
    assert.ok(shader.includes('uv,log2(texels)'))
  }
  assert.doesNotMatch(roomWGSL, /textureLod|\bfloat |\bvec[234]\(/)
})
