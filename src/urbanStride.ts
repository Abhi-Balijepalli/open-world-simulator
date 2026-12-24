import type { Road } from './urbanNetwork.ts'

// Joint distances in meters for a nominal 1.75 m adult. The instance matrix
// applies a single scale to the entire rig and the distance traveled per step.
export const femur = 0.426
export const shin = 0.408
export const stride = 1.217
const stance = 0.556
export function walkCycle(phase: number) {
  const p = phase - Math.floor(phase)
  const swing = Math.max(0, (p - stance) / (1 - stance))
  // The supporting foot travels backward at exactly the body's velocity.
  // Complete the airborne return using a smooth toe-off and heel strike.
  const forward = stride * (stance * 0.5 - p + swing * swing * (3 - 2 * swing))
  const lift = 0.101 * Math.sin(swing * Math.PI) ** 2
  const hip = 0.861 - 0.033 * Math.cos(4 * Math.PI * (p - 0.034))
  const ankle = 0.081 + lift
  return { forward, hip, ankle, swing }
}

export function kneeFlex(down: number, forward: number) {
  const distance = Math.max(1e-5, Math.hypot(down, forward))
  const cosine = (femur * femur + distance * distance - shin * shin) / (2 * femur * distance)
  const thigh = Math.atan2(forward, down) + Math.acos(Math.max(-1, Math.min(1, cosine)))
  const kneeDown = femur * Math.cos(thigh)
  const kneeForward = femur * Math.sin(thigh)
  const calf = Math.atan2(forward - kneeForward, down - kneeDown)
  return { thigh, kneeDown, kneeForward, calf }
}

type Walker = { road: Road; side: number; height: number }

// Sample the same continuous route for both the body and the planted
// shoe. Keeping the distance unwrapped lets a step straddle either turn.
export function walkPose({ road, side }: Walker, distance: number) {
  const from = road.begin.inset + 6
  const span = road.length - road.end.inset - 6 - from
  const travel = ((distance % (2 * span)) + 2 * span) % (2 * span)
  const sign = travel < span ? 1 : -1
  const turn = Math.min(travel, Math.abs(span - travel), 2 * span - travel)
  const lateral = road.walkLift ? side * sign * Math.min(1, turn / 1.12) : side
  const p = road.frame(from + (sign === 1 ? travel : 2 * span - travel), lateral)
  const pivot = 0.5 * Math.PI * Math.max(0, 1 - turn / 0.81) ** 2
  const yaw =
    Math.atan2(-sign * p.dx, -sign * p.dz) +
    pivot * sign * (travel < span * 0.5 || travel > 1.5 * span ? -1 : 1)
  return { x: p.x, z: p.z, yaw, dx: -Math.sin(yaw), dz: -Math.cos(yaw) }
}

// A heel strike is an edge, not an interval. Starting a scene or resuming
// after a pause must not replay missed events.
export function heelStrike(phase: number, previous: number) {
  return phase - previous < 0.5 && Math.floor(phase) > Math.floor(previous)
}

export function shoeContact(
  person: Walker,
  distance: number,
  phase: number,
  lateral: number,
  ground: (x: number, z: number) => number,
) {
  const { height } = person
  const cycle = walkCycle(phase)
  const { x: cx, z: cz, dx, dz, yaw } = walkPose(person, distance + height * cycle.forward)
  const x = cx - dz * lateral,
    z = cz + dx * lateral
  // Actual heel and toe offsets measured from the ankle on the sole mesh.
  const rear = 0.101 * height,
    fore = 0.174 * height,
    width = 0.061 * height
  const heelX = x - dx * rear,
    heelZ = z - dz * rear
  const heel = ground(heelX, heelZ),
    toe = ground(x + dx * fore, z + dz * fore)
  const left = ground(x + dz * width, z - dx * width),
    right = ground(x - dz * width, z + dx * width)
  const base = ground(x, z)
  const grade = Math.atan2(toe - heel, fore + rear)
  const roll = Math.atan2(right - left, width * 2)
  const pitch = grade - 0.51 * Math.sin(2 * Math.PI * cycle.swing) * Math.sin(Math.PI * cycle.swing)
  // The toe pivots off the paving before the heel passes under the hip.
  // On a grade or a crease, keep all four edges of the sole above the mesh.
  const support = Math.max(
    base,
    heel + rear * Math.sin(pitch),
    toe - fore * Math.sin(pitch),
    left + width * Math.sin(roll),
    right - width * Math.sin(roll),
  )
  const y = Math.max(
    base + cycle.ankle * height,
    support + (0.079 * height) / (Math.cos(grade) * Math.cos(roll)),
  )
  return {
    x,
    y,
    z,
    yaw,
    pitch,
    grade,
    roll,
    base,
    heelX,
    heel,
    heelZ,
    dx,
    dz,
  }
}
