import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bayCounts, floorPitch, WallPlanes, wallWidth } from '../src/wallLayout.ts'
import { displayWindows, frontageSpan } from '../src/frontageLight.ts'
import { viewpoints, startingView } from '../src/viewpoints.ts'
import { terrainHeight } from '../src/world.ts'

test('commercial and residential walls finish with whole windows and solid narrow returns', () => {
  for (const [style, bays] of bayCounts.entries()) {
    const span = 16 / bays
    assert.equal(16 / floorPitch(style), style === 1 ? 5 : 4)
    assert.ok(wallWidth(0.45, span) / span <= 0.0351)
    for (const w of [1.98, 4.8, 9.2, 22.05, 58]) {
      const n = wallWidth(w, span) / span
      assert.ok(Math.abs(n - Math.round(n)) < 1e-6 && n >= 1)
    }
  }
})

test('Fifth Avenue overlapping volumes remain separate from the party wall', () => {
  const planes = new WallPlanes()
  const edge = [376.963, 2082.403, 376.385, 2058.447]
  const layers = Array.from({ length: 5 }, () => planes.register(...edge))
  assert.equal(layers[0], 0)
  assert.equal(new Set(layers).size, 5)
  assert.ok(layers.at(-1) < 0.05)
  assert.equal(planes.register(...edge.slice(2), ...edge.slice(0, 2)), 0)
  assert.equal(planes.register(edge[0] + 0.2, ...edge.slice(1)), 0)
})

test('the display light follows the glass, excluding signage and the previous shop', () => {
  const uv = [],
    points = [],
    indices = []
  for (const v of [0.71, 0.04, 0.71, 0.42]) {
    const i = points.length / 3
    uv.push(0.76, v, 0.87, v, 0.87, v + 0.2, 0.76, v + 0.2)
    points.push(2, 0, i, 2, 0, i + 3, 2, 2, i + 3, 2, 2, i)
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  assert.deepEqual(displayWindows(indices, 6, points, uv), [
    { x: 2, y: 0, z: 9.5, dx: 0, dz: 3, tile: 6, house: false, door: false },
    { x: 2, y: 0, z: 13.5, dx: 0, dz: 3, tile: 6, house: true, door: false },
  ])
  assert.equal(displayWindows(indices, indices.length, points, uv), undefined)
  assert.ok(frontageSpan / 2 >= 115)
})

test('street starts open at low altitude above grade in each district', () => {
  for (const name of ['ballard-avenue', 'fifth-avenue', 'market-street']) {
    const pose = viewpoints[startingView(name)]
    assert.ok(pose)
    const { x, y, z } = pose.player
    const clearance = y - terrainHeight(x, z)
    assert.ok(clearance > 1.02 && clearance < 2)
  }
})
