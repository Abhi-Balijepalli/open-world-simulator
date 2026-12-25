import assert from 'node:assert/strict'
import test from 'node:test'
import { curbPassing } from '../src/curbPassing.ts'
import { shoeContact, stride, walkPose } from '../src/urbanStride.ts'

const bin = { x: -8.05, y: 17, z: 31.95, dx: 0.6, dz: -0.8, source: 'service' }
const across = (p) => (p.z - bin.z) * bin.dx - (p.x - bin.x) * bin.dz
const along = (p) => (p.x - bin.x) * bin.dx + (p.z - bin.z) * bin.dz
const grade = (x, z) => bin.y + 0.04 * along({ x, z })
function walker(side) {
  return {
    height: 1,
    lane: {
      span: 24,
      frame: (s) => ({
        x: bin.x + bin.dx * (s - 12) - bin.dz * side,
        z: bin.z + bin.dz * (s - 12) + bin.dx * side,
        dx: bin.dx,
        dz: bin.dz,
      }),
    },
  }
}
const passing = curbPassing([bin], () => true)
function sample(person, distance) {
  const original = walkPose(person, distance)
  const path = passing(original, grade(original.x, original.z), person) ?? person
  return { path, pose: walkPose(path, distance) }
}

test('shopping, campus and neighborhood visitors ease around the container in both directions', () => {
  for (const side of [0.41, 0.685, 0.66])
    for (const midpoint of [12, 36]) {
      const person = walker(side)
      let previous = side
      for (let i = -250; i <= 250; i++) {
        const { path, pose } = sample(person, midpoint + i * 0.02)
        const v = across(pose)
        assert.ok(Math.abs(v - previous) < 0.0071)
        previous = v
        assert.ok(v >= side - 1e-9 && v <= side + 0.55001)
        assert.ok(Math.abs(Math.hypot(pose.dx, pose.dz) - 1) < 1e-8)
        if (Math.abs(i) > 190) assert.ok(Math.abs(v - side) < 1e-9)
        if (Math.abs(i) <= 65) {
          assert.ok(v >= 0.95)
          for (const offset of [-0.85, 0.85]) {
            const actual = path.limit(pose, offset)
            const after = v + actual * (pose.dx * bin.dx + pose.dz * bin.dz)
            assert.ok(after >= 0.9 - 1e-8)
          }
        }
      }
    }
})

test('both planted shoes hold their positions on a graded sidewalk around the bend', () => {
  const person = walker(0.41)
  for (const step of [0, 0.5]) {
    let anchor
    for (let i = 0; i < 650; i++) {
      const distance = 7 + i * 0.016
      const { path } = sample(person, distance)
      const q = shoeContact(path, distance, distance / stride + step, step ? -0.097 : 0.097, grade)
      if (Math.abs(along(q)) < 1.1) assert.ok(across(q) > 0.8)
      assert.equal(q.base, grade(q.x, q.z))
      if (!q.planted) {
        anchor = undefined
        continue
      }
      anchor ??= q
      assert.ok(Math.hypot(q.x - anchor.x, q.y - anchor.y, q.z - anchor.z) < 1e-8)
    }
  }
})

test('no detour for delivery boxes, distant grades, passing lanes or an unpaved shoulder', () => {
  const person = walker(0.66)
  const p = walkPose(person, 12)
  assert.equal(passing(p, bin.y + 3, person), undefined)
  for (const source of ['delivery', 'stop', 'grate', 'curb']) {
    const nearby = curbPassing([{ ...bin, source }], () => true)
    assert.equal(nearby(p, bin.y, person), undefined)
  }
  const blocked = curbPassing([bin], (x, z) => across({ x, z }) < 1)
  const route = blocked(p, bin.y, person)
  assert.deepEqual(walkPose(route, 12), p)
  assert.equal(route.limit(p, 0.5), 0)
  const outside = walker(1.04)
  const { pose, path } = sample(outside, 12)
  assert.deepEqual(pose, walkPose(outside, 12))
  assert.equal(path.limit(pose, 0.27), 0.27)
  assert.ok(Math.abs(path.limit(pose, -0.45) + 0.14) < 1e-8)
})
