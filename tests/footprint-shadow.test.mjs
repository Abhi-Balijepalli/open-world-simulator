import assert from 'node:assert/strict'
import test from 'node:test'
import { footprintShadow } from '../src/footprintShadow.ts'

test('contact shadow batches keep original path order, winding and 150m bounds', (t) => {
  const batches = []
  const previous = globalThis.Path2D
  t.after(() => {
    if (previous) globalThis.Path2D = previous
    else delete globalThis.Path2D
  })
  globalThis.Path2D = class {
    rings = []
    moveTo(x, y) {
      this.rings.push([[x, y]])
    }
    lineTo(x, y) {
      this.rings.at(-1).push([x, y])
    }
    closePath() {
      this.rings.at(-1).push('closed')
    }
    addPath(other) {
      batches.push(other.rings.length)
      this.rings.push(...other.rings)
    }
  }
  const outlines = Array.from({ length: 129 }, (_, i) => {
    const x = -122.3493 + i / 75000
    const ring = [
      [47.6205, x],
      [47.6204, x],
      [47.6204, x + 0.0001],
    ]
    return [12, i % 2 ? ring.reverse() : ring]
  })
  const path = footprintShadow({ x: 0, z: 0, right: 30, bottom: 30 }, [
    [[1, [[47.8, -122.3493]]], ...outlines.slice(0, 40)],
    [...outlines.slice(40), [1, [[47.6205, -122.2]]]],
  ])
  assert.deepEqual(batches, [64, 64, 1])
  assert.deepEqual(
    path.rings,
    outlines.map(([, ring]) => [
      ...[ring[0], ...ring].map(([lat, lon]) => [
        (lon + 122.3493) * 75000,
        (47.6205 - lat) * 111200,
      ]),
      'closed',
    ]),
  )
})
