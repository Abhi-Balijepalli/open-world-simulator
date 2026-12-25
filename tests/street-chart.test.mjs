import assert from 'node:assert/strict'
import { test } from 'node:test'
import { streetCorners } from '../src/streetBlades.ts'
import { nearby } from '../src/streets.ts'
import { startingView, viewpoints } from '../src/viewpoints.ts'
import { mapBlocks, miniLabels } from '../src/chartLayers.ts'

test('the radar and street blades agree on Seattle Center, downtown and Ballard crossings', () => {
  for (const [start, street, cross] of [
    ['broad-street-sidewalk', 'BROAD ST', '4TH AVE N'],
    ['broad-street-crossing', 'BROAD ST', 'JOHN ST'],
    ['fifth-and-union', '5TH AVE', 'UNION ST'],
    ['ballard-and-22nd', '22ND AVE NW', 'BALLARD AVE NW'],
  ]) {
    const p = viewpoints[startingView(start)].player
    assert.equal(nearby(p.x, p.z).name, street)
    const junction = streetCorners.nearest(street, p)
    assert.equal(junction.name, cross)
    assert.ok(junction.distance > 0 && junction.distance <= 60)
    assert.equal(streetCorners.nearest(street, p, 5), undefined)
    assert.equal(streetCorners.nearest('SR99 TUNNEL NB', p), undefined)
  }
})

test('moving radar tiles retain live lots, including large footprints across cell edges', (t) => {
  const old = globalThis.Path2D
  t.after(() => {
    if (old) globalThis.Path2D = old
    else delete globalThis.Path2D
  })
  globalThis.Path2D = class {
    count = 0
    moveTo() {
      this.count++
    }
    lineTo() {}
    closePath() {}
  }
  const lot = (x, w = 10) => ({
    x,
    z: 0,
    w,
    d: 10,
    hp: 3,
    ring: [
      { x, z: 0 },
      { x: x + 1, z: 0 },
      { x, z: 1 },
    ],
  })
  const site = lot(-250, 460)
  const draw = mapBlocks([site, lot(3000)])
  const visible = []
  const camera = { x: 1, z: 0 }
  const visit = (version) => {
    visible.length = 0
    draw({ fill: (path) => visible.push(path) }, camera, 30, version)
    assert.equal(visible.length, 1)
    return visible[0]
  }
  const initial = visit(0)
  assert.equal(initial.count, 1)
  camera.x = 0
  assert.equal(visit(0), initial)
  site.hp = 0
  assert.equal(visit(1).count, 0)
  site.hp = 3
  assert.equal(visit(2).count, 1)
})

test('minimap labels stay upright through turns and appear at most once per street', () => {
  const p = viewpoints[startingView('broad-street-sidewalk')].player
  for (const direction of [0, 0.5, 2.7, -2.7]) {
    const names = []
    const canvas = {
      save() {},
      restore() {},
      translate() {},
      scale() {},
      strokeText() {},
      rotate(angle) {
        assert.ok(Math.cos(direction + angle) >= 0)
      },
      fillText(name) {
        names.push(name)
      },
    }
    miniLabels(canvas, p, 0.925, direction)
    assert.ok(names.length > 0 && names.length <= 3)
    assert.equal(new Set(names).size, names.length)
  }
})
