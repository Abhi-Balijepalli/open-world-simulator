import test from 'node:test'
import assert from 'node:assert/strict'
import { terrainIndices, terrainStride } from '../src/terrainLod.ts'

function fixture(nx, nz) {
  const pitch = nx + 1
  const pos = new Float32Array(pitch * (nz + 1) * 3)
  const source = []
  for (let z = 0; z <= nz; z++) {
    for (let x = 0; x <= nx; x++) {
      const a = z * pitch + x
      pos[3 * a + 1] = x === 8 ? -2 : x === 14 ? 1200 : 42
      if (x === nx || z === nz || (x >= 21 && x < 26 && z > 8 && z < 19)) continue
      source.push(a, a + pitch, a + 1, a + 1, a + pitch, a + pitch + 1)
    }
  }
  return { source, pos, pitch }
}

// A shared interior edge must be used in both directions exactly once.
// Every leftover edge must match the original boundary and inner cutouts.
function boundary(indices, pitch) {
  const edges = new Map()
  let doubleArea = 0
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2]
    const x = (v) => v % pitch
    const z = (v) => Math.floor(v / pitch)
    const det = (z(b) - z(a)) * (x(c) - x(a)) - (z(c) - z(a)) * (x(b) - x(a))
    assert.ok(det > 0, 'upward non-degenerate faces')
    doubleArea += det
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const key = u + '-' + v
      assert.equal(edges.has(key), false)
      if (!edges.delete(v + '-' + u)) edges.set(key, 1)
    }
  }
  return { edges, doubleArea }
}

test('coarse terrain preserves perimeter, cutouts, shoreline and peak topology', () => {
  for (const [nx, nz] of [
    [40, 32],
    [39, 37],
    [7, 5],
  ]) {
    const { source, pos, pitch } = fixture(nx, nz)
    for (const step of [2, 4]) {
      const reduced = terrainIndices(nx, nz, source, pos, step, false)
      if (nx > 8) assert.ok(reduced.length < source.length)
      assert.deepEqual(boundary(reduced, pitch), boundary(source, pitch))
      for (const x of [8, 14]) {
        if (x >= nx) continue
        for (let z = 0; z < nz; z++) {
          const i = z * pitch + x
          assert.ok(reduced.includes(i))
        }
      }
    }
  }
})

test('all presets preserve direct terrain contact and the entire Seattle Center corridor', () => {
  for (const tier of [0, 1, 2, 3]) {
    assert.equal(terrainStride('city', 500, tier), 1)
    assert.equal(terrainStride('sound', 0, tier), 1)
    assert.equal(terrainStride('corridor', 18000, tier), 1)
  }
  assert.equal(terrainStride('city', 3000, 0), 4)
  assert.equal(terrainStride('ranges', 75000, 2), 2)
  assert.equal(terrainStride('ranges', 75000, 3), 1)
})

test('distant city meshes keep a local summit missed by all four coarse corners', () => {
  const { source, pos, pitch } = fixture(32, 24)
  const peak = 11 * pitch + 5
  const shoulder = peak + 1
  pos[3 * peak + 1] = 143.2
  pos[3 * shoulder + 1] = 142
  for (const step of [2, 4]) {
    const indices = terrainIndices(32, 24, source, pos, step, true)
    assert.ok(indices.includes(peak))
    assert.ok(indices.includes(shoulder))
    assert.ok(indices.length < source.length)
    assert.deepEqual(boundary(indices, pitch), boundary(source, pitch))
  }
})
