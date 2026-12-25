import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Color } from 'three'
import { footprints, northFootprints } from '../src/footprints.ts'
import table from '../data/facade-tags.json' with { type: 'json' }

const { source, rows } = table

test('recorded wall tags refer to the exact unfiltered footprint layers', () => {
  for (const file of ['buildings.json', 'north-buildings.json']) {
    const bytes = readFileSync(new URL('../data/' + file, import.meta.url))
    assert.equal(createHash('sha256').update(bytes).digest('hex'), source.footprints[file])
  }
  const layers = [footprints, northFootprints]
  const seen = new Set()
  for (const [layer, index, material, colour, ref] of rows) {
    const key = layer + '/' + index
    assert.ok(layers[layer]?.[index] && !seen.has(key))
    seen.add(key)
    assert.match(ref, /^[wr][1-9]\d*$/)
    assert.ok(material || colour)
    if (material) assert.match(material, /^[a-z_]+$/)
    if (colour) assert.ok(/^#[a-f0-9]{6}$/.test(colour) || Object.hasOwn(Color.NAMES, colour))
  }
})

test('the source can specify just one wall attribute and leave the other unknown', () => {
  for (const expected of [
    [0, 4934, 'brick', '', 'w41842296'],
    [0, 5921, '', '#1d1f2c', 'w418132517'],
    [0, 6077, 'glass', '#567186', 'w491467380'],
    [1, 30057, 'plaster', '', 'w37058377'],
    [1, 34763, 'wood', 'indianred', 'w232048828'],
  ]) {
    assert.deepEqual(
      rows.find(([layer, i]) => layer === expected[0] && i === expected[1]),
      expected,
    )
  }
})
