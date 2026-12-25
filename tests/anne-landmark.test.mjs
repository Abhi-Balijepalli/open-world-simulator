import assert from 'node:assert/strict'
import test from 'node:test'
import { anneLandmark } from '../src/anneLandmark.ts'
import { footprints } from '../src/footprints.ts'
import { foundation } from '../src/foundation.ts'
import { displayWindows } from '../src/frontageLight.ts'
import { grid } from '../src/world.ts'

const [h, coords] = footprints[3165]
const ring = coords.map(([lat, lon]) => grid(lat, lon))
const { base, bottom } = foundation(ring, -331.189, -598.182, h)
function mesh(loop) {
  const g = {
    positions: [1, 2, 3],
    colors: [1, 1, 1],
    uv: [0, 0],
    faces: Array.from({ length: 8 }, () => []),
  }
  anneLandmark(g, loop, base, h, bottom)
  return g
}

test('Uptown keeps the 27-corner footprint, shared district range and roof winding', () => {
  assert.deepEqual(coords[19], [47.623373, -122.356866])
  assert.equal(h, 9.2)
  const g = mesh(ring)
  assert.deepEqual(mesh([...ring].reverse()), g)
  assert.equal(g.positions.length, g.colors.length)
  assert.equal(g.uv.length * 3, g.colors.length * 2)
  assert.ok([g.positions, g.colors, g.uv].every((a) => a.every(Number.isFinite)))
  for (const face of g.faces) {
    assert.equal(face.length % 3, 0)
    assert.ok(face.every((v) => v >= 1 && v < g.positions.length / 3))
  }
  assert.ok(g.faces.flat().length < 8000 * 3)
  // Every course must avoid the painted sill shadow and glass masks.
  for (const i of g.faces[3]) assert.ok(Math.abs(g.uv[2 * i + 1] - 4) < 0.34)
  assert.equal(g.faces[4].length, 25 * 3)
  const height = g.positions.filter((_, j) => j % 3 === 1).slice(1)
  assert.equal(Math.min(...height), bottom)
  assert.equal(Math.max(...height), base + h)
  const roof = g.faces[4],
    p = g.positions
  for (let i = 0; i < roof.length; i += 3) {
    const [a, b, c] = roof.slice(i, i + 3).map((j) => j * 3)
    const ny = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2])
    assert.ok(ny > 0)
  }
})

test('the marquee faces both directions of Queen Anne Ave and eight lobby panes light the sidewalk', () => {
  const g = mesh(ring)
  const { x, z } = ring[19],
    east = Math.cos(Math.PI / 6)
  function local(a, b) {
    return [(a - x) * 0.5 - (b - z) * east, (a - x) * east + (b - z) * 0.5]
  }
  const windows = displayWindows(g.faces[7], 0, g.positions, g.uv)
  const lobby = windows.filter((w) => Math.abs(local(w.x, w.z)[0] - 27) < 8.7)
  assert.equal(lobby.length, 8)
  assert.ok(lobby.every((w) => w.dx > 0 && w.dz < 0))
  const neon = g.faces[6].map((j) => [
    ...local(g.positions[3 * j], g.positions[3 * j + 2]),
    g.positions[3 * j + 1] - base,
  ])
  assert.ok(neon.some(([u, d]) => Math.abs(u - 27) < 0.5 && d > 4))
  for (const direction of [-1, 1]) {
    assert.ok(
      neon.filter(([u, d, y]) => Math.abs(u - 27 - direction * 2.2) < 1.65 && d > 2 && y > 5.7)
        .length > 100,
    )
  }
})
