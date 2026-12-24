import test from 'node:test'
import assert from 'node:assert/strict'
import { districtRoads } from '../src/urbanNetwork.ts'
import { walkingLane, walkPose, shoeContact } from '../src/urbanStride.ts'
import { passingOffset } from '../src/urbanPassing.ts'
import { viewpoints } from '../src/viewpoints.ts'

test('the Broad Street pair separates around the chase sightline and returns smoothly', () => {
  const broad = districtRoads().find((r) => r.name === 'BROAD ST' && r.begin.name === 'DENNY WAY')
  const pilot = viewpoints[1].player
  const dx = -Math.sin(pilot.yaw),
    dz = Math.cos(pilot.yaw)
  const camera = { x: pilot.x - 4.6 * dx, y: pilot.y + 0.6, z: pilot.z - 4.6 * dz }
  const grade = (x, z) => pilot.y - 1.02 + 0.021 * (x - pilot.x) + 0.04 * (z - pilot.z)
  for (const side of [1.365, 2.131]) {
    const person = { lane: walkingLane(broad, broad.width / 2 + side), height: 1 }
    let offset = 0,
      checked = 0
    for (let i = 0; i < person.lane.span * 40; i++) {
      const distance = i / 40
      const frame = walkPose(person, distance)
      const old = offset
      offset = passingOffset(frame, grade(frame.x, frame.z), pilot, camera, offset, 1 / 60)
      assert.ok(Math.abs(offset - old) <= 0.033)
      const x = frame.x - frame.dz * offset - pilot.x,
        z = frame.z + frame.dx * offset - pilot.z
      const along = dx * x + dz * z
      if (along > 0 || along < -4.6) continue
      checked++
      const across = z * dx - x * dz
      assert.ok(Math.abs(across) > 0.8)
      assert.equal(Math.sign(across), side < 1.5 ? -1 : 1)
      const foot = shoeContact(person, distance, 0.2, offset + 0.097, grade)
      assert.equal(foot.heel, grade(foot.heelX, foot.heelZ))
      const toe = grade(foot.x + 0.174 * foot.dx, foot.z + 0.174 * foot.dz)
      assert.ok(Math.abs(foot.grade - Math.atan2(toe - foot.heel, 0.275)) < 1e-10)
    }
    assert.ok(checked > 165)
    assert.equal(offset, 0)
  }
})

test('a new helmet view keeps a speed limit and an overhead camera leaves pedestrians alone', () => {
  const frame = { x: 1, z: 3, dx: 1, dz: 0 }
  const camera = { x: 1, y: 1.65, z: 3 }
  const high = { ...camera, y: 9 }
  assert.equal(passingOffset(frame, 0, high, high, 0, 1 / 30), 0)
  let offset = passingOffset(frame, 0, camera, camera, 0, 1 / 60)
  assert.ok(offset > 0 && offset < 0.034)
  assert.equal(passingOffset(frame, 0, camera, camera, offset, 0), offset)
  for (let i = 0; i < 25; i++) offset = passingOffset(frame, 0, camera, camera, offset, 1 / 60)
  assert.ok(offset > 0.8)
})
