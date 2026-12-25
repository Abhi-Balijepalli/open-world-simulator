import { gravity, airDrag } from './propulsion.ts'
import * as T from 'three'
import type { SuitFrame } from './suitMotion.ts'

type Blend = { airPower: number; cruise: number; sprint: number }
const { damp, clamp, smoothstep } = T.MathUtils
const down = new T.Vector3(0, -1, 0)

// A negative local Y points out through the nozzle. At full extension the
// source rig's sole and shin differ by up to 26 degrees. Limit the gimbal
// against the actual leg, even while an authored clip is rotating it.
function limitCone(ray: T.Vector3, leg: T.Vector3, tangent: T.Vector3) {
  const cosine = ray.dot(leg)
  if (cosine >= 0.67) return
  tangent.copy(ray).addScaledVector(leg, -cosine)
  if (tangent.lengthSq() < 1e-8) ray.copy(leg)
  else
    ray
      .copy(leg)
      .multiplyScalar(0.67)
      .addScaledVector(tangent.normalize(), Math.sqrt(1 - 0.67 ** 2))
}

export type Engine = { position: T.Vector3; axis: T.Vector3; level: number }
export function thrustVector() {
  const engines: Engine[] = Array.from({ length: 4 }, () => ({
    position: new T.Vector3(),
    axis: down.clone(),
    level: 0,
  }))
  const levels = [0, 0, 0, 0]
  const velocity = new T.Vector3(),
    acceleration = new T.Vector3()
  const desired = new T.Vector3(),
    leg = new T.Vector3(),
    across = new T.Vector3()
  const flow = new T.Vector3(),
    wind = new T.Vector3(),
    exit = new T.Vector3(),
    tangent = new T.Vector3()
  let initialized = false,
    retro = 0,
    firing = 0
  function reset() {
    initialized = false
    retro = firing = 0
    for (const e of engines) {
      e.axis.copy(down)
      e.level = 0
    }
    levels.fill(0)
  }
  function update(
    dt: number,
    p: SuitFrame,
    pose: Blend,
    origins: readonly T.Vector3[],
    knees: readonly T.Vector3[],
    brace: number,
    shot: number,
    preview: boolean,
  ) {
    const h = initialized ? dt : 1
    const { vx, vy, vz, speed, grounded, wet } = p
    const cruise = pose.cruise
    const ballistic = p.freefall && !p.braking && !wet
    const enabled = preview || (!grounded && !ballistic)
    const power = enabled ? pose.airPower : 0
    acceleration.set(p.ax ?? 0, p.ay ?? 0, p.az ?? 0)
    velocity.set(vx, vy, vz)
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw)
    across.set(cos, 0, sin)
    const lateral = clamp(acceleration.dot(across) / 180, -1, 1)
    const along = acceleration.dot(velocity) / Math.max(speed, 1)
    const effort = smoothstep(acceleration.length(), 4, 295)
    const moving = smoothstep(speed, 2, 56)
    const boost = wet ? 0 : pose.sprint * Math.max(moving, cruise, effort)
    const brake =
      !enabled || preview || wet || brace > 0.01
        ? 0
        : smoothstep(-along, 27, 225) * smoothstep(speed, 1, 18)
    // Retain the incoming vector while a brake pulse vents. It would
    // otherwise spin through 180 degrees on the last step of a reversal.
    if (brake > 0.01 && speed > 1) flow.copy(velocity).normalize()
    retro = damp(retro, brake, brake > retro ? 34 : 9, h)
    firing = shot > 0 ? 0.13 : Math.max(0, firing - dt)
    const steady = cruise * (1 - retro)
    const lift = smoothstep(vy, 0, 43)
    // The controller reports net acceleration. Add gravity support and
    // resistance to the airstream before splitting the demand among jets.
    const thrust = clamp(1 - 0.89 * retro, 0.11, 1)
    const drag = speed * (wet ? 0.029 : airDrag * Math.exp(-Math.max(p.y, 0) / 8500))
    desired.copy(velocity).multiplyScalar(-drag)
    desired.addScaledVector(acceleration, -thrust)
    // In prone flight the palms carry vertical trim and keep the boots
    // free to accelerate along the flight path.
    const support = gravity * (1 - 0.969 * steady)
    desired.y -= support
    // Descending upright throttles back rather than firing through a calf.
    if (cruise < 0.4 && desired.y > -4) desired.y = -4
    if (preview) desired.set(sin * cruise, cruise - 1, -cos * cruise)
    desired.normalize()
    // The visible plume bends into the slipstream on fast banks. Preserve
    // the counterthrust direction when a pilot is really slowing down.
    const stream = preview ? 0 : smoothstep(speed, 42, 210) * steady
    if (stream) desired.lerp(wind.copy(velocity).normalize().negate(), 0.79 * stream).normalize()
    const plume = 1 + 0.57 * steady + 0.7 * boost + 0.47 * lift + 0.58 * effort + 0.42 * brace
    const descent = smoothstep(-vy, 1, 35) * (1 - cruise) * (1 - smoothstep(acceleration.y, 1, 50))
    const boot = power * clamp((plume - 0.59 * descent) * (1 - 0.69 * retro), 0.28, 2.39)
    const palm =
      power *
      (preview || firing > 0 || brace > 0.01 || wet
        ? 0
        : 0.38 + 0.11 * steady + 0.37 * boost + 0.23 * effort + 0.78 * retro + 0.18 * lift)
    // Shift a small share of hover trim onto the extended leg. Read the
    // animated sockets so either leg can lead without hard-coding a side.
    const trim =
      wet || preview
        ? 0
        : clamp((origins[0].y - origins[1].y) * 0.45, -0.13, 0.13) *
          (1 - smoothstep(p.speed, 1, 12)) *
          (1 - cruise)
    for (let i = 0; i < 4; i++) {
      const e = engines[i],
        side = i % 2 === 0 ? 1 : -1,
        hand = i >= 2
      e.position.copy(origins[i])
      exit.copy(desired)
      if (hand) {
        // Keep both jets outside the armor, and progressively transfer
        // negative longitudinal demand to the palms.
        exit.y -= 0.44 * steady - 0.28 * stream
        exit.lerp(flow, retro).addScaledVector(across, side * (0.31 + 0.24 * retro - 0.11 * stream))
        exit.y -= 0.14 * (1 - cruise)
        const towardBody = exit.dot(across) * side
        if (towardBody < 0.16) exit.addScaledVector(across, side * (0.16 - towardBody))
      } else {
        exit.addScaledVector(across, side * (0.027 + 0.18 * brace + 0.06 * retro))
        if (brace) exit.addScaledVector(tangent.set(sin, 0, -cos), 0.25 * brace)
      }
      exit.normalize()
      if (!initialized || e.level === 0 || preview) e.axis.copy(exit)
      else e.axis.lerp(exit, 1 - Math.exp(-h * (hand ? 32 : 24))).normalize()
      if (!hand) {
        leg.subVectors(origins[i], knees[i])
        if (leg.lengthSq() > 0.001) limitCone(e.axis, leg.normalize(), tangent)
      }
      const target = hand
        ? Math.min(1.25, palm * (1 + side * 0.22 * lateral))
        : Math.min(2.4, boot * (1 - side * (0.17 * lateral + trim)))
      if (!target) e.level = 0
      else e.level = damp(e.level, target, target > e.level ? 30 : 17, h)
      levels[i] = e.level
    }
    initialized = true
  }
  return {
    engines,
    levels,
    update,
    reset,
    get retro() {
      return retro
    },
  }
}
