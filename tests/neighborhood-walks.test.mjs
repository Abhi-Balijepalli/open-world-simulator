import assert from 'node:assert/strict'
import test from 'node:test'
import { curbFixtures, occupiedLots, blocks } from '../src/curbFixtures.ts'
import { roadbeds } from '../src/distantStreets.ts'
import { footprints, northFootprints } from '../src/footprints.ts'
import { neighborhoodWalks, walkerBudget } from '../src/neighborhoodWalks.ts'
import { shopTraffic } from '../src/shopTraffic.ts'
import { sharedStreetProfiles, streetKind } from '../src/streetProfiles.ts'
import { streetLine } from '../src/urbanNetwork.ts'
import { walkPose } from '../src/urbanStride.ts'
import { viewpoints } from '../src/viewpoints.ts'
import { grid, land, terrainHeight } from '../src/world.ts'

const buildings = [...footprints, ...northFootprints].map(([, points]) => {
  const ring = points.map(([lat, lon]) => grid(lat, lon))
  const xs = ring.map((p) => p.x),
    zs = ring.map((p) => p.z)
  const w = Math.max(...xs) - Math.min(...xs),
    d = Math.max(...zs) - Math.min(...zs)
  return { ring, x: Math.min(...xs) + w / 2, z: Math.min(...zs) + d / 2, w, d }
})
const fixtures = curbFixtures(buildings)
const { occupied } = shopTraffic(4)
const { info, stream } = neighborhoodWalks(buildings, occupied, 4, 16, fixtures)

test('the extension covers mapped neighborhoods and stays local, bounded and repeatable', () => {
  assert.ok(info.walkedLinks > 4000 && info.walkedLinks <= info.eligibleLinks)
  assert.ok(info.streetNames > 540 && info.sidewalkKm > 500 && info.population > 16000)
  for (const [x, z] of [
    [-194, 2223], // waterfront
    [-336, -3511], // Interbay
    [1986, -3521], // Fremont
    [192, -1473], // Queen Anne
    [-396, -6414], // west of Ballard
    [2408, -3317], // Wallingford
    [-1761, -4695], // Magnolia
  ]) {
    const eye = { x, y: terrainHeight(x, z) + 1.6, z }
    for (const quality of walkerBudget.keys()) {
      const local = stream(eye, 9, quality)
      assert.ok(local.filter((w) => w.distance2 < 70 ** 2).length >= 3)
      assert.ok(local.length <= walkerBudget[quality])
      assert.equal(new Set(local).size, local.length)
      const first = local[0]
      first.offset = 0.2
      const pose = walkPose(first, first.delay + first.speed * 10)
      assert.equal(stream({ ...eye, y: 950 }, 9.5, quality).length, 0)
      const next = stream(eye, 10, quality)
      assert.ok(next.includes(first))
      assert.equal(first.offset, 0)
      assert.deepEqual(walkPose(first, first.delay + first.speed * 10), pose)
    }
  }
})

test('both directions follow concrete clear of buildings, water, street furniture and menu starts', () => {
  const map = sharedStreetProfiles(),
    lots = occupiedLots(buildings, 0.8)
  const posts = occupiedLots(
    Object.values(fixtures)
      .flat()
      .map((p) => ({ ...p, ring: [p] })),
    0.75,
  )
  const routes = new Set(),
    people = new Set()
  for (const b of roadbeds) {
    if (b.length < 2) continue
    const r = streetLine(b.name, b.width, b.points, 0, b)
    for (let d = 0; d <= r.length; d += 72) {
      const { x, z } = r.frame(d, 0)
      for (const person of stream({ x, y: terrainHeight(x, z), z }, 4.2, 3)) {
        routes.add(person.lane)
        people.add(person)
      }
    }
  }
  assert.equal(people.size, info.population)
  for (const lane of routes)
    for (const sign of [-1, 1]) {
      let height = NaN
      for (let d = 0; d <= lane.span; d += 0.5) {
        const p = lane.frame(d, sign, Math.min(d, lane.span - d))
        const y = terrainHeight(p.x, p.z)
        assert.equal(streetKind(map, p.x, p.z), 'concrete')
        assert.ok(land(p.x, p.z))
        assert.ok(!Number.isFinite(height) || Math.abs(y - height) < 0.11)
        height = y
        for (const b of lots(p)) {
          if (Math.abs(p.x - b.x) > b.w / 2 + 0.8 || Math.abs(p.z - b.z) > b.d / 2 + 0.8) continue
          assert.ok(!blocks(p, b, 0.8))
        }
        for (const q of posts(p)) assert.ok((p.x - q.x) ** 2 + (p.z - q.z) ** 2 > 0.75 ** 2)
      }
    }
  for (const { name, player: p } of viewpoints) {
    if (Math.abs(p.y - terrainHeight(p.x, p.z)) > 5) continue
    for (const lane of new Set(stream(p, 0, 3).map((w) => w.lane))) {
      for (let d = 0; d <= lane.span; d++) {
        const q = lane.frame(d, 1, 2)
        const x = q.x - p.x,
          z = q.z - p.z
        const along = z * Math.cos(p.yaw) - x * Math.sin(p.yaw)
        if (along >= -7 && along <= 20)
          assert.ok(Math.abs(x * Math.cos(p.yaw) + z * Math.sin(p.yaw)) > 2, name)
      }
    }
  }
})
