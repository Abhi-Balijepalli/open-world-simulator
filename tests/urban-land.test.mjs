import assert from 'node:assert/strict'
import test from 'node:test'
import { urbanLand } from '../src/urbanLand.ts'
import { grid, land, shorelines } from '../src/world.ts'
import crowns from '../assets/vegetation/crowns.json' with { type: 'json' }
import northern from '../assets/vegetation/north-crowns.json' with { type: 'json' }

test('cached land classification matches all surveyed tree positions', () => {
  for (const layer of [crowns, northern]) {
    for (const [e, s] of layer) {
      const { x, z } = grid(47.6205 - s / 111200, -122.3493 + e / 75000)
      assert.equal(urbanLand(x, z), land(x, z))
    }
  }
})

test('a cell touching shoreline must resolve each side, including holes and piers', () => {
  for (const ring of shorelines) {
    let a = ring.at(-1)
    for (const b of ring) {
      const x = (a.x + b.x) / 2,
        z = (a.z + b.z) / 2
      const dx = b.x - a.x,
        dz = b.z - a.z
      const length = Math.hypot(dx, dz) || 1
      for (const offset of [-0.2, 0.2, 0]) {
        const u = x + (offset * dz) / length,
          v = z - (offset * dx) / length
        assert.equal(urbanLand(u, v), land(u, v))
      }
      a = b
    }
  }
  for (const x of [-20000, 20000]) assert.equal(urbanLand(x, -4720), land(x, -4720))
})
