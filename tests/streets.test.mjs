import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nearby, paths, sheet, streetNames, streets } from '../src/streets.ts'
import { grid, inside } from '../src/world.ts'

test('the street index preserves downtown names, directions and distinct roads', () => {
  assert.ok(streets.length >= 2000)
  assert.ok(streetNames.length >= 280)
  assert.deepEqual(streetNames, [...new Set(streets.map((s) => s.name))].sort())
  for (const name of ['PIKE ST', 'E PIKE ST', 'PIKE PL', 'PINE ST', 'DENNY WAY', '1ST AVE S']) {
    assert.ok(streetNames.includes(name), name)
  }
})

test('every street and path has drawable points within the shared map sheet', () => {
  assert.ok(paths.length > 20000)
  for (const { name, width } of streets) {
    assert.ok(name.trim())
    assert.ok(width >= 4 && width <= 32, name)
  }
  for (const line of [...paths, ...streets.map((s) => s.points)]) {
    assert.ok(line.length >= 2)
    for (const { x, z } of line) {
      assert.ok(x >= sheet.x && x <= sheet.x + sheet.size)
      assert.ok(z >= sheet.z && z <= sheet.z + sheet.size)
    }
  }
})

test('WGS84 street centerlines project into the correct local cells and resolve by proximity', () => {
  // Fixed mid-segment samples of the imported geometry, in degrees and local meters.
  for (const [name, lat, lon, localX, localZ] of [
    ['PIKE ST', 47.611837, -122.3328005, 593, 1454],
    ['BROAD ST', 47.618629, -122.350294, -169, 143],
    ['ALASKAN WAY', 47.6130725, -122.351681, -568, 626],
    ['YESLER WAY', 47.601717, -122.331774, 97, 2467],
  ]) {
    const { x, z } = grid(lat, lon)
    assert.ok(Math.hypot(x - localX, z - localZ) < 1, name)
    const road = nearby(x, z, 1)
    assert.equal(road.name, name)
    assert.ok(road.clearance < 0, name)
  }
  assert.equal(nearby(0, 0, 5).name, '')
  assert.equal(nearby(0, 0, 75).name, 'THOMAS ST')
  assert.equal(nearby(-2200, 0).name, '')
})

import footprints from '../data/buildings.json' with { type: 'json' }
test('building footprints have valid heights, include Seattle towers and respect the coverage bounds', () => {
  assert.equal(footprints.length, 6540)
  assert.ok(footprints.some(([h]) => h === 259))
  assert.ok(footprints.some(([h]) => h === 286))
  for (const [height, points] of footprints) {
    assert.ok(height >= 0 && height < 400)
    assert.ok(points.length >= 3)
    for (const [lat, lon] of points) {
      assert.ok(lat > 47.58 && lat < 47.65 && lon > -122.4 && lon < -122.3)
    }
  }
})
test('concave courtyards are excluded from collision', () => {
  const outline = [
    { x: 0, z: 0 },
    { x: 3, z: 0 },
    { x: 3, z: 1 },
    { x: 1, z: 1 },
    { x: 1, z: 3 },
    { x: 0, z: 3 },
  ]
  assert.ok(inside(outline, { x: 0.5, z: 2 }))
  assert.ok(!inside(outline, { x: 2, z: 2 }))
})

import { footprints as measured } from '../src/footprints.ts'
test('LiDAR supplements only the matching unknown source heights', () => {
  assert.equal(measured.length, footprints.length)
  let filled = 0
  footprints.forEach(([h], i) => {
    if (h) assert.equal(measured[i][0], h)
    else if (measured[i][0] > 0) filled++
    assert.ok(measured[i][0] >= 0 && measured[i][0] < 400)
  })
  assert.equal(filled, 2113)
})
