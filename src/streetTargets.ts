import * as T from 'three'
import { vehicleDistance, type CarBody } from './trafficCamera.ts'
import type { reactions } from './pedestrianReaction.ts'

type Person = ReturnType<typeof reactions>['targets'][number]
type Vehicle = {
  key: object
  kind: CarBody
  pose: T.Matrix4
  time: number
}
type Kick = { start: number; hold: number; pitch: number; roll: number }
let impacts = new WeakMap<object, Kick>()
const rotation = new T.Euler()
const turn = new T.Matrix4()

export function resetImpacts() {
  impacts = new WeakMap()
}

export function braking(key: object, time: number) {
  const hit = impacts.get(key)
  return !!hit && time >= hit.start && time < hit.start + hit.hold
}

// Register the actual streamed body, including its current bank, road grade and
// suspension. The next draw starts a fresh list, even when a whole district hides.
export function vehicleFrame() {
  const visible: Vehicle[] = []
  const cache = new WeakMap<object, Vehicle>()
  let time = 0
  function begin(t: number) {
    visible.length = 0
    time = t
  }
  function body(key: object, kind: CarBody, chassis: T.Matrix4) {
    let car = cache.get(key)
    if (!car) {
      car = { key, kind, time, pose: new T.Matrix4() }
      cache.set(key, car)
    }
    car.time = time
    visible.push(car)
    const m = car.pose.copy(chassis)
    const kick = impacts.get(key)
    if (kick) {
      const age = time - kick.start
      if (age >= kick.hold || age < 0) impacts.delete(key)
      else {
        // The suspension rings briefly while the tread stays planted.
        const spring = Math.exp(-4.3 * age) * Math.sin(17 * age)
        rotation.set(kick.pitch * spring, 0, kick.roll * spring)
        m.multiply(turn.makeRotationFromEuler(rotation))
      }
    }
    return m
  }
  return { visible, begin, body }
}
export const streetCars = vehicleFrame()
export const bridgeCars = vehicleFrame()

export function hitCar(car: Vehicle, ray: T.Ray, distance: number, force: number) {
  const a = car.pose.elements
  const local = (v: T.Vector3, i: number) => v.x * a[i] + v.y * a[i + 1] + v.z * a[i + 2]
  const at = ray.at(distance, new T.Vector3()).sub(new T.Vector3().setFromMatrixPosition(car.pose))
  const up = local(ray.direction, 4)
  const lever = Math.max(0.48, local(at, 4))
  const torque = (i: number) =>
    T.MathUtils.clamp(local(ray.direction, i) * lever - up * local(at, i), -1, 1)
  impacts.set(car.key, {
    start: car.time,
    hold: 1.4 + force,
    pitch: torque(8) * force * 0.061,
    roll: -torque(0) * force * 0.14,
  })
}

// Vertical torso and legs with round end caps. Intersect the near surface,
// not the axis, so that a walker behind a car does not absorb a shot.
function personDistance(ray: T.Ray, p: Person) {
  const x = ray.origin.x - p.x,
    z = ray.origin.z - p.z
  const { x: dx, y: dy, z: dz } = ray.direction
  const r = p.height * 0.161
  const lo = p.y + r,
    hi = p.y + p.height - r
  const a = dx * dx + dz * dz,
    b = dx * x + dz * z,
    c = x * x + z * z - r * r
  const disc = b * b - a * c
  if (disc < 0) return Infinity
  if (a > 1e-10) {
    const t = Math.max(0, (-b - Math.sqrt(disc)) / a)
    const y = ray.origin.y + t * dy
    if (y >= lo && y <= hi && (t > 0 || c <= 0)) return t
  }
  let first = Infinity
  for (const y of [lo, hi]) {
    const h = ray.origin.y - y
    const d = b + dy * h
    const q = c + h * h
    if (q <= 0) return 0
    if (d < 0 && d * d >= q) first = Math.min(first, -d - Math.sqrt(d * d - q))
  }
  return first
}

const center = new T.Vector3()
export function streetHit(ray: T.Ray, people: Person[], limit: number) {
  if (!(limit > 0)) return
  let result: { distance: number; person: Person } | { distance: number; car: Vehicle } | undefined
  for (const person of people) {
    const distance = personDistance(ray, person)
    if (distance < limit) {
      result = { distance, person }
      limit = distance
    }
  }
  for (const fleet of [streetCars, bridgeCars])
    for (const car of fleet.visible) {
      center.setFromMatrixPosition(car.pose)
      if (
        ray.distanceSqToPoint(center) > 10 ||
        center.distanceToSquared(ray.origin) > (limit + 3.2) ** 2
      )
        continue
      const distance = vehicleDistance(ray, car.pose, car.kind, limit)
      if (distance < limit) {
        result = { distance, car }
        limit = distance
      }
    }
  return result
}
