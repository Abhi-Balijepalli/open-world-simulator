import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { coupePanels } from '../src/urbanCoupe.ts'

const color = 0xcd6828

test('coupe meshes have finite positions, unit normals and a consistent scale at both LODs', () => {
  for (const distant of [false, true]) {
    const bounds = new Box3()
    let tris = 0
    for (const { mesh, roughness } of coupePanels(color, false, distant)) {
      const { position, normal, uv } = mesh.attributes
      assert.equal(position.count, uv.count)
      assert.equal(position.count, normal.count)
      assert.ok(position.array.every(Number.isFinite))
      for (let i = 0; i < normal.count; i++) {
        assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < 1e-5)
      }
      assert.ok(mesh.index.array.every((i) => i < position.count))
      assert.ok(roughness > 0 && roughness <= 1)
      mesh.computeBoundingBox()
      bounds.union(mesh.boundingBox)
      tris += mesh.index.count / 3
    }
    assert.ok(bounds.min.y > 0)
    assert.ok(Math.abs(bounds.max.y - 1.333) < 0.01)
    assert.ok(bounds.max.z - bounds.min.z > 4.5 && bounds.max.z - bounds.min.z < 4.63)
    assert.ok(Math.abs(bounds.max.x + bounds.min.x) < 0.001)
    assert.ok(tris <= (distant ? 410 : 9800))
  }
})

test('coupe lamps track projector positions and remain off when parked', () => {
  for (const distant of [false, true]) {
    const parked = coupePanels(color, true, distant)
    assert.ok(parked.every((p) => p.finish <= 0))
    const lit = coupePanels(color, false, distant)
    for (const side of [-1, 1]) {
      const target = new Vector3(side * 0.593, 0.606, -2.225)
      assert.ok(
        lit.some(({ mesh, finish }) => {
          if (finish !== 1) return false
          mesh.computeBoundingBox()
          return mesh.boundingBox.distanceToPoint(target) < 0.035
        }),
      )
    }
    assert.ok(lit.some((p) => p.finish === 2))
  }
})
