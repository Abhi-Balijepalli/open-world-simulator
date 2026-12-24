import test from 'node:test'
import assert from 'node:assert/strict'
import { walkWidth, rampHeight } from '../src/curbLayout.ts'
import { districtRoads } from '../src/urbanNetwork.ts'
import roads from '../data/streets.json' with { type: 'json' }

const links = districtRoads()
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const broad = links.filter((r) => r.name === 'BROAD ST')

test('only the unmeasured Broad Street connector borrows the adjoining section', () => {
  const gap = broad.find((r) => r.begin.name === '4TH AVE N' && r.end.name === 'JOHN ST')
  assert.ok(gap.length > 22 && gap.length < 23)
  const source = roads.filter((r) => r[0] === 'BROAD ST')
  assert.equal(source.filter(([, width]) => !width).length, 1)
  assert.equal(gap.width, 15.5)
  assert.equal(gap.width, broad.find((r) => r.end.name === '4TH AVE N').width)
  assert.equal(gap.width, broad.find((r) => r.begin.name === 'JOHN ST').width)
  for (const [, width] of source) if (width) assert.ok(broad.some((r) => r.width === width))
})

test('curved returns meet the full width and ramp height of both sidewalk strips', () => {
  const corners = [],
    edges = []
  for (const r of links)
    for (const dir of [1, -1]) {
      const end = dir === 1 ? r.begin : r.end
      const at = (along, side) => r.frame(dir === 1 ? along : r.length - along, dir * side)
      const h = r.width * 0.5
      const lift = (d) => 0.028 + r.width * 0.0004 + rampHeight(end.inset - d)
      if (end.left !== undefined)
        edges.push({ at: (v) => at(end.left, -h - v), height: lift(end.left) })
      if (!end.corner) continue
      assert.ok(end.right <= r.length / 2)
      assert.ok(end.right <= end.inset)
      corners.push(end.corner)
      for (const v of [0, walkWidth]) {
        assert.ok(distance(at(end.right, h + v), end.corner.sample(0, v)) < 1e-6)
      }
      assert.ok(Math.abs(end.corner.height(0) - lift(end.right)) < 1e-6)
    }
  assert.ok(corners.length > 300)
  assert.equal(corners.length, edges.length)
  for (const corner of corners) {
    const dest = edges.find((e) => distance(e.at(0), corner.sample(1, 0)) < 1e-6)
    assert.ok(dest, 'missing curb connection')
    assert.ok(distance(dest.at(walkWidth), corner.sample(1, walkWidth)) < 1e-6)
    assert.ok(Math.abs(corner.height(1) - dest.height) < 1e-6)
    for (let i = 0; i <= 10; i++) {
      const t = i / 10
      assert.ok(
        Math.abs(distance(corner.sample(t, 0), corner.sample(t, walkWidth)) - walkWidth) < 1e-6,
      )
    }
  }
})

test('all four approaches at the oblique Broad and Denny junction clear both through lanes', () => {
  const approaches = links.flatMap((r) =>
    [r.begin, r.end].filter(
      (e) =>
        (r.name === 'BROAD ST' && e.name === 'DENNY WAY') ||
        (r.name === 'DENNY WAY' && e.name === 'BROAD ST'),
    ),
  )
  assert.equal(approaches.length, 4)
  for (const end of approaches) {
    assert.equal(end.signal, true)
    assert.ok(end.inset > 21 && end.inset < 25)
    assert.ok(end.left <= end.inset && end.right <= end.inset)
    assert.ok(Math.abs(end.left - end.right) > 16)
  }
})

test('curb setbacks leave signal placement tied to the two carriageway widths', () => {
  let widened = 0
  for (const road of links) {
    for (const end of [road.begin, road.end]) {
      if (!end.name) continue
      const p = road.frame(end === road.begin ? 0 : road.length, 0)
      const meeting = links.filter(
        (r) =>
          r.name === end.name &&
          Math.min(distance(p, r.frame(0, 0)), distance(p, r.frame(r.length, 0))) < 1.1,
      )
      assert.ok(meeting.length)
      const width = Math.max(road.width, ...meeting.map((r) => r.width))
      assert.equal(end.signal, width >= 13, road.name + ' and ' + end.name)
      if (width < 13 && end.inset >= 7.9) widened++
    }
  }
  assert.ok(widened > 50, 'minor junctions gained larger setbacks without new traffic signals')
})
