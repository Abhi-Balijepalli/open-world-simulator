import { test } from 'node:test'
import assert from 'node:assert/strict'
import { surfaceLinks, surfaceLink } from '../src/distantStreets.ts'
import { districtRoads } from '../src/urbanNetwork.ts'
import { streets } from '../src/streets.ts'
import { cos30 } from '../src/elevation.ts'
import { land } from '../src/world.ts'

test('terrain streets add mapped links without duplicating Seattle Center road geometry', () => {
  const close = new Set(districtRoads().map((r) => r.pieces[0].a))
  const source = new Set(streets)
  assert.ok(surfaceLinks.length > 1600)
  for (const link of surfaceLinks) {
    assert.ok(source.has(link))
    assert.ok(!close.has(link.points[0]))
    const a = link.points[0],
      b = link.points.at(-1)
    assert.ok(land((a.x + b.x) * 0.5, (a.z + b.z) * 0.5))
    for (const p of link.points) {
      const east = p.x * cos30 + p.z * 0.5,
        south = p.z * cos30 - p.x * 0.5
      assert.ok(east <= -455 || east >= 120 || south <= -392 || south >= 82)
    }
  }
  for (const name of ['W ROY ST', 'PIKE ST', 'QUEEN ANNE AVE N', '1ST AVE', '4TH AVE N']) {
    assert.ok(
      surfaceLinks.some((s) => s.name === name),
      name,
    )
  }
})
test('grade-separated links, ramps and pedestrian routes stay off the street texture', () => {
  const sample = surfaceLinks[0]
  for (const name of [
    'SR99 TUNNEL NB',
    '6TH AV N SR99 ON RP',
    'W THOMAS ST OVERPASS',
    'AUGUST WILSON WAY',
    'SCIENCE CENTER WKWY',
    'CITYSIDE TRL',
  ]) {
    assert.ok(!surfaceLink({ ...sample, name }), name)
  }
})
