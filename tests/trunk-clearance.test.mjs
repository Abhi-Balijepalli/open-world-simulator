import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { trunkClearance } from '../src/trunkClearance.ts'

const tree = { x: -16.1, z: 0, y: 8, width: 10, height: 12 }
const distance = trunkClearance([tree])
const eye = new Vector3(-16.1, 9, -3)

test('trunk blocks the padded camera segment across grid boundaries', () => {
  assert.ok(Math.abs(distance(eye, new Vector3(-16.1, 9, 2)) - 2.48) < 1e-5)
  const end = new Vector3(-16.1, 10, 2)
  assert.ok(Math.abs(distance(eye, end) - 2.48 * Math.sqrt(1.04)) < 1e-5)
  assert.equal(distance(eye, new Vector3(-16.1, 9, -0.9)), Infinity)
  assert.equal(distance(eye, new Vector3(-13, 9, 1)), Infinity)
})
test('trunk clears aerial booms and lets a camera pull out of a starting overlap', () => {
  assert.equal(distance(new Vector3(-16.1, 19, -3), new Vector3(-16.1, 19, 4)), Infinity)
  assert.equal(distance(new Vector3(-16.1, 9, -0.16), eye), Infinity)
  assert.equal(distance(new Vector3(-16.1, 9, -0.16), new Vector3(-16.1, 9, 3)), 0)
  assert.equal(distance(new Vector3(-16.1, 4, 0), new Vector3(-16.1, 9, 0)), 3.76)
  assert.equal(trunkClearance([])(eye, eye), Infinity)
})
