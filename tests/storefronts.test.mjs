import { test } from 'node:test'
import assert from 'node:assert/strict'
import { storefronts, streetFront } from '../src/storefronts.ts'
import { ballardFront } from '../src/buildingFinishes.ts'
import { details } from '../src/envelope.ts'
import { northFootprints } from '../src/footprints.ts'
import { displayWindows } from '../src/frontageLight.ts'
import { ballardBays } from '../src/shopBays.ts'
import { grid, terrainHeight } from '../src/world.ts'

const district = () => ({
  positions: [],
  colors: [],
  uv: [],
  faces: Array.from({ length: 8 }, () => []),
})

test('Broad, First and NW Market Street shop windows face the curb and share a damage range', () => {
  for (const [x, z, angle] of [
    [70, 72, 2.824],
    [-56, 1502, -Math.PI / 2],
    [426, -5957, Math.PI / 6],
  ]) {
    const ux = Math.cos(angle),
      uz = Math.sin(angle)
    const clearance = streetFront(x, z, ux, uz)
    assert.ok(clearance > 0)
    assert.equal(streetFront(x, z, -ux, -uz), undefined)
    const g = district()
    // Start after unrelated vertices, as in the existing district batch.
    g.positions.push(1, 1, 1)
    g.colors.push(1, 1, 1)
    g.uv.push(0, 0)
    const roof = terrainHeight(x, z) + 14
    assert.ok(storefronts(g, x, z, ux, uz, 14.1, roof, 92, clearance))
    assert.equal(g.colors.length, g.positions.length)
    assert.equal(g.uv.length * 3, g.positions.length * 2)
    assert.ok(g.positions.every(Number.isFinite))
    assert.ok(g.uv.every((v) => v >= 0 && v <= 1))
    assert.ok(g.faces.slice(0, 7).every((f) => f.length === 0))
    assert.ok(g.faces[7].every((i) => i >= 1 && i < g.positions.length / 3))
    let panels = 0,
      doors = 0
    for (let i = 0; i < g.faces[7].length; i += 6) {
      const [a, b, c, d, e, f] = g.faces[7].slice(i, i + 6)
      const v = g.uv[2 * a + 1]
      if (v < 0.375) continue
      assert.deepEqual([b, c, d, e, f], [a + 1, a + 2, a, a + 2, a + 3])
      const dx = g.positions[3 * b] - g.positions[3 * a],
        dz = g.positions[3 * b + 2] - g.positions[3 * a + 2]
      assert.ok(dx * ux + dz * uz > 0.65)
      assert.ok(g.positions[3 * c + 1] - g.positions[3 * a + 1] > 1.6)
      if (v < 0.6875) doors++
      panels++
    }
    assert.ok(panels >= 3 && doors >= 1)
  }
})

test('stacked 2nd Avenue building parts reserve only one street entrance', () => {
  const g = district()
  const add = (batch, x, z, width, roof) =>
    storefronts(batch, x, z, 0.05, Math.sqrt(1 - 0.05 ** 2), width, roof, Math.round(roof), 6.6)
  assert.ok(add(g, 81.93, 1933.27, 14.1, 36))
  const count = g.positions.length
  for (const part of [
    [81.96, 1933.89, 15.33, 72],
    [81.88, 1933.07, 13.69, 76],
    [81.85, 1932.21, 11.96, 187],
  ]) {
    assert.equal(add(g, ...part), false)
  }
  assert.equal(g.positions.length, count)
  assert.ok(add(g, 82.65, 1947.35, 14.1, 36))
  assert.ok(add(district(), 81.93, 1933.27, 14.1, 36))
})

test('reject the Pine Street grade separation and low eaves', () => {
  const g = district()
  assert.equal(
    storefronts(g, 790.51, 1302.42, Math.cos(-0.02), Math.sin(-0.02), 14.15, 57.15, 3, 9.17),
    false,
  )
  assert.equal(
    storefronts(g, 70, 72, -0.95, 0.312, 10, terrainHeight(70, 72) + 2.85, 1, 1.65),
    false,
  )
  assert.equal(g.positions.length, 0)
})

test('a house has a single inexpensive timber threshold and no storefront signs', () => {
  const g = district()
  assert.ok(storefronts(g, 70, 72, -0.95, 0.312, 10, terrainHeight(70, 72) + 6, 1, 1.65, 'house'))
  assert.equal(g.faces[7].length, 6)
  assert.equal(Math.floor(g.uv[0] * 8), 6)
  assert.ok(g.uv[1] >= 0.375 && g.uv[1] < 0.6875)
})

test('adjacent displays vary across the door and crops keep their glass and light tiles', () => {
  const crops = new Set()
  const x = 70,
    z = 72
  for (let seed = 0; seed < 80; seed++) {
    const g = district()
    storefronts(g, x, z, Math.cos(2.824), Math.sin(2.824), 14.1, terrainHeight(x, z) + 15, seed, 4)
    const panes = displayWindows(g.faces[7], 0, g.positions, g.uv)
    let previous,
      count = 0
    for (let j = 0; j < g.faces[7].length; j += 6) {
      const i = g.faces[7][j]
      const v = g.uv[2 * i + 1]
      if (v < 0.375) continue
      const pane = panes[count++]
      if (v < 0.6875) continue
      const l = g.uv[2 * i] * 8
      const r = g.uv[2 * (i + 1)] * 8
      assert.ok(l > pane.tile && r < pane.tile + 1)
      assert.notEqual(pane.tile, previous)
      previous = pane.tile
      if (r - l < 0.95) crops.add(pane.tile)
    }
    assert.equal(count, panes.length)
  }
  assert.deepEqual(crops, new Set([2, 5, 7]))
})

const block = northFootprints[176][1].map((p) => grid(...p))
const a = block[17],
  b = block[16]
const width = Math.hypot(b.x - a.x, b.z - a.z)
const sections = ballardFront(a.x, a.z, b.x, b.z)
const plan = ballardBays(sections, width)

test('Ballard shops follow the six upper wall finishes and observed entry order', () => {
  let end = -width / 2
  for (const bay of plan) {
    assert.ok(Math.abs(bay.center - bay.width / 2 - end) < 1e-8)
    end += bay.width
    assert.ok(end <= (bay.wall.to - 0.5) * width + 1e-8)
    assert.ok(end - bay.width >= (bay.wall.from - 0.5) * width - 1e-8)
  }
  assert.ok(Math.abs(end - width / 2) < 1e-8)
  assert.deepEqual(
    plan.filter((p) => p.property).map((p) => [p.property, p.entry ?? 'shop']),
    [
      ['pyle', 'shop'],
      ['pyle', 'side'],
      ['vik', 'shop'],
      ['vik', 'apartment'],
      ['vik', 'shop'],
      ['hopkins', 'shop'],
      ['hopkins', 'shop'],
    ],
  )
})

test('the street mesh places one threshold per planned bay in either footprint winding', () => {
  const ux = (b.x - a.x) / width,
    uz = (b.z - a.z) / width
  for (const ring of [block, block.toReversed()]) {
    const g = district()
    const edge = block.length - 2 - 16
    details(g, ring, 253, -5977, 16.1, 10.5, 3, 719, 0, [], true, undefined, [1, 1, 1], {
      edge,
      sections,
    })
    const panes = displayWindows(g.faces[7], 0, g.positions, g.uv)
    assert.ok(panes.every((p) => !p.house && Math.hypot(p.dx, p.dz) > 0.7))
    const doors = []
    for (let j = 0; j < g.faces[7].length; j += 6) {
      const i = g.faces[7][j]
      const v = g.uv[2 * i + 1]
      if (v < 0.375 || v >= 0.6875) continue
      const x = (g.positions[i * 3] + g.positions[i * 3 + 3]) / 2 - a.x
      const z = (g.positions[i * 3 + 2] + g.positions[i * 3 + 5]) / 2 - a.z
      const depth = z * ux - x * uz
      if (depth > 0 && depth < 0.5) doors.push({ u: x * ux + z * uz - width / 2, depth })
    }
    assert.equal(doors.length, plan.length)
    for (const [i, door] of doors.entries()) assert.ok(Math.abs(door.u - plan[i].center) < 1e-6)
    assert.ok(doors[0].depth < 0.08, 'Pyle vestibule is recessed behind the display line')
    assert.ok(g.faces[3].length > 0)
    // The photographed pier surface must never sample room openings.
    for (const i of g.faces[3]) assert.ok(Math.abs(g.uv[2 * i] - 16 / 6) < 0.2)
    assert.ok(g.faces[7].length < 12000, 'cap the street detail budget on the full lot')
  }
})
