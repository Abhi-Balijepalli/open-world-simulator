import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Color } from 'three'
import { footprints, northFootprints } from '../src/footprints.ts'
import { roofColor } from '../src/roofColors.ts'
import table from '../data/roof-colors.json' with { type: 'json' }

test('roof tint bytes follow unfiltered source rows, including omitted readings', () => {
  assert.ok(table.rgb.length <= 255)
  for (const [north, source, layer, sampled] of [
    [false, footprints, table.core, 3938],
    [true, northFootprints, table.north, 11030],
  ]) {
    const codes = atob(layer)
    assert.equal(codes.length, source.length)
    let hits = 0
    for (let i = 0; i < source.length; i++) {
      const code = codes.charCodeAt(i)
      const tint = roofColor(i, north)
      if (!code) {
        assert.equal(tint, undefined)
        continue
      }
      hits++
      assert.ok(code <= table.rgb.length)
      assert.equal(tint, roofColor(i, north))
      // Multiplication by the unmodified seam map base recovers the
      // sampled sRGB, including roofs brighter than the grey membrane.
      const rgb = new Color(0x898b8a).multiply(new Color(...tint))
      assert.equal(rgb.getHex(), table.rgb[code - 1])
    }
    assert.equal(hits, sampled)
    for (const index of [-1, source.length, 0.5, NaN, Infinity]) {
      assert.equal(roofColor(index, north), undefined)
    }
  }
})

test('campus, downtown and northern controls stay within the palette error of the raw NAIP medians', () => {
  const controls = [
    [false, 5309, [47.617276, -122.350198], [101, 109, 100]],
    [false, 2199, [47.611523, -122.344898], [179, 179, 172]],
    [false, 4153, [47.629526, -122.345075], [179, 132, 104]],
    [true, 11484, [47.662425, -122.387652], [224, 219, 211]],
    [true, 23869, [47.659513, -122.349892], [164, 91, 98]],
  ]
  for (const [north, i, anchor, raw] of controls) {
    assert.deepEqual((north ? northFootprints : footprints)[i][1][0], anchor)
    const swatch = new Color(0x898b8a).multiply(new Color(...roofColor(i, north))).getHex()
    const delta = raw.map((v, c) => v - ((swatch >>> (16 - 8 * c)) & 255))
    assert.ok(Math.hypot(...delta) <= 9)
  }
  assert.ok(roofColor(0, false))
  assert.equal(roofColor(0, true), undefined)
  assert.equal(roofColor(2081, false), undefined)
})
