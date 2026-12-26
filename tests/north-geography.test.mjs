import assert from 'node:assert/strict'
import test from 'node:test'
import core from '../data/streets.json' with { type: 'json' }
import north from '../data/north-streets.json' with { type: 'json' }
import south from '../data/sodo-streets.json' with { type: 'json' }
import { footprints, northFootprints } from '../src/footprints.ts'
import { streetKind, sharedStreetProfiles } from '../src/streetProfiles.ts'
import { streets, nearby } from '../src/streets.ts'
import { grid, land } from '../src/world.ts'

test('north streets meet the original network at identical named endpoints without redrawing downtown', () => {
  const joins = new Set(core.flatMap(([name, , points]) => points.map((p) => name + p.join(','))))
  let matched = 0
  assert.equal(streets.length, core.length + north.length + south.length)
  for (const [name, , points] of north) {
    for (const [lat, lon] of points) {
      assert.ok(lat >= 47.622 && lat <= 47.685 && lon >= -122.41 && lon <= -122.335)
      assert.ok(lat >= 47.633 || lon <= -122.372, name)
      if ((lat === 47.633 && lon >= -122.372) || (lon === -122.372 && lat <= 47.633)) {
        assert.ok(joins.has(name + [lat, lon].join(',')), name)
        matched++
      }
    }
  }
  assert.equal(matched, 30)
})

test('Interbay and Ballard street widths, search and material agree on mid-block samples', () => {
  const table = sharedStreetProfiles()
  for (const [name, lat, lon, width] of [
    ['15TH AVE W', 47.635386, -122.376137, 23.5],
    ['W DRAVUS ST', 47.648464, -122.378187, 17.7],
    ['BALLARD AVE NW', 47.6647815, -122.3812855, 14],
    ['NW MARKET ST', 47.668678, -122.386789, 18.3],
    ['NW 65TH ST', 47.675997, -122.3579475, 7.6],
  ]) {
    const { x, z } = grid(lat, lon)
    const hit = nearby(x, z, 1)
    assert.equal(hit.name, name)
    assert.ok(Math.abs(hit.clearance + width / 2) < 0.01, name)
    assert.equal(streetKind(table, x, z), 'asphalt', name)
  }
})

test('the Ballard deck spans the channel without an asphalt duplicate on the terrain', () => {
  const table = sharedStreetProfiles()
  const bridge = north.filter(([name]) => name === 'BALLARD BR')
  assert.equal(bridge.length, 1)
  assert.deepEqual(bridge[0][2][0], [47.662351, -122.376223])
  const water = grid(47.659812, -122.376219)
  assert.equal(land(water.x, water.z), false)
  assert.equal(streetKind(table, water.x, water.z), 'ground')
  for (const [lat, lon] of [
    [47.654437, -122.376219],
    [47.662351, -122.376223],
  ]) {
    const p = grid(lat, lon)
    assert.equal(streetKind(table, p.x, p.z), 'asphalt')
  }
})

test('northern outlines keep the original indices intact and include surveyed roofs in both districts', () => {
  assert.equal(footprints.length, 6540)
  assert.equal(northFootprints.length, 34818)
  let unresolved = 0,
    ballard = 0,
    interbay = 0
  for (const [height, ring] of northFootprints) {
    assert.ok(height >= 0 && height <= 170)
    assert.ok(ring.length >= 3)
    if (!height) {
      unresolved++
      continue
    }
    const [lat, lon] = ring[0]
    if (lat > 47.661 && lat < 47.68 && lon < -122.37) ballard++
    if (lat > 47.631 && lat < 47.654 && lon > -122.386 && lon < -122.37) interbay++
  }
  assert.equal(unresolved, 3307)
  assert.ok(ballard > 5000)
  assert.ok(interbay > 400)
})
