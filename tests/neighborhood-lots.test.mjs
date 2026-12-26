import test from 'node:test'
import assert from 'node:assert/strict'
import { neighborhoodLots, neighborhoodLot, shopBlock } from '../src/neighborhoodLots.ts'
import { footprints, northFootprints } from '../src/footprints.ts'
import { destinations, startingView, viewpoints } from '../src/viewpoints.ts'
import { districtName } from '../src/flightArea.ts'
import { grid, land, terrainHeight } from '../src/world.ts'

test('the three local addresses match their source rings and landmark starts', () => {
  for (const site of neighborhoodLots) {
    const [h, ring] = (site.north ? northFootprints : footprints)[site.row]
    assert.equal(h, site.h)
    assert.equal(neighborhoodLot(site.north, site.row, ring), site)
    assert.equal(neighborhoodLot(!site.north, site.row, ring), undefined)
    assert.equal(neighborhoodLot(site.north, -1, ring), undefined)
    assert.equal(neighborhoodLot(site.north, site.row, [...ring].reverse()), undefined)
    const points = ring.map(([lat, lon]) => grid(lat, lon))
    for (const key of ['x', 'z']) {
      const coords = points.map((p) => p[key])
      assert.ok(Math.abs((Math.min(...coords) + Math.max(...coords)) / 2 - site[key]) < 0.002)
    }
    if (site.name === 'Slate Apartments') continue
    const { player, target } =
      viewpoints[startingView(site.name.toLowerCase().replaceAll(' ', '-'))]
    assert.equal(destinations[target].name, site.name)
    assert.ok(player.y - terrainHeight(player.x, player.z) > 5)
    assert.ok(Math.hypot(player.x - site.x, player.z - site.z) < 65)
  }
})

test('Slate remains part of Interbay without an apartment pin or public start', () => {
  const site = neighborhoodLots.find((lot) => lot.name === 'Slate Apartments')
  assert.equal(districtName(site, land(site.x, site.z)), 'Interbay')
  assert.ok(!destinations.some((d) => d.name === site.name))
  assert.ok(!viewpoints.some((v) => v.name === site.name))
  const view = viewpoints[startingView('slate-apartments')]
  assert.equal(view.name, 'Interbay')
  assert.equal(destinations[view.target].name, 'Interbay')
})

test('commercial details are limited to retail approaches and exclude detached houses', () => {
  for (const [x, z] of [
    [169.94, -1418.7],
    [-209, -754],
    [931, -5265],
    [-371, -3804],
  ]) {
    const lat = 47.6205 - (-0.5 * x + Math.sqrt(0.75) * z) / 111182.946
    const lon = -122.3493 + (Math.sqrt(0.75) * x + 0.5 * z) / 75171.005
    assert.ok(shopBlock(x, z, lat, lon, false), 'Missing shops near ' + [lat, lon])
    assert.equal(shopBlock(x, z, lat, lon, true), false)
    assert.equal(shopBlock(x, z, 47.7, lon, false), false)
  }
})
