import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cos30 } from '../src/elevation.ts'
import {
  bounds,
  constrain,
  districtName,
  margin,
  mistDistance,
  perimeterPoints,
  survey,
} from '../src/flightArea.ts'
import { grid, land, move, spawn } from '../src/world.ts'
import { startingView, viewpoints } from '../src/viewpoints.ts'
import trees from '../assets/vegetation/north-crowns.json' with { type: 'json' }

const point = (east, south) => ({ x: east * cos30 - south * 0.5, z: east * 0.5 + south * cos30 })
const almost = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b)

test('every menu start is visible and clear of the boundary fog', () => {
  for (const [i, { name, player: p }] of viewpoints.entries()) {
    assert.equal(startingView(name.toLowerCase().replaceAll(' ', '-')), i)
    assert.ok(margin(p).distance > mistDistance, name)
    assert.equal(margin(p).haze, 0)
  }
  assert.equal(startingView(null), -1)
  assert.equal(startingView('missing'), -1)
  const pier = viewpoints[startingView('pier-57')].player
  assert.equal(districtName(pier, land(pier.x, pier.z)), 'Elliott Bay')
})

test('continuous powered flight reaches Ballard over the navigable channel and can turn back', () => {
  const p = { ...viewpoints[startingView('interbay-to-ballard')].player }
  const districts = []
  const y = p.y
  for (let i = 0; i < 120 * 22; i++) {
    move(p, 1, 0, 0, true, 1 / 120)
    const name = districtName(p, land(p.x, p.z))
    if (districts.at(-1) !== name) districts.push(name)
    assert.ok(margin(p).distance >= -1e-7)
    almost(p.y, y)
  }
  assert.deepEqual(districts, ['Interbay', 'Salmon Bay', 'Ballard'])
  assert.equal(margin(p).direction, 'south')
  assert.ok(margin(p).distance < 0.02)
  assert.ok(p.speed < 0.1)
  for (let i = 0; i < 120 * 2; i++) move(p, -1, 0, 0, true, 1 / 120)
  assert.equal(margin(p).haze, 0)
  assert.ok(p.speed > 360)
})

test('perimeter matches fog and direction cue, including the shoulder along Lake Union', () => {
  for (const [e, s] of perimeterPoints) almost(margin(point(e, s)).distance, 0)
  for (const [e, s, direction] of [
    [-4480, 0, 'east'],
    [2260, 1000, 'west'],
    [0, 3900, 'north'],
    [0, -6710, 'south'],
    [1010, -4521, 'west'],
    [1560, -690, 'west'],
  ]) {
    const edge = margin(point(e, s))
    almost(edge.haze, 1)
    almost(edge.distance, 0)
    assert.equal(edge.direction, direction)
  }
  almost(margin(point(0, bounds.south - mistDistance / 2)).haze, 0.5)
  assert.ok(margin(point(1740, -3000)).distance < 0)
  assert.ok(margin(point(1740, 550)).distance > 0)
})

test('a sliding approach preserves tangent speed and never crosses a side even after a long frame', () => {
  const velocity = point(-340, -260)
  const p = { ...point(-4450, -4000), vx: velocity.x, vz: velocity.z }
  constrain(p, 1 / 60)
  almost(survey({ x: p.vx, z: p.vz }).south, -260)
  almost(survey({ x: p.vx, z: p.vz }).east, -30 / 0.68)
  for (let i = 0; i < 64; i++) {
    const angle = (i * Math.PI) / 32
    const body = { ...spawn(), y: 1200, pitch: 0, yaw: angle }
    for (let j = 0; j < 46; j++) {
      move(body, 1, 0, 0, true, j % 3 === 0 ? 2.5 : 0.07)
      assert.ok(margin(body).distance >= -1e-6, angle + ' direction')
    }
  }
})

test('survey canopy has one dominant peak per cell, clear of existing core and present in both districts', () => {
  const cells = new Set()
  let ballard = 0,
    interbay = 0
  for (const [east, south, h] of trees) {
    const cell = Math.floor(east / 15) + ',' + Math.floor(south / 15)
    assert.ok(!cells.has(cell))
    cells.add(cell)
    assert.ok(h >= 55 && h <= 390)
    const lat = 47.6205 - south / 111200,
      lon = -122.3493 + east / 75000
    assert.ok(lat > 47.63299 || lon < -122.37199)
    const p = grid(lat, lon)
    if (!land(p.x, p.z)) continue
    const district = districtName(p, true)
    if (district === 'Ballard') ballard++
    if (district === 'Interbay') interbay++
  }
  assert.ok(ballard > 2000 && interbay > 400)
})
