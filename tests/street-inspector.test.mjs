import test from 'node:test'
import { Scene } from 'three'
import { monorail } from '../src/campus-transit.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import assert from 'node:assert/strict'
import { footprints, northFootprints } from '../src/footprints.ts'
import { grid, land, inside, terrainHeight } from '../src/world.ts'
import { lampIrradiance, lampGrid, localLamps } from '../src/lampField.ts'
import { curbFixtures, occupiedLots, blocks } from '../src/curbFixtures.ts'
import { streetVisits } from '../src/streetVisit.ts'
import { roadbeds } from '../src/distantStreets.ts'
import { streetKind, sharedStreetProfiles } from '../src/streetProfiles.ts'
import { streetEnvelope } from '../src/passages.ts'
import { blockStats } from '../src/blockStats.ts'
import openings from '../data/passages.json' with { type: 'json' }
import { streets } from '../src/streets.ts'
import { margin } from '../src/flightArea.ts'

const buildings = [...footprints, ...northFootprints].map(([, q]) => ({
  hp: 3,
  ring: q.map((p) => grid(...p)),
}))
const plan = curbFixtures(buildings)

test('placed street furniture has concrete underfoot and avoids buildings', () => {
  const data = sharedStreetProfiles()
  const lots = occupiedLots(buildings, 1)
  for (const group of Object.values(plan))
    for (const p of group) {
      assert.ok(land(p.x, p.z))
      assert.equal(streetKind(data, p.x, p.z), 'concrete')
      assert.equal(
        lots(p).some((b) => blocks(p, b)),
        false,
      )
      assert.ok(Math.abs(1 - p.dx ** 2 - p.dz ** 2) < 1e-6)
    }
  assert.ok(plan.lamps.length > 12000)
  assert.ok(plan.crossings.length > 2600)
  for (const p of plan.crossings) {
    assert.equal(p.name, roadbeds[p.road].name)
    assert.notEqual(p.name, p.other)
  }
})

test('each street luminaire is inside its downlight field and projects over a carriageway', () => {
  const sources = plan.lamps.map((p) => ({
    x: p.x + 2.36 * p.sign * p.dz,
    z: p.z - 2.36 * p.sign * p.dx,
  }))
  const data = lampIrradiance(sources)
  const { side, span, west, north } = lampGrid
  const streets = sharedStreetProfiles()
  for (const p of sources) {
    const x = Math.floor(((p.x - west) * side) / span),
      z = Math.floor(((p.z - north) * side) / span)
    assert.ok(x >= 0 && z >= 0 && x < side && z < side)
    assert.ok(data[z * side + x] > 234)
    assert.equal(streetKind(streets, p.x, p.z), 'asphalt')
  }
})

test('local light selection cannot lose a nearby lamp around negative grid boundaries or after boost', () => {
  const lamps = [-154, -100, -76, -50, -23, -1, 0, 49, 51, 2980].map((x) => ({ x, z: x * 0.99 }))
  const local = localLamps(lamps)
  for (const x of [0, -55, 2990, 49, -156, 32, -0.1]) {
    const p = { x, z: x * 0.99 }
    for (const l of lamps)
      if (Math.hypot(l.x - p.x, l.z - p.z) < 25) assert.ok(local(p).includes(l))
    assert.ok(local(p).length < lamps.length)
  }
})

test('flight arrivals follow the queried street above terrain and exclude non-surface links', () => {
  const visits = streetVisits(buildings)
  for (const name of [
    'BALLARD AVE NW',
    'NW MARKET ST',
    '15TH AVE W',
    '5TH AVE',
    'QUEEN ANNE AVE N',
    'BROAD ST',
  ]) {
    const { player, id } = visits.nearest(name, { x: 0, z: 0 })
    assert.equal(streets[id].name, name)
    assert.deepEqual(visits.section(id).player, player)
    assert.ok(margin(player).distance > 8)
    assert.ok(Math.abs(player.y - terrainHeight(player.x, player.z) - 3.65) < 0.001)
    assert.ok([player.x, player.z, player.y, player.yaw, player.pitch].every(Number.isFinite))
  }
  assert.equal(visits.section(-1), undefined)
  assert.equal(visits.section(streets.findIndex((r) => /TUNNEL/.test(r.name))), undefined)
})

test('Fifth Avenue keeps the monorail supports out of the camera and flight path', (t) => {
  const prior = globalThis.document
  t.after(() => {
    globalThis.document = prior
  })
  globalThis.document = { createElement: () => ({ getContext: () => ({ fillText() {} }) }) }
  const scene = new Scene()
  monorail(scene)
  const solid = landmarkCollision(scene)
  const sightline = (from, to) => solid.sweep(from, to, 0.17, 0.17).t * from.distanceTo(to)
  const origin = { x: 704, z: -5778 }
  const center = streetVisits([]).nearest('5TH AVE', origin)
  const arrival = streetVisits([], terrainHeight, sightline).nearest('5TH AVE', origin)
  assert.equal(arrival.id, center.id)
  const approach = ({ player: p }) => {
    const point = (m) => ({ x: p.x - m * Math.sin(p.yaw), z: p.z + m * Math.cos(p.yaw), y: p.y })
    return solid.sweep(point(-6), point(10)).name
  }
  assert.equal(approach(center), 'Monorail guideway')
  assert.equal(approach(arrival), '')
})

test('Aurora arrival avoids the abrupt trench walls ahead of the portal', () => {
  const { player: p } = streetVisits([]).nearest('AURORA AVE N', { x: -660, z: 362 })
  assert.ok(Math.hypot(p.x - 463, p.z + 6) < 50)
  for (let m = -8; m <= 28; m += 2) {
    const y = terrainHeight(p.x - m * Math.sin(p.yaw), p.z + m * Math.cos(p.yaw))
    assert.ok(Math.abs(y - (p.y - 3.65)) < 3)
  }
})

test('passages fit the source lot, clear all road probes and ignore foreign footprints', () => {
  assert.ok(openings.length > 30)
  for (const r of openings) {
    const [, poly] = (r.north ? northFootprints : footprints)[r.index]
    const c = streetEnvelope(r.index, r.north, poly[0])
    assert.ok(c)
    assert.equal(streetEnvelope(r.index, r.north, [0, 0]), undefined)
    for (const wall of r.supports) assert.ok(wall.length >= 3)
    if (c.ring) continue
    const { underside, supports } = c.passage
    for (const [x, z] of r.probes) {
      assert.ok(underside - terrainHeight(x, z) >= 5.74)
      assert.ok(!supports.some((ring) => inside(ring, { x, z })))
    }
  }
})

test('live block counts include the near edge of long buildings and exclude destroyed storefronts', () => {
  const ring = [
    { x: 50, z: -10 },
    { x: 250, z: -10 },
    { x: 250, z: 10 },
    { x: 50, z: 10 },
  ]
  const lot = {
    x: 150,
    z: 0,
    h: 20,
    base: 1,
    w: 200,
    d: 20,
    ring,
    hp: 3,
    windows: [
      { x: 50, z: 0, house: true },
      { x: 50, z: 8, house: false },
      { x: 220, z: 8, house: false },
    ],
  }
  const p = { x: 0, y: 1, z: 0 },
    lamps = [
      { x: 35, y: 8, z: 10 },
      { x: 99, y: 8, z: 1 },
    ]
  assert.deepEqual(blockStats([lot], lamps, p), {
    standing: 1,
    damaged: 0,
    entries: 1,
    displays: 1,
    lights: 1,
  })
  lot.hp = 0
  assert.deepEqual(blockStats([lot], lamps, p), {
    standing: 0,
    damaged: 1,
    entries: 0,
    displays: 0,
    lights: 1,
  })
  assert.equal(blockStats([lot], lamps, { ...p, y: 200 }).damaged, 0)
})
