import assert from 'node:assert/strict'
import test from 'node:test'
import { ShapeUtils, Vector2 } from 'three'
import { northFootprints } from '../src/footprints.ts'
import { foundation } from '../src/foundation.ts'
import { displayWindows } from '../src/frontageLight.ts'
import { slateApartments } from '../src/slateApartments.ts'
import { grid, inside, terrainHeight } from '../src/world.ts'

const [h, coords] = northFootprints[12560]
const ring = coords.map(([lat, lon]) => grid(lat, lon))
const { base, bottom } = foundation(ring, -354.18, -3713.26, h)
// Start after another lot. Every emitted index must stay in Slate's range.
const g = {
  positions: [1, 2, 3],
  colors: [1, 1, 1],
  uv: [0, 0],
  faces: Array.from({ length: 8 }, () => []),
}
slateApartments(g, ring, base, h, bottom)
const p = g.positions

test('Slate preserves the courtyard, measured roof and downhill foundation in one damage span', () => {
  assert.deepEqual(coords[8], [47.647848, -122.378683])
  assert.equal(h, 21.4)
  assert.equal(ring.length, 19)
  assert.equal(p.length, g.colors.length)
  assert.equal(g.uv.length * 3, p.length * 2)
  assert.ok([p, g.colors, g.uv].every((a) => a.every(Number.isFinite)))
  for (const face of g.faces) {
    assert.equal(face.length % 3, 0)
    assert.ok(face.every((j) => j >= 1 && j < p.length / 3))
  }
  const levels = p.filter((_, j) => j % 3 === 1).slice(1)
  assert.equal(Math.min(...levels), bottom)
  assert.equal(Math.max(...levels), base + h)
  assert.ok(g.faces.reduce((n, f) => n + f.length / 3, 0) < 25000)
  const roof = g.faces[4]
  assert.equal(roof.length, 3 * (ring.length - 2))
  let area = 0
  for (let i = 0; i < roof.length; i += 3) {
    const [a, b, c] = roof.slice(i, i + 3).map((j) => 3 * j)
    const ny = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2])
    assert.ok(ny > 0)
    area += ny / 2
  }
  const site = ShapeUtils.area(ring.map((v) => new Vector2(v.x, v.z)))
  assert.ok(Math.abs(area - site) < 1e-6)
  // The wall layer remains visible at distances where trim is culled.
  const skirt = g.faces[2]
  assert.ok(
    ring.every((v) =>
      skirt.some((j) => p[j * 3] === v.x && p[j * 3 + 1] === bottom && p[j * 3 + 2] === v.z),
    ),
  )
})

test('Slate entrance faces 17th Avenue, illuminates the sidewalk and keeps overhead clearance', () => {
  const a = ring[8],
    b = ring[7]
  const w = Math.hypot(b.x - a.x, b.z - a.z)
  const dx = (b.x - a.x) / w,
    dz = (b.z - a.z) / w
  const depth = (x, z) => (z - a.z) * dx - (x - a.x) * dz
  const windows = displayWindows(g.faces[7], 0, p, g.uv)
  const lobby = windows.filter((q) => Math.abs(depth(q.x, q.z) - 0.085) < 1e-4)
  assert.equal(lobby.length, 2)
  assert.ok(lobby.every((q) => q.dz > 0 && q.dx < 0 && !q.house))
  const letters = g.faces[6].filter((j) => Math.abs(depth(p[3 * j], p[3 * j + 2]) - 1.67) < 1e-4)
  assert.ok(letters.length > 180)
  assert.ok(g.faces[0].length > 500 * 6)
  for (let j = 3; j < p.length; j += 3) {
    const x = p[j],
      y = p[j + 1],
      z = p[j + 2]
    if (y - terrainHeight(x, z) > 2.4 || inside(ring, { x, z })) continue
    const nearWall = ring.some((u, i) => {
      const v = ring[(i + 1) % ring.length],
        dx = v.x - u.x,
        dz = v.z - u.z
      const t = Math.min(1, Math.max(0, ((x - u.x) * dx + (z - u.z) * dz) / (dx * dx + dz * dz)))
      return Math.hypot(u.x + dx * t - x, u.z + dz * t - z) < 0.44
    })
    assert.ok(nearWall, 'keep planters and handles within 0.44 m of the footprint')
  }
})
