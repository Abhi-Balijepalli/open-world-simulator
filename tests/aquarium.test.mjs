import test from 'node:test'
import assert from 'node:assert/strict'
import { aquarium, aquariumDeck, aquariumRing } from '../src/aquarium.ts'
import { footprints } from '../src/footprints.ts'
import { foundation } from '../src/foundation.ts'
import { streetEnvelope } from '../src/passages.ts'
import { grid, inside, land } from '../src/world.ts'

function build(row) {
  const [height, coords] = footprints[row]
  const h = row === 2435 ? 15.24 : row === 2126 ? 6.2 : height
  const source = coords.map(([lat, lon]) => grid(lat, lon))
  const ring = aquariumRing(row, source)
  const center = (key) => {
    const points = ring.map((p) => p[key])
    return (Math.min(...points) + Math.max(...points)) / 2
  }
  const x = center('x'),
    z = center('z')
  assert.ok(land(x, z))
  const { base, bottom } = foundation(ring, x, z, h)
  const g = {
    positions: [0, 0, 0],
    colors: [0, 0, 0],
    uv: [0, 0],
    faces: Array.from({ length: 8 }, () => []),
  }
  const fixtures = []
  const opening = streetEnvelope(row, false, coords[0])?.passage
  aquarium(g, row, ring, base, h, bottom, opening, fixtures)
  return { row, source, ring, base, h, g, fixtures, opening }
}

const lots = [234, 235, 2126, 2127, 2435].map(build)
const [shed, hall, south, north, pavilion] = lots
function area(ring) {
  return (
    Math.abs(
      ring.reduce((a, p, i) => {
        const q = ring[(i + 1) % ring.length]
        return a + p.x * q.z - q.x * p.z
      }, 0),
    ) / 2
  )
}

test('five repairable lots partition the Aquarium without duplicated shed or habitat floors', () => {
  assert.equal(shed.ring, shed.source)
  assert.equal(north.ring, north.source)
  assert.equal(pavilion.ring, pavilion.source)
  assert.ok(Math.abs(area(hall.ring) + area(south.ring) + area(north.ring) - area(hall.source)) < 1)
  for (let x = -378.113; x < -249; x += 0.55) {
    for (let z = 1399.173; z < 1544; z += 0.55) {
      const p = { x, z }
      assert.ok(lots.filter((l) => inside(l.ring, p)).length <= 1)
    }
  }
})

test('each lot owns its materials, indices and rooftop contacts within the district budget', () => {
  let habitat = 0
  for (const { ring, g, fixtures } of lots) {
    assert.equal(g.positions.length, g.colors.length)
    assert.equal(2 * g.positions.length, 3 * g.uv.length)
    assert.ok([g.positions, g.colors, g.uv].every((buf) => buf.every(Number.isFinite)))
    let count = 0
    for (const f of g.faces) {
      assert.equal(f.length % 3, 0)
      assert.ok(f.every((i) => i > 0 && i < g.positions.length / 3))
      count += f.length / 3
    }
    // Budget the two custom fronts separately from the three habitat lots.
    if (ring === shed.ring) assert.ok(count < 10800)
    else if (ring === pavilion.ring) assert.ok(count < 7300)
    else habitat += count
    assert.ok(g.faces[4].length && g.faces[5].length && g.faces[0].length)
    for (const f of fixtures) {
      assert.ok(f.h > 0 && area(f.ring) > 0)
      const n = f.ring.length
      const center = f.ring.reduce((q, p) => ({ x: q.x + p.x / n, z: q.z + p.z / n }), {
        x: 0,
        z: 0,
      })
      assert.ok(inside(ring, center))
    }
  }
  assert.ok(habitat < 2200)
})

test('roof landings follow the Pier 59 monitor and the Ocean Pavilion keeps the promenade clear', () => {
  const { ring, fixtures, base, h } = shed
  function landing(t) {
    const p = { x: 0, z: 0 }
    for (const key of ['x', 'z'])
      p[key] = ((ring[0][key] + ring[3][key]) * (1 - t) + (ring[1][key] + ring[2][key]) * t) * 0.5
    const f = fixtures.find((f) => inside(f.ring, p))
    assert.ok(f)
    return f.base + f.h - base
  }
  assert.ok(Math.abs(landing(0.5) - h) < 1e-6)
  assert.ok(landing(0.06) < landing(0.27) && landing(0.71) > landing(0.94))
  assert.ok(landing(0.03) < aquariumDeck(234, h) + 0.3)
  assert.ok(shed.g.faces[6].length && shed.g.faces[7].length)
  assert.ok(pavilion.opening)
  assert.equal(aquariumDeck(2435, pavilion.h), 15.24)
  assert.ok(pavilion.g.faces[6].length && pavilion.g.faces[7].length)
  const { positions } = pavilion.g
  const probes = streetEnvelope(2435, false, footprints[2435][1][0]).probes
  let lowest = Infinity
  for (let i = 3; i < positions.length; i += 3) {
    const y = positions[i + 1]
    if (y >= pavilion.opening.underside - 0.08) continue
    // The folded oculus and surrounding baffles are the only part of
    // the ceiling projecting into this strip. Glazing follows the supports.
    for (const [x, z] of probes) {
      if (Math.hypot(x - positions[i], z - positions[i + 2]) > 3.5) continue
      assert.ok(Math.abs(positions[i] + 271.18) < 4.1)
      assert.ok(Math.abs(positions[i + 2] - 1459.2) < 4.6)
      lowest = Math.min(lowest, y)
    }
  }
  assert.ok(Math.abs(pavilion.opening.underside - lowest - 0.54) < 0.001)
  assert.ok(lowest > 10.2)
})

test('waterfront posts reach below the water on both piers and stay outside the collision lots', () => {
  for (const lot of [shed, south, north]) {
    const { positions } = lot.g
    let piles = 0
    for (let i = 3; i < positions.length; i += 3) {
      if (positions[i + 1] > -0.7) continue
      const p = { x: positions[i], z: positions[i + 2] }
      assert.ok(!lots.some((l) => inside(l.ring, p)))
      piles++
    }
    assert.ok(piles >= 18)
  }
})
