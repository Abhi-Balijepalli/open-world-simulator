import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { footprints } from '../src/footprints.ts'
import { grid, terrainHeight } from '../src/world.ts'
import { towerDetails } from '../src/towers.ts'

function build(id) {
  const [h, polygon] = footprints[id]
  const ring = polygon.map(([lat, lon]) => grid(lat, lon))
  const centre = (key) => {
    const axis = ring.map((p) => p[key])
    return (Math.min(...axis) + Math.max(...axis)) / 2
  }
  const x = centre('x'),
    z = centre('z')
  const base = terrainHeight(x, z)
  // Leave a prior building's data in the buffer. No added face may link
  // the two damage ranges, including small pieces of the folded profiles.
  const g = {
    positions: [0, 0, 0],
    colors: [1, 1, 1],
    uv: [0, 0],
    faces: Array.from({ length: 8 }, () => []),
  }
  assert.ok(towerDetails(g, ring, x, z, base, h, base - 8))
  const vertex = (n) => new Vector3().fromArray(g.positions, n * 3)
  function normal(indices, offset) {
    const [a, b, c] = indices.slice(offset, offset + 3).map(vertex)
    return b.sub(a).cross(c.sub(a))
  }
  for (const indices of g.faces) {
    assert.ok(indices.every((n) => n >= 1 && n < g.positions.length / 3))
    for (let i = 0; i < indices.length; i += 3) assert.ok(normal(indices, i).lengthSq() > 1e-10)
  }
  return { ...g, normal, triangles: g.faces.reduce((n, f) => n + f.length / 3, 0) }
}

test('F5 has twelve distinct folds above the podium with unsmoothed glazing and whole window bays', () => {
  const { faces, normal, triangles, uv } = build(5780)
  const glazing = faces[0]
  assert.equal(glazing.length, 4 * 4 * 6)
  assert.equal(new Set(glazing).size, glazing.length)
  for (let i = 4 * 6; i < glazing.length; i += 6) {
    const a = normal(glazing, i)
    const b = normal(glazing, i + 3)
    const angle = a.angleTo(b)
    assert.ok(angle > 0.01 && angle < 0.2)
    const u = glazing.slice(i, i + 6).map((n) => uv[n * 2])
    assert.ok(Math.abs(Math.max(...u) - Math.min(...u) - 24 * 1.6) < 1e-6)
  }
  assert.ok(triangles < 7000)
})

test('Smith Tower has 24 lower rows and 11 upper rows of tripartite bays inside a bounded trim budget', () => {
  const main = build(5045),
    shaft = build(5924)
  function openings(data) {
    const glazing = data.faces[2]
    const result = []
    for (let i = 0; i < glazing.length; i += 6) {
      const [a, b, c] = glazing.slice(i, i + 3)
      const bays = (data.uv[2 * b] - data.uv[2 * a]) / 6
      const floors = (data.uv[2 * c + 1] - data.uv[2 * b + 1]) / 4
      assert.ok(Number.isInteger(bays) && bays >= 1)
      result.push({ bays, floors })
    }
    return result
  }
  const lower = openings(main)
  assert.ok(lower.length > 0)
  for (let i = 0; i < lower.length; i += 2) {
    assert.equal(lower[i].floors, 2)
    assert.equal(lower[i + 1].floors, 22)
    assert.equal(lower[i].bays, lower[i + 1].bays)
  }
  const upper = openings(shaft).filter((row) => row.floors === 11)
  assert.deepEqual(upper.map((row) => row.bays).sort(), [3, 3, 4, 4])
  assert.ok(main.triangles + shaft.triangles < 11000)
})
