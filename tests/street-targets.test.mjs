import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {
  streetHit,
  streetCars,
  bridgeCars,
  resetImpacts,
  hitCar,
  braking,
} from '../src/streetTargets.ts'
import { advance } from '../src/urbanRoutes.ts'

const forward = (y = 1, x = 0) => new T.Ray(new T.Vector3(x, y, 0), new T.Vector3(0, 0, -1))
const person = { id: 1, x: 0, y: 0, z: -8, height: 1.75 }

test('the first surface clips pedestrian and vehicle hits, including hits from above', () => {
  streetCars.begin(0)
  bridgeCars.begin(0)
  const ray = forward()
  const front = streetHit(ray, [person], 10)
  assert.equal(front.person, person)
  assert.ok(Math.abs(front.distance - (8 - 0.161 * 1.75)) < 1e-6)
  assert.equal(streetHit(ray, [person], 7.65), undefined)
  assert.equal(streetHit(ray, [person], front.distance), undefined)
  assert.equal(streetHit(forward(1, 0.32), [person], 100), undefined)
  assert.equal(streetHit(forward(1.76), [person], 100), undefined)
  assert.equal(streetHit(forward(1.73), [person], 100).person, person)
  const down = new T.Ray(new T.Vector3(0, 7, -8), new T.Vector3(0, -1, 0))
  assert.ok(Math.abs(streetHit(down, [person], 20).distance - 5.25) < 1e-6)
  assert.equal(
    streetHit(new T.Ray(ray.origin, ray.direction.clone().negate()), [person], 50),
    undefined,
  )
  assert.equal(streetHit(ray, [{ ...person, z: -16 }, person], 20).person, person)
})

test('rays hit the banked vehicle body before pedestrians, without camera padding or a stale bridge pose', () => {
  const pose = new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, 0, -5)
  streetCars.begin(1)
  bridgeCars.begin(1)
  const car = {}
  bridgeCars.body(car, 'sedan', pose)
  pose.setPosition(13, 0, 4)
  const hit = streetHit(forward(0.65), [person], 20)
  assert.equal(hit.car.key, car)
  assert.ok(Math.abs(hit.distance - 4.03) < 1e-5)
  assert.equal(streetHit(forward(0.65), [person], 4), undefined)
  assert.equal(streetHit(forward(1.55), [person], 20).person, person)
  assert.equal(streetHit(forward(1.37, 1.94), [], 20), undefined)
  const chassis = new T.Matrix4().makeRotationZ(0.28).setPosition(0, 0, -3)
  streetCars.body({}, 'pickup', chassis)
  assert.equal(streetHit(forward(), [person], 20).car.kind, 'pickup')
  streetCars.begin(2)
  bridgeCars.begin(2)
  assert.equal(streetHit(forward(), [person], 20).person, person)
})

test('a hit rocks the body, stops the driver, holds a queue and then releases it', () => {
  const leader = { speed: 9, at: 13, cruise: 10 }
  const follower = { speed: 8, at: 6, cruise: 10 }
  const route = { length: 100, cars: [follower, leader], stops: [] }
  const chassis = new T.Matrix4().makeTranslation(0, 0, -8)
  streetCars.begin(2)
  streetCars.body(leader, 'utility', chassis)
  const ray = forward(0.74)
  const hit = streetHit(ray, [], 15)
  hitCar(hit.car, ray, hit.distance, 1)
  streetCars.begin(2.09)
  assert.ok(!streetCars.body(leader, 'utility', chassis).equals(chassis))
  assert.ok(braking(leader, 2.1))
  for (let i = 1; i <= 20; i++) advance(route, 2 + i * 0.1, 0.1)
  assert.equal(leader.at, 13)
  assert.equal(leader.speed, 0)
  assert.ok(leader.braking && follower.braking)
  assert.ok(leader.at - follower.at >= 6.4 - 1e-6)
  advance(route, 5, 0.1)
  assert.ok(leader.at > 13)
  resetImpacts()
  assert.ok(!braking(leader, 2.1))
  assert.ok(streetCars.body(leader, 'utility', chassis).equals(chassis))
})
