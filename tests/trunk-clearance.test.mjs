import test from 'node:test'
import assert from 'node:assert/strict'
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three'
import { clearFronts, trunkClearance } from '../src/trunkClearance.ts'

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

test('shop canopies and projecting glass exclude intersecting trunks at every LOD', () => {
  const g = new BufferGeometry()
  g.setAttribute(
    'position',
    new Float32BufferAttribute(
      [
        -17, 11, -1, -14, 11, -1, -17, 11, 2, -5, 8, -1, -5, 11, -1, -5, 8, 1, -24, 20, -1, -23, 20,
        -1, -24, 20, 2,
      ],
      3,
    ),
  )
  g.setIndex([6, 7, 8, 0, 1, 2, 3, 4, 5])
  g.addGroup(0, 3, 4)
  g.addGroup(3, 3, 7)
  g.addGroup(6, 3, 7)
  const low = { ...tree, height: 2 }
  const clear = { ...tree, x: -5.4 }
  const roof = { ...tree, x: -23.9 }
  const atGlass = { ...tree, x: -5.2 }
  const input = [tree, low, atGlass, clear, roof]
  assert.deepEqual(clearFronts(input, [g]), [low, clear, roof])
  assert.equal(input.length, 5)
  assert.deepEqual(clearFronts(input, []), input)
})
