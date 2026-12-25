import test from 'node:test'
import assert from 'node:assert/strict'
import { roadbeds } from '../src/distantStreets.ts'
import { streetKind, streetProfiles } from '../src/streetProfiles.ts'

const data = streetProfiles()
// Read the packed shader input, including its 8-bit count and 24-bit offset.
function distance(x, z, width) {
  const column = Math.floor((x - data.x) / data.cell)
  const row = Math.floor((z - data.z) / data.cell)
  const code = data.ranges[row * data.side + column]
  const p = data.profiles
  let nearest = Infinity
  for (let j = 0; j < (code & 255); j++) {
    const i = data.refs[(code >>> 8) + j] * 8
    if (Math.abs(p[i + 5] * 2 - width) > 1e-5) continue
    const u = x - p[i],
      v = z - p[i + 1],
      tx = p[i + 2],
      tz = p[i + 3]
    const t = Math.min(p[i + 4], Math.max(0, u * tx + v * tz))
    nearest = Math.min(nearest, Math.hypot(u - t * tx, v - t * tz))
  }
  return nearest
}

test('street table retains SDOT centerline points and adjoining sidewalks through bin boundaries', () => {
  for (const road of roadbeds) {
    const { points, width, name } = road
    for (const { x, z } of points) {
      assert.ok(distance(x, z, width) < 0.041, name)
    }
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i],
        dx = b.x - a.x,
        dz = b.z - a.z
      const span = Math.hypot(dx, dz)
      // Test both edges independently of the direction of the source line.
      const reach = width * 0.5 + 3.1
      for (let s = 0; s < span; s += 7) {
        for (const side of [-reach, reach]) {
          const x = a.x + (s * dx - side * dz) / span,
            z = a.z + (s * dz + side * dx) / span
          assert.ok(distance(x, z, width) < reach + 0.041, name)
        }
      }
    }
  }
})

test('a render cell has a bounded segment search and all lookup textures fit below 3 MiB', () => {
  const { ranges, refs, profiles, rows, recordsPerRow } = data
  assert.equal(profiles.length, rows * recordsPerRow * 8)
  assert.ok(ranges.byteLength + refs.byteLength + profiles.byteLength < 3 * 1024 * 1024)
  assert.equal(refs.length % 1024, 0)
  for (const ref of refs) assert.ok(ref * 8 < profiles.length)
  for (const range of ranges) {
    assert.ok((range & 255) <= 32)
    assert.ok((range >>> 8) + (range & 255) <= refs.length)
  }
})

test('crossing setbacks follow cross streets and stay off hairpin bends', () => {
  const bend = roadbeds.find((r) => r.name === '5TH AVE N' && r.points.length > 90)
  assert.equal(bend.begin, 0)
  assert.equal(bend.end, 0)
  const downtown = roadbeds.find(
    (r) => r.name === '4TH AVE' && Math.abs(r.points[0].z - 1464.7) < 0.5,
  )
  assert.ok(downtown.begin > 7 && downtown.begin < 9)
  assert.ok(downtown.end > 7 && downtown.end < 9)
})

test('terrain road contacts use the rendered width and sidewalks without overriding intersecting asphalt', () => {
  for (const { points, name } of roadbeds) {
    for (const { x, z } of points) assert.equal(streetKind(data, x, z), 'asphalt', name)
  }
  const intersection = {
    x: 0,
    z: 0,
    side: 1,
    cell: 50,
    ranges: new Uint32Array([2]),
    refs: new Uint32Array([0, 1]),
    profiles: new Float32Array([0, 15, 1, 0, 40, 5, 0, 0, 20, 0, 0, 1, 40, 4, 0, 0]),
  }
  assert.equal(streetKind(intersection, 10, 21), 'concrete')
  assert.equal(streetKind(intersection, 10, 23.11), 'ground')
  assert.equal(streetKind(intersection, 20, 21), 'asphalt')
  assert.equal(streetKind(intersection, -1, 15), 'ground')
  assert.equal(streetKind(intersection, 43, 15), 'asphalt')
})

test('the rounded sidewalk at 22nd and Ballard excludes grass up to its visible edge', () => {
  assert.equal(streetKind(data, 311, -5851), 'concrete')
  assert.equal(streetKind(data, 311, -5850), 'concrete')
  assert.equal(streetKind(data, 311, -5848), 'ground')
})
