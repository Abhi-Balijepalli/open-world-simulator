import { test } from 'node:test'
import assert from 'node:assert/strict'
import { apartmentFront } from '../src/apartmentFront.ts'
import { buildingContext } from '../src/buildingContext.ts'
import { details } from '../src/envelope.ts'
import { northFootprints } from '../src/footprints.ts'
import { grid, terrainHeight } from '../src/world.ts'

const batch = () => ({
  positions: [0, 0, 0],
  colors: [0, 0, 0],
  uv: [0, 0],
  faces: Array.from({ length: 8 }, () => []),
})

test('Apartment bays follow the wall axes and stay over the awnings in all four styles', () => {
  const x = 414.542,
    z = -5861.81
  const ux = 0.164,
    uz = Math.sqrt(1 - ux * ux)
  const front = { x, z, ux, uz, width: 40, shops: true }
  const base = terrainHeight(x, z)
  for (let style = 0; style < 4; style++) {
    const g = batch()
    apartmentFront(g, front, base, 22, 6, style, 9)
    assert.equal(g.faces[0].length, 12)
    assert.ok(g.faces[5].length > 0 && g.faces[5].length < 1100)
    assert.equal(g.faces[7].length, 0)
    assert.equal(g.positions.length, g.colors.length)
    assert.equal(g.positions.length * 2, g.uv.length * 3)
    assert.ok([g.positions, g.colors, g.uv].every((b) => b.every(Number.isFinite)))
    assert.ok(g.faces.every((f) => f.every((id) => id > 0 && id < g.positions.length / 3)))
    for (let i = 3; i < g.positions.length; i += 3) {
      const dx = g.positions[i] - x,
        dz = g.positions[i + 2] - z,
        y = g.positions[i + 1]
      const distance = ux * dz - uz * dx
      assert.ok(distance > -1e-6 && distance < 0.83)
      assert.ok(Math.abs(ux * dx + uz * dz) < front.width / 2)
      assert.ok(y > terrainHeight(g.positions[i], g.positions[i + 2]) + 4)
      assert.ok(y < base + 22)
    }
    // A rise in the curb can consume all available floors.
    const steep = batch()
    apartmentFront(steep, front, base - 17, 22, 6, style, 9)
    assert.equal(steep.positions.length, 3)
  }
})

test('The Leary Avenue frontage receives one set of bays while older and unrelated uses stay clear', () => {
  const [h, coords] = northFootprints[733]
  const ring = coords.map(([lat, lon]) => grid(lat, lon))
  const x = 444.276,
    z = -5858.214
  const context = buildingContext(733, 1)
  assert.equal(context.use, 'apartments')
  function draw(info) {
    const g = batch()
    details(
      g,
      ring,
      x,
      z,
      terrainHeight(x, z),
      h,
      3,
      719,
      undefined,
      [],
      true,
      undefined,
      undefined,
      undefined,
      info,
    )
    return g
  }
  const current = draw(context)
  assert.equal(current.faces[0].length, 12)
  assert.equal(draw({ ...context, year: 1929 }).faces[0].length, 0)
  assert.equal(draw({ ...context, use: 'office' }).faces[0].length, 0)
  assert.equal(draw().faces[0].length, 0)
  const repeated = draw(context)
  assert.deepEqual(current.positions, repeated.positions)
})
