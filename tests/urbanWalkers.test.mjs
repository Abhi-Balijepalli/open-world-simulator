import test from 'node:test'
import assert from 'node:assert/strict'
import { companion, dress, profile, wardrobe } from '../src/urbanWalkers.ts'

test('paired walkers have contrasting silhouettes and denim, with both choices reachable', () => {
  for (const [i, look] of wardrobe.entries()) {
    const choices = [companion(i, 0), companion(i, 0.999)]
    assert.notEqual(...choices)
    for (const j of choices) {
      assert.notEqual(wardrobe[j].style, look.style)
      assert.notEqual(wardrobe[j].coat, look.coat)
      assert.notEqual(j % 2, i % 2)
    }
  }
})

test('profile offsets shape an elbow while preserving continuous seam normals', () => {
  const g = profile(
    [
      [0.06, -0.5, 0.07, -0.09],
      [0.07, -0.2, 0.08],
      [0.09, 0, 0.095],
    ],
    10,
  )
  const { position, normal } = g.attributes
  assert.ok(Math.abs(position.getZ(0) + 0.02) < 1e-6)
  for (let i = 0; i < 3; i++) {
    for (const attr of [position, normal]) {
      for (const axis of ['getX', 'getY', 'getZ']) {
        assert.ok(Math.abs(attr[axis](i) - attr[axis](30 + i)) < 1e-6)
      }
    }
  }
})

test('far pedestrians skip fine features and stay within the geometry budget', () => {
  function count(i, far) {
    let triangles = 0
    dress(
      {
        add(g) {
          triangles += g.index.count / 3
        },
        oval() {
          triangles += 108
        },
        box() {
          triangles += 12
        },
        pole() {
          triangles += 40
        },
      },
      i,
      far,
    )
    return triangles
  }
  for (const i of wardrobe.keys()) {
    const near = count(i, false),
      far = count(i, true)
    assert.ok(far < 450 && far < near / 4)
    assert.ok(near < 3500)
  }
})
