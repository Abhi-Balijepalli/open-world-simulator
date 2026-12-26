import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { ballardHistoric, ballardHistoricLot } from '../src/ballardHistoric.ts'
import { ballardBellTower } from '../src/ballardHistoricBell.ts'
import { frontage } from '../src/ballardHistoricFront.ts'
import { ballardShopName } from '../src/ballardHistoricSigns.ts'
import { ballardFront } from '../src/buildingFinishes.ts'
import { northFootprints } from '../src/footprints.ts'
import { foundation } from '../src/foundation.ts'
import { displayWindows } from '../src/frontageLight.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { ballardBays } from '../src/shopBays.ts'
import { collisionGrid } from '../src/structure.ts'
import { grid, inside } from '../src/world.ts'

test('Ballard historic elevations attach only to their surveyed rings', () => {
  const matched = []
  for (const [row, [height, polygon]] of northFootprints.entries()) {
    const lot = ballardHistoricLot(row, polygon)
    if (!lot) continue
    matched.push(row)
    assert.equal(lot.row, row)
    if (height) assert.equal(lot.height, height)
    assert.equal(ballardHistoricLot(row, polygon.slice(1)), undefined)
    assert.equal(ballardHistoricLot(row, polygon.toReversed()), undefined)
  }
  assert.deepEqual(matched, [356, 359, 360, 361, 364, 722, 726, 728])
})

function buildLot(lot) {
  const ring = northFootprints[lot.row][1].map((p) => grid(...p))
  const center = (key) => {
    const axis = ring.map((p) => p[key])
    return (Math.min(...axis) + Math.max(...axis)) / 2
  }
  const x = center('x'),
    z = center('z')
  const { base, bottom } = foundation(ring, x, z, lot.height)
  const g = {
    positions: [0, 0, 0],
    colors: [0, 0, 0],
    uv: [0, 0],
    faces: Array.from({ length: 8 }, () => []),
  }
  const fixtures = []
  ballardHistoric(g, lot, ring, base, lot.height, bottom, fixtures)
  assert.equal(g.positions.length, g.colors.length)
  assert.equal(2 * g.positions.length, 3 * g.uv.length)
  for (const array of [g.positions, g.colors, g.uv]) assert.ok(array.every(Number.isFinite))
  for (const array of g.faces) {
    assert.equal(array.length % 3, 0)
    assert.ok(array.every((i) => Number.isInteger(i) && i > 0 && i < g.positions.length / 3))
  }
  assert.ok(g.faces[4].length && g.faces[5].length && g.faces[6].length)
  for (const fixture of fixtures) {
    assert.ok(fixture.h > 0)
    assert.ok(fixture.ring.every((p) => inside(ring, p)))
  }
  const displays = displayWindows(g.faces[7], 0, g.positions, g.uv)
  return { g, ring, fixtures, displays, x, z, base }
}

test('seven historic lots keep their district geometry budget, windows and landing decks', () => {
  let triangles = 0,
    vertices = 0
  for (const [row, [, polygon]] of northFootprints.entries()) {
    const lot = ballardHistoricLot(row, polygon)
    if (!lot || row === 364) continue
    const { g, fixtures, displays, base } = buildLot(lot)
    vertices += g.positions.length / 3 - 1
    for (const array of g.faces) triangles += array.length / 3
    assert.ok(displays.length >= 15)
    if (row === 360 || row === 726) {
      const top = fixtures[0]
      assert.equal(top.base, base + lot.height)
      if (row === 360) assert.ok(top.h > 6)
      if (row === 726) assert.ok(Math.abs(top.h - 3.145) < 0.001)
    }
  }
  assert.ok(vertices < 85000 && triangles < 98000)
})

test('the library landing surface follows the planted roof and skylight along 22nd', () => {
  const [h, polygon] = northFootprints[364]
  const { g, ring, fixtures, displays, x, z, base } = buildLot(ballardHistoricLot(364, polygon))
  const triangles = g.faces.reduce((sum, indices) => sum + indices.length / 3, 0)
  assert.ok(g.positions.length / 3 - 1 < 10500 && triangles < 12600)
  assert.equal(fixtures.length, 54)
  assert.equal(displays.length, 23)
  const front = frontage(g, ring, 4, base)
  const sweep = collisionGrid([{ x, z, w: 63, d: 62, base, h, ring, fixtures, hp: 3 }])
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(g.positions, 3))
  geometry.setIndex(g.faces[5])
  const roof = new T.Mesh(geometry, new T.MeshBasicMaterial())
  const ray = new T.Raycaster()
  ray.ray.direction.set(0, -1, 0)
  function height(u, d) {
    const origin = front.pos(u, 20, -d)
    const hit = sweep(origin, front.pos(u, 0, -d), 0, 0)
    assert.equal(hit.ny, 1)
    const contact = 20 * (1 - hit.t)
    ray.ray.origin.copy(origin)
    const surface = ray.intersectObject(roof)[0].point.y - base
    assert.ok(Math.abs(contact - surface) < 0.155, `roof contact ${contact} vs mesh ${surface}`)
    return contact
  }
  const north = height(3.49, 14),
    valley = height(38.05, 14),
    south = height(51.13, 14)
  assert.ok(north > south + 2 && south > valley + 0.32)
  assert.ok(height(24.57, 7) > height(24.57, 14) + 0.65)
  for (let u = 3.5; u < 52; u += 0.71) height(u, 17.3)
  roof.material.dispose()
  geometry.dispose()
})

test('Ballard Avenue sign positions leave both apartment entries clear', () => {
  const polygon = northFootprints[176][1]
  const a = grid(...polygon[17]),
    b = grid(...polygon[16])
  const width = Math.hypot(a.x - b.x, a.z - b.z)
  const sections = ballardFront(a.x, a.z, b.x, b.z)
  const plan = ballardBays(sections, width)
  assert.deepEqual(
    plan.map(({ center }) => ballardShopName(center, width)),
    [
      'KAVU',
      undefined,
      'a & bé',
      undefined,
      'BON VOYAGE VINTAGE',
      'HOT CAKES',
      'SKÅL BEER HALL',
      'LA CARTA DE OAXACA',
      'SUNSET TAVERN',
      'BALLARD SMOKE SHOP',
      'SOARING HEART',
    ],
  )
  assert.equal(ballardShopName(1, 32), undefined)
})

test('the Centennial Bell Tower blocks flight through masonry and leaves the arch passable', () => {
  const scene = new T.Scene()
  const tower = ballardBellTower(scene)
  const { sweep } = landmarkCollision(scene)
  const local = (x, y, z) => new T.Vector3(x, y, z).applyMatrix4(tower.matrix)
  assert.equal(sweep(local(0, 1.55, -3), local(0, 1.55, 3)).name, '')
  assert.equal(sweep(local(1.46, 2, -3), local(1.46, 2, 3)).name, tower.name)
  const roof = sweep(local(0, 30, 0), local(0, 0, 0), 0.035, 0)
  assert.equal(roof.name, tower.name)
  assert.ok(Math.abs((1 - roof.t) * 30 - 8.41) < 0.01)
  assert.ok(tower.children.length <= 3)
})
