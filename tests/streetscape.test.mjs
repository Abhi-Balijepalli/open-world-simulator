import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import names from '../data/storefront-names.json' with { type: 'json' }
import context from '../data/building-context.json' with { type: 'json' }
import { footprints, northFootprints, southFootprints } from '../src/footprints.ts'
import { margin, districtName } from '../src/flightArea.ts'
import { grid } from '../src/bathymetry.ts'
import {
  buildingContext,
  estimatedStyle,
  floorCount,
  estimatedTint,
} from '../src/buildingContext.ts'
import { businesses, businessesAt, shopForBay, shopFronts } from '../src/businesses.ts'
import { matches, searchKey } from '../src/directory.ts'
import { resolveStreetName } from '../src/local.ts'
import { glyph, legend, glassTile } from '../src/storefrontAtlas.ts'
import { marineBanks } from '../src/marineBanks.ts'
import { viewpoints } from '../src/viewpoints.ts'
import { streetFront } from '../src/storefronts.ts'

const layers = [footprints, northFootprints, southFootprints]
test('unfiltered source order preserves building attributes across all three regions', () => {
  const counts = [0, 0, 0, 0, 0]
  for (const [layer, rows] of layers.entries()) {
    assert.equal(atob(context[layer]).length, 3 * rows.length)
    assert.equal(buildingContext(-1, layer), undefined)
    assert.equal(buildingContext(rows.length, layer), undefined)
    for (const i of rows.keys()) {
      const info = buildingContext(i, layer)
      if (!info) continue
      counts[0]++
      for (const [j, v] of [info.use, info.shape, info.year, info.levels].entries())
        if (v) counts[j + 1]++
      assert.ok(!info.year || (info.year >= 1801 && info.year <= 2026))
    }
  }
  assert.deepEqual(counts, [26010, 23922, 346, 2377, 2509])
  assert.equal(buildingContext(-1, 0), undefined)
  assert.equal(businessesAt(0, -1), undefined)
})

test('floor counts avoid implausible pitch and commercial and residential estimates differ', () => {
  assert.equal(floorCount(30, 4, 10), 10)
  assert.equal(floorCount(30, 4, 20), 8)
  assert.equal(floorCount(60, 4, 3), 15)
  assert.equal(estimatedStyle({ use: 'apartments', year: 1925 }, 18, 0.4, false), 3)
  assert.equal(estimatedStyle({ use: 'garage' }, 7, 0.6, true), 2)
  assert.equal(estimatedStyle({ use: 'office' }, 82, 0.2, false), 0)
  for (const style of [0, 1, 2, 3]) {
    const colors = Array.from({ length: 40 }, (_, i) =>
      estimatedTint(style, undefined, 26, 260, 640, i / 40),
    )
    assert.ok(new Set(colors).size >= 8)
    assert.ok(colors.flat().every((c) => Number.isFinite(c) && c >= 0))
  }
})

test('Seattle business directory preserves exact node IDs and unambiguous host indices', () => {
  assert.equal(businesses.length, 2733)
  assert.equal(new Set(businesses.map((b) => b.id)).size, names.length)
  let mapped = 0
  for (const [i, [name, lat, lon, layer, row, style, id]] of names.entries()) {
    assert.deepEqual(businesses[i], { name, ...grid(lat, lon), style, id })
    assert.ok(margin(businesses[i]).distance > 0)
    if (layer < 0) {
      assert.equal(row, -1)
      continue
    }
    assert.ok(layers[layer][row])
    assert.ok(businessesAt(layer, row).includes(businesses[i]))
    mapped++
  }
  assert.equal(mapped, 2213)
})

test('shop lookup folds accents and resolves repeated brands by distance from pilot', () => {
  assert.equal(searchKey('A & Bé'), 'abe')
  const market = grid(47.6099, -122.3427)
  const cafes = matches('starbucks', market)
  assert.equal(cafes[0].shop.name, 'Starbucks')
  assert.ok(cafes[0].distance < 25)
  assert.ok(cafes.length >= 10)
  assert.equal(matches('PIKE PLACE CHOWDER', market)[0].shop.name, 'Pike Place Chowder')
  assert.equal(resolveStreetName('Second Avenue'), '2ND AVE')
  assert.equal(resolveStreetName('First Avenue South'), '1ST AVE S')
  assert.equal(districtName(market, true), 'Pike Place Market')
})

test('short corner returns can host signs and a tenant never occupies two bays', () => {
  const pts = northFootprints[18689][1].map(([a, b]) => grid(a, b))
  const list = shopFronts(businessesAt(1, 18689), pts, false, streetFront)
  const tenants = [...list.values()].flat()
  assert.equal(tenants.length, 2)
  assert.equal(new Set(tenants.map((t) => t.id)).size, 2)
  assert.ok(list.get(9)?.some((t) => t.name === 'Starbucks'))
  const center = [{ ...tenants[0], offset: 0 }]
  assert.equal(shopForBay(center, -3, 6), undefined)
  assert.equal(shopForBay(center, 3, 6), center[0])
})

test('all mapped lettering fits in the existing sign atlas and avoids the light mask', () => {
  const lastGlass = glassTile(7, true)
  const lastLegend = legend(15)
  assert.ok(legend(0)[1] >= lastGlass[1] + lastGlass[3])
  for (const char of new Set(names.map(([s]) => s.toUpperCase()).join(''))) {
    const {
      tile: [x, y, w, h],
    } = glyph(char)
    assert.ok(x >= 0 && x + w <= 2048 && y >= lastLegend[1] + lastLegend[3] && y + h <= 976)
    if (char !== ' ') assert.notDeepEqual(glyph(char), glyph(' '), char)
  }
})

test('the moving marine layer draws once, follows the coast and disappears underwater', () => {
  const scene = new T.Scene()
  const tick = marineBanks(scene)
  const fog = scene.getObjectByName('Coastal fog')
  const eye = new T.Vector3(-145, 132, -200)
  assert.ok(fog.isInstancedMesh)
  tick(10, eye, 0, 0)
  assert.ok(!fog.visible)
  tick(10, eye, 0.39, 0)
  assert.ok(fog.visible && fog.count > 0 && fog.count <= 60)
  assert.equal(fog.material.depthWrite, false)
  const matrix = fog.instanceMatrix.array.slice()
  tick(20, eye, 0.112, 1)
  assert.notDeepEqual(matrix, fog.instanceMatrix.array)
  tick(20, eye.setY(-5), 0.39, 0)
  assert.ok(!fog.visible)
})

test('new scenic starts remain inside the clear flight area', () => {
  for (const name of [
    'Pike Place Chowder',
    'Post Alley',
    'Market clock',
    'Pier 59',
    'Aquarium entrance',
    'Majestic Bay',
    'Hotel Ballard',
    'Lumen Field',
    'T-Mobile Park',
    'First Starbucks',
    'Leary Avenue',
    'Denny Way',
  ]) {
    const pose = viewpoints.find((v) => v.name === name)
    assert.ok(pose, name)
    assert.equal(margin(pose.player).haze, 0, name)
  }
})
