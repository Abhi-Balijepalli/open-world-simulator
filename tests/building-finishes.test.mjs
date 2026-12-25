import assert from 'node:assert/strict'
import test from 'node:test'
import { Color } from 'three'
import { ballardFront, mappedFinish, wallTint } from '../src/buildingFinishes.ts'
import { shellGeometry } from '../src/fracture.ts'
import { pitchedRoof, roofscape } from '../src/roofscape.ts'
import { footprints, northFootprints } from '../src/footprints.ts'
import inventory from '../data/masonry.json' with { type: 'json' }
import tags from '../data/facade-tags.json' with { type: 'json' }

test('aerial tint changes the roof surface without moving vents, ridges or landing contacts', () => {
  function build(slope, tint) {
    const w = slope ? 7 : 23
    const ring = [
      { x: -w, z: -4 },
      { x: -w, z: 4 },
      { x: w, z: 4 },
      { x: w, z: -4 },
    ]
    const g = {
      positions: ring.flatMap((p) => [p.x, 20, p.z]),
      uv: Array(8).fill(0),
      colors: Array(12).fill(1),
      faces: Array.from({ length: 8 }, () => []),
    }
    const fixtures = [],
      boxes = []
    if (slope) assert.ok(pitchedRoof(g, ring, 0, 0, 20, 7, 0, 0, fixtures, tint))
    else
      roofscape(g, ring, 0, 0, 20, 18, 2, 1, 1, 0, 0, (...args) => boxes.push(args), fixtures, tint)
    const { colors, ...geometry } = g
    return { colors, layout: { geometry, fixtures, boxes } }
  }
  for (const slope of [true, false]) {
    const original = build(slope)
    const tinted = build(slope, [0.5, 1, 1.5])
    assert.deepEqual(tinted.layout, original.layout)
    assert.notDeepEqual(tinted.colors, original.colors)
    assert.equal(tinted.colors[1], 2 * tinted.colors[0])
    assert.equal(tinted.colors[2], 3 * tinted.colors[0])
  }
})

test('each inventory index belongs to the correct map, with explicit exterior tags taking priority', () => {
  for (const [layer, rows] of [inventory.central, inventory.north].entries()) {
    assert.equal(new Set(rows).size, rows.length)
    for (const id of rows) {
      assert.ok([footprints, northFootprints][layer][id])
      assert.ok(mappedFinish(id, !!layer))
    }
    assert.equal(mappedFinish(-1, !!layer), undefined)
  }
  assert.equal(mappedFinish(176, true).source, 'SDCI')
  assert.ok(inventory.central.includes(490))
  assert.equal(mappedFinish(490, false).material, 'wood')
  assert.equal(mappedFinish(490, false).style, 1)
  for (const [layer, id, material, color] of tags.rows) {
    const finish = mappedFinish(id, !!layer)
    assert.equal(finish.source, 'OSM')
    assert.equal(finish.color, color)
    if (material) assert.ok(Number.isInteger(finish.style), material)
    if (finish.tint) assert.ok(finish.tint.every((v) => Number.isFinite(v) && v > 0))
  }
})

test('brick hex values round-trip in linear light while named paint uses architectural shades', () => {
  const brick = (tint) => new Color(0x755b53).multiply(new Color(...tint)).getHex()
  assert.equal(brick(mappedFinish(431, false).tint), 0x9b3636)
  assert.equal(brick(mappedFinish(68, false).tint), 0x85552e)
  assert.equal(brick(wallTint('blue', 3)), 0x41678a)
})

const front = [260.9, -6011.5, 282.4, -5922.1]
test('the six Ballard street sections tile only the intended edge in either winding', () => {
  const sections = ballardFront(...front)
  assert.equal(sections.length, 6)
  const reversed = ballardFront(...front.slice(2), ...front.slice(0, 2))
  for (const [i, s] of sections.entries()) {
    assert.equal(s.from, sections[i - 1]?.to ?? 0)
    assert.ok(s.to > s.from)
    assert.deepEqual(reversed[i], { ...s, from: 1 - s.to, to: 1 - s.from })
  }
  assert.equal(sections.at(-1).to, 1)
  assert.equal(ballardFront(...front.slice(0, 3), -5924), undefined)
})

test('a localized impact preserves undamaged wall, stucco and roof tints on the fractured mesh', () => {
  const b = {
    x: 0,
    z: 0,
    base: 18,
    h: 16,
    ring: [
      { x: -10, z: -46 },
      { x: -10, z: 46 },
      { x: 10, z: 46 },
      { x: 10, z: -46 },
    ],
    wall: { userData: { facade: { style: 3 } } },
    wallTint: [0.4, 0.5, 0.6],
    roofTint: [1.3, 1, 0.92],
    splitWall: { edge: 0, sections: ballardFront(...front) },
  }
  const g = shellGeometry(b, [{ x: 10, y: 22, z: 0, joules: 450000 }])
  const colors = g.getAttribute('color')
  function includesTint(materialIndex, tint) {
    const group = g.groups.find((group) => group.materialIndex === materialIndex)
    assert.ok(group)
    for (let j = group.start; j < group.start + group.count; j++) {
      const index = g.index.getX(j)
      if (tint.every((v, i) => Math.abs(v - colors.getComponent(index, i)) < 1e-5)) return
    }
    assert.fail('Missing original finish in material group ' + materialIndex)
  }
  includesTint(0, b.wallTint)
  includesTint(1, b.roofTint)
  for (const s of b.splitWall.sections) includesTint(s.style === 3 ? 0 : 4 + s.style, s.tint)
  g.dispose()
})
