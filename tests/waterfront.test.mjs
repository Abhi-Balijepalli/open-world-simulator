import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { waterfront, tickWaterfront, wheelStation } from '../src/waterfront.ts'
import { sites, grid } from '../src/world.ts'
import { footprints } from '../src/footprints.ts'
import { landmarkCollision } from '../src/landmarkCollision.ts'
import { reflectionLayer } from '../src/reflections.ts'

test('only the Great Wheel boarding enclosure is replaced in the bundled map', () => {
  const matches = []
  for (const [i, [h, shape]] of footprints.entries()) {
    const points = shape.map(([lat, lon]) => grid(lat, lon))
    const axis = (k) => {
      const values = points.map((p) => p[k])
      const lo = Math.min(...values),
        hi = Math.max(...values)
      return [(lo + hi) / 2, hi - lo]
    }
    const [x, w] = axis('x'),
      [z, d] = axis('z')
    if (wheelStation(x, z, w, d, h)) matches.push(i)
  }
  assert.deepEqual(matches, [5852])
})

test('42 upright, reflected cabin instances follow the rim through a full revolution', () => {
  const scene = new T.Scene()
  const root = waterfront(scene, [])
  const frame = root.getObjectByName('Seattle Great Wheel')
  assert.ok(Math.abs(frame.position.x + 354.5) < 0.15)
  assert.ok(Math.abs(frame.position.z - 1638.23) < 0.15)
  const instances = []
  root.traverse((m) => {
    if (m.isInstancedMesh) instances.push(m)
  })
  assert.equal(instances.length, 3)
  const matrix = new T.Matrix4()
  for (const time of [0, 13, 52.5, 105, 157.5, 210]) {
    tickWaterfront(time)
    for (const batch of instances) {
      assert.equal(batch.count, 42)
      assert.ok(batch.layers.isEnabled(reflectionLayer))
      assert.ok(!batch.userData.campusSolid)
      for (let i = 0; i < 42; i++) {
        batch.getMatrixAt(i, matrix)
        assert.equal(matrix.elements[5], 1)
        const angle = 2 * Math.PI * (time / 210 + i / 42)
        assert.ok(Math.abs(matrix.elements[12] - 25.38 * Math.cos(angle)) < 0.001)
        assert.ok(Math.abs(matrix.elements[13] - 25.38 * Math.sin(angle)) < 0.001)
        assert.ok(batch.parent.position.y + matrix.elements[13] - 2.47 > 5.16)
      }
    }
  }
  const { x, z } = sites[3]
  const walls = landmarkCollision(scene)
  assert.equal(walls.sweep({ x, y: 50, z }, { x, y: 29, z }).name, 'Seattle Great Wheel')
  assert.equal(walls.sweep({ x: x - 12, y: 15, z }, { x: x - 12, y: 3, z }).name, 'Pier 57')
})

test('Miners Landing trim follows shell damage and repair within a fixed geometry budget', () => {
  const shell = {
    x: -300,
    z: 1683,
    w: 107,
    h: 11.3,
    paint(hp) {
      this.hp = hp
    },
  }
  const root = waterfront(new T.Scene(), [shell])
  const shed = root.getObjectByName('Miner’s Landing')
  for (const hp of [0, 3]) {
    shell.paint(hp)
    assert.equal(shed.visible, hp > 0)
    assert.equal(shell.hp, hp)
  }
  const plaza = root.getObjectByName('Aquarium promenade')
  let meshes = 0,
    triangles = 0
  root.traverse((m) => {
    if (!m.isMesh || m.parent === plaza || m.parent.parent === plaza) return
    meshes++
    triangles += (m.geometry.index.count / 3) * (m.count ?? 1)
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite))
  })
  assert.ok(meshes <= 22 && triangles < 60000)
})
