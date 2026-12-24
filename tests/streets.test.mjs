import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitBlock, nearby, paths, sheet, streetNames, streets } from '../src/streets.ts'
import { blocks, grid, land } from '../src/world.ts'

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
    ['PIKE ST', 47.611837, -122.3328005, 590, 1453],
    ['BROAD ST', 47.618629, -122.350294, -169, 143],
    ['ALASKAN WAY', 47.6130725, -122.351681, -568, 626],
    ['YESLER WAY', 47.601717, -122.331774, 94, 2466],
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

test('fitting procedural blocks preserves clear lots and keeps footprints off roads and water', () => {
  const original = blocks()
  const fitted = original.flatMap(fitBlock)
  assert.ok(fitted.length > 3000)
  assert.ok(fitted.length < original.length)
  for (const b of fitted) {
    assert.ok(b.w > 0 && b.d > 0 && b.h > 0)
    assert.ok(land(b.x - b.w / 2, b.z + b.d / 2))
    const radius = Math.hypot(b.w, b.d) / 2
    const { clearance } = nearby(b.x, b.z, radius + 2)
    assert.ok(clearance >= radius + 2 - 1e-6, JSON.stringify(b))
  }
  const clear = { x: 0, z: 0, w: 10, d: 10, h: 20 }
  assert.deepEqual(fitBlock(clear), [clear])
  const obstructed = { ...grid(47.611837, -122.3328005), w: 40, d: 40, h: 30 }
  assert.deepEqual(fitBlock(obstructed), [])
})
