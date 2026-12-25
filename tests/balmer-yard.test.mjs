import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { balmerYard, interbayParking } from '../src/balmerYard.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { footprints, northFootprints } from '../src/footprints.ts'
import { grid, land, terrainHeight, inside } from '../src/world.ts'
import { nearby } from '../src/streets.ts'

test('the Interbay freight yard stays on grade with solid cars and bounded detail', () => {
  const scene = new T.Scene()
  const yard = balmerYard(scene)
  const collision = landmarkCollision(scene)
  assert.ok(yard.children.length <= 5)
  const tracks = yard.getObjectByName('Classification tracks')
  const bed = tracks.geometry.attributes.position
  for (let i = 0; i < bed.count; i++) {
    const x = bed.getX(i),
      z = bed.getZ(i)
    assert.ok(land(x, z))
    assert.ok(Math.abs(bed.getY(i) - terrainHeight(x, z) - 0.064) < 0.001)
  }
  const bodies = yard.getObjectByName('Freight cars and trailer bodies')
  const pos = bodies.geometry.attributes.position
  assert.ok(pos.count / 24 > 400 && pos.count / 24 < 540)
  for (let i = 0; i < pos.count; i += 24) {
    const point = new T.Vector3()
    for (let j = 0; j < 24; j++) point.add(new T.Vector3().fromBufferAttribute(pos, i + j))
    point.divideScalar(24)
    assert.ok(land(point.x, point.z))
    assert.ok(point.y > terrainHeight(point.x, point.z) + 1)
    const hit = collision.sweep(point.clone().setY(48), point.clone().setY(0))
    assert.equal(hit.name, 'Balmer Yard')
  }
  assert.ok(yard.getObjectByName('Wheel trucks and freight details').count < 5000)
  yard.userData.updateTerrain(new T.Vector3(0, 180, 0), 0)
  assert.equal(yard.visible, false)
  yard.userData.updateTerrain(new T.Vector3(-1038, 25, -3000), 0)
  assert.equal(yard.visible, true)
})

test('parked vehicles stay clear of structures, public roads and adjacent stalls', () => {
  const parked = interbayParking()
  assert.deepEqual(parked, interbayParking())
  assert.ok(parked.length > 100)
  const lots = [...footprints, ...northFootprints]
    .filter(([, [[lat, lon]]]) => lat > 47.63 && lat < 47.644 && lon > -122.395 && lon < -122.367)
    .map(([, ps]) => ps.map(([lat, lon]) => grid(lat, lon)))
  for (const [i, p] of parked.entries()) {
    assert.ok(nearby(p.x, p.z, 10).clearance > 3)
    for (const q of parked.slice(i + 1)) assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 2.65)
    for (const x of [-2.32, 2.32])
      for (const z of [-1, 1]) {
        const corner = { x: p.x + p.dx * x - p.dz * z, z: p.z + p.dz * x + p.dx * z }
        assert.ok(!lots.some((r) => inside(r, corner)))
      }
  }
})
