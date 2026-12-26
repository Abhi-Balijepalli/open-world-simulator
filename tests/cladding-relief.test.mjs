import assert from 'node:assert/strict'
import test from 'node:test'
import { boards, claddingRelief } from '../src/claddingRelief.ts'

test('pore normals point into the low spot, wrap both tile edges and follow the flipped V axis', () => {
  const source = new Uint8ClampedArray(5 * 5 * 4).fill(143)
  source.fill(119, 0, 3)
  const packed = claddingRelief(source, 5, 5, false)
  const pixel = (x, y) => packed.subarray((y * 5 + x) * 4, (y * 5 + x + 1) * 4)
  const pore = pixel(0, 4)
  const flat = pixel(2, 2)
  assert.deepEqual([...flat.subarray(0, 2)], [128, 128])
  assert.ok(Math.abs(flat[2] / 170 - 1) < 0.02)
  assert.ok(pore[2] < flat[2] && pore[3] > flat[3])
  assert.ok(pixel(1, 4)[0] < 128 && pixel(4, 4)[0] > 128)
  assert.ok(pixel(0, 3)[1] > 128 && pixel(0, 0)[1] < 128)
})

test('planks incline towards the sky with a downward lip at every photographed lap', () => {
  const height = 1024
  const source = new Uint8ClampedArray(height * 4).fill(63)
  const packed = claddingRelief(source, 1, height, true)
  let joints = 0
  let slope = 0
  for (let y = 0; y < height; y++) {
    const dy = packed[y * 4 + 1] - 128
    assert.equal(packed[y * 4], 128)
    assert.ok(Math.abs(packed[y * 4 + 2] / 170 - 1) < 0.02)
    if (dy < 0 && packed[(y - 1) * 4 + 1] >= 128) joints++
    slope += dy
  }
  assert.equal(joints, boards)
  assert.ok(Math.abs(slope / height) < 1, 'mipmapped siding should face outwards')
  for (let i = 0; i < boards; i++) {
    const joint = Math.floor(((i + 0.5) * height) / boards)
    const board = Math.floor((i * height) / boards)
    assert.ok(packed[joint * 4 + 1] < 50)
    assert.ok(packed[board * 4 + 1] > 128)
  }
})
