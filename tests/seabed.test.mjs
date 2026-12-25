import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { bedHeight } from '../src/bathymetry.ts'
import { seabed } from '../src/seabed.ts'
import { waterContact } from '../src/waterContact.ts'
import { land, move, spawn, sole } from '../src/world.ts'

const bays = [
  [-1200, 160],
  [-1330, 840],
]
test('Elliott Bay shelves below the shoreline and supports a dive without enabling walking', () => {
  const depth = -bedHeight(-785, 0)
  assert.ok(depth > 3 && depth < 8)
  for (const [x, z] of bays) {
    const floor = bedHeight(x, z) + sole
    assert.equal(land(x, z), false)
    assert.ok(floor < -15 && floor > -45)
    const p = { ...spawn(), x, z, y: -0.1 }
    for (let i = 0; i < 360; i++) {
      move(p, 0, 0, -1, true, 1 / 120)
      assert.ok(p.y >= floor)
    }
    assert.equal(p.y, floor)
    assert.equal(p.vy, 0)
    assert.equal(p.grounded, false)
    for (let i = 0; i < 540; i++) {
      move(p, 1, 0, -1, true, 1 / 120)
      assert.ok(p.y >= bedHeight(p.x, p.z) + sole)
      assert.equal(p.grounded, false)
    }
    for (let i = 0; i < 30; i++) move(p, 0, 0, 1, false, 1 / 120)
    assert.ok(p.y > bedHeight(p.x, p.z) + sole)
  }
})

test('seabed triangles match contact across grid diagonals, travel, quality and teleports', () => {
  const parent = new T.Group(),
    camera = new T.PerspectiveCamera()
  const update = seabed(parent)
  const children = parent.children.slice()
  const ground = parent.getObjectByName('Tidal sediment')
  const ray = new T.Raycaster()
  for (const [i, [x, z]] of [
    [-1200, 160],
    [-1194, 154],
    [-1330, 840],
    [-785, 0],
    [-1200, 160],
  ].entries()) {
    camera.position.set(x, -1, z)
    update(1, camera, i % 4)
    parent.updateMatrixWorld(true)
    // Compare the analytic trace with the actual indexed triangles,
    // including diagonals, integer grid origins and a vertical shot.
    for (const [dx, dz] of [
      [0, 0],
      [1, 0],
      [0, -1],
      [-1, 1],
      [1, -1],
      [-0.23, 0.56],
      [0.57, 0.33],
    ]) {
      ray.set(camera.position, new T.Vector3(dx, -2, dz).normalize())
      const [floor] = ray.intersectObject(ground, false)
      const barrier = waterContact(camera.position, ray.ray.direction, 100)
      if (barrier.surface === 'Shoreline') {
        assert.ok(barrier.distance < floor.distance)
        continue
      }
      assert.equal(barrier.surface, 'Seabed')
      assert.ok(Math.abs(barrier.distance - floor.distance) < 1e-5)
    }
    for (const [dx, dz] of [
      [0.21, 0.31],
      [0.6, 0.84],
      [-4.82, 2.25],
      [10.1, -3.2],
    ]) {
      ray.set(new T.Vector3(x + dx, 0, z + dz), new T.Vector3(0, -1, 0))
      const [hit] = ray.intersectObject(ground, false)
      assert.ok(Math.abs(hit.point.y - bedHeight(x + dx, z + dz)) < 0.00001)
    }
    assert.deepEqual(parent.children, children)
    for (const mesh of children) {
      assert.equal(mesh.geometry.attributes.normal.count, mesh.geometry.attributes.position.count)
      if (mesh.isInstancedMesh) {
        assert.ok(mesh.count <= mesh.instanceMatrix.count)
        assert.equal(mesh.count > 0, mesh.visible)
      }
      if (mesh.visible) assert.ok(mesh.geometry.drawRange.count > 0)
    }
  }
  const rocks = parent.getObjectByName('Glacial erratics')
  const original = rocks.instanceMatrix.array.slice(0, rocks.count * 16)
  const shade = parent.getObjectByName('Seabed contacts')
  assert.ok(shade.visible)
  const pos = shade.geometry.attributes.position
  for (let i = 0; i < (shade.geometry.drawRange.count * 9) / 24; i += 13) {
    const gap = pos.getY(i) - bedHeight(pos.getX(i), pos.getZ(i))
    assert.ok(gap > 0.006 && gap < 0.009)
  }
  const grass = parent.getObjectByName('Eelgrass')
  assert.ok(grass.visible)
  const blades = grass.geometry.attributes.position
  const root = blades.getX(0),
    tip = blades.getX(12)
  update(2, camera, 0)
  assert.equal(blades.getX(0), root)
  assert.notEqual(blades.getX(12), tip)
  camera.position.set(-1330, -31, 840)
  update(3, camera, 2)
  assert.equal(grass.visible, false)
  camera.position.set(-1200, -19, 160)
  update(4, camera, 3)
  assert.deepEqual(rocks.instanceMatrix.array.slice(0, rocks.count * 16), original)
})
