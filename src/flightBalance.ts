import * as T from 'three'
import type { SuitFrame } from './suitMotion.ts'

const { clamp, damp, smoothstep } = T.MathUtils
type Mix = {
  cruise: number
  ground: number
  brace: number
  event: number
  brake?: number
  falling: boolean
  firing: boolean
  turn: number
}
type Frame = SuitFrame & { ax?: number; ay?: number; az?: number }

// Overlay a sampled pose without changing the clip bindings. The export has
// different bone axes on opposite arms. Apply swing in anatomical coordinates
// (the chest for either arm, the pelvis for either leg).
export function flightBalance(body: T.Object3D) {
  const delta = new T.Quaternion(),
    inverse = new T.Quaternion(),
    swing = new T.Quaternion()
  const euler = new T.Euler()
  const axis = new T.Vector3(),
    target = new T.Vector3()
  const links: { joint: T.Object3D; rest: T.Quaternion }[] = []
  let active = false
  function bone(name: string, basis: string, childName?: string) {
    const joint = body.getObjectByName(name)
    if (!joint?.parent) return
    const child = childName && body.getObjectByName(childName)
    const parents: T.Object3D[] = []
    for (let n: T.Object3D | null = joint.parent; n && n !== body; n = n.parent) parents.unshift(n)
    const local = basis ? parents.slice(parents.findIndex((p) => p.name === basis) + 1) : parents
    links.push({ joint, rest: new T.Quaternion() })
    return {
      bend(x: number, y: number, z: number) {
        delta.setFromEuler(euler.set(x, y, z))
        for (const p of local)
          delta.premultiply(inverse.copy(p.quaternion).invert()).multiply(p.quaternion)
        joint.quaternion.premultiply(delta)
      },
      point(x: number, y: number, z: number, weight: number) {
        if (!child || child.parent !== joint || child.position.lengthSq() < 1e-9) return
        target.set(x, y, z).normalize()
        for (const p of parents) target.applyQuaternion(inverse.copy(p.quaternion).invert())
        axis.copy(child.position).normalize().applyQuaternion(joint.quaternion)
        swing.setFromUnitVectors(axis, target)
        joint.quaternion.premultiply(delta.identity().slerp(swing, weight))
      },
    }
  }
  const hips = bone('Hips', ''),
    spine = bone('Spine', 'Hips'),
    head = bone('Head', '')
  const limbs = ['L', 'R'].map((side, i) => ({
    s: i ? -1 : 1,
    arm: bone('UpperArm_' + side, 'Chest', 'Forearm_' + side),
    elbow: bone('Forearm_' + side, 'Chest', 'Hand_' + side),
    thigh: bone('Thigh_' + side, 'Hips'),
    knee: bone('Shin_' + side, 'Hips'),
  }))
  let time = 0,
    lead = 0,
    bank = 0,
    slip = 0,
    drive = 0,
    lift = 0,
    climb = 0,
    brake = 0,
    fall = 0,
    aim = 0
  function restore() {
    if (active) for (const { joint, rest } of links) joint.quaternion.copy(rest)
    active = false
  }
  function reset() {
    restore()
    time = lead = bank = slip = drive = lift = climb = brake = fall = aim = 0
  }
  function apply(p: Frame, dt: number, decay: number, m: Mix) {
    // Never move a planted sole, even for one frame on touchdown.
    if (p.grounded) {
      reset()
      return { pitch: 0, roll: 0, yawOffset: 0 }
    }
    // +Z is forward. The pilot's right is -X. Project thrust into the
    // flight path as the suit goes prone, including near-vertical climbs.
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    const ax = p.ax ?? 0,
      ay = p.ay ?? 0,
      az = p.az ?? 0
    const right = -p.vx * c - p.vz * s
    const forward = p.vz * c - p.vx * s
    const across = -ax * c - az * s
    const along = az * c - ax * s
    const pitch = p.pitch * m.cruise
    const level = Math.cos(pitch),
      incline = Math.sin(pitch)
    const push = along * level + ay * incline
    const normal = ay * level - along * incline
    const air = (1 - m.ground) * (1 - m.brace)
    const free = air * (1 - m.event) * (p.wet ? 0.35 : 1)
    const turn = Math.tanh(m.turn * 0.74)
    const load = Math.tanh(across / 49)
    const roll = turn * (0.12 + 0.4 * m.cruise) + load * 0.41 + (p.strafe ?? 0) * 0.29
    const drift = -Math.atan2(right, Math.max(17, forward)) * level
    const opposing = -(ax * p.vx + ay * p.vy + az * p.vz) / Math.max(1, p.speed)
    const reverse = p.braking
      ? smoothstep(p.speed, 0.7, 10)
      : smoothstep(opposing, 35, 210) * smoothstep(forward, 1, 16) * 0.78
    const flare = Math.max(m.brake ?? 0, p.wet || m.falling ? 0 : reverse)
    // Different response times let shoulders lead the pelvis into turns
    // and let knees absorb the last of a braking impulse.
    time += dt
    lead = damp(lead, 0.095 * turn + 0.043 * load, 18, decay)
    bank = damp(bank, clamp(roll, -0.94, 0.94), 8.4, decay)
    slip = damp(slip, clamp(drift * 0.51, -0.22, 0.22), 6.8, decay)
    drive = damp(drive, Math.tanh(push / 73), 10, decay)
    lift = damp(lift, Math.tanh(normal / 54), 7, decay)
    climb = damp(climb, Math.tanh(p.vy / 16) * (1 - m.cruise), 7.7, decay)
    brake = damp(brake, flare, flare > brake ? 19 : 11, decay)
    fall = damp(fall, m.falling ? 1 : 0, 6.8, decay)
    aim = damp(aim, Number(m.firing), 19, decay)
    const balance = free * (1 - 0.46 * aim)
    const yawOffset = slip * balance
    const tilt = bank * balance
    const lean =
      (drive * (0.24 - 0.19 * m.cruise) - 0.092 * lift * m.cruise - 0.14 * brake) * balance * level
    const attitude = {
      pitch: lean - pitch * (1 - m.event) * air,
      roll: tilt,
      yawOffset,
    }
    if (!air || (!free && m.brake === undefined)) return attitude
    for (const { joint, rest } of links) rest.copy(joint.quaternion)
    active = true
    const open = free * (1 - aim)
    const hover = (1 - m.cruise) * (1 - Math.abs(climb))
    const sway = hover * Math.sin(1.86 * time)
    const settle = hover * Math.sin(2.63 * time - 0.65)
    const drag = Math.max(0, -drive)
    const pull = Math.max(0, lift)
    const rise = Math.max(0, climb)
    const descend = Math.max(0, -climb)
    hips?.bend((0.052 * lift + 0.016 * settle) * free, 0, 0.024 * sway * free)
    spine?.bend(0.062 * (drive - lift) * open, -0.054 * bank * open, (lead - 0.018 * sway) * open)
    head?.bend(
      -lean * 0.75 - (0.17 * m.cruise + 0.13 * rise - 0.13 * descend) * open,
      -yawOffset - lead * open,
      -0.48 * tilt,
    )
    const stop = brake * (m.brake === undefined ? open : air * (1 - aim))
    for (const { s, arm, elbow, thigh, knee } of limbs) {
      const inside = Math.max(0, -s * bank)
      const outside = Math.max(0, s * bank)
      const sweep = 0.81 * fall + 0.32 * drag + 0.2 * descend + 0.22 * outside
      const flex = 0.31 * fall + 0.16 * pull + 0.16 * drag + 0.23 * inside
      const stagger = 0.095 * rise - 0.055 * descend + 0.047 * sway
      thigh?.bend((-flex + s * stagger) * free, 0, s * (0.15 * fall + 0.07 * inside) * free)
      knee?.bend((1.52 * flex + 0.09 * rise - 0.075 * descend - s * 0.037 * settle) * free, 0, 0)
      arm?.bend(
        (0.21 * drive - 0.23 * inside + 0.088 * rise + 0.036 * settle) * open,
        0,
        s * (sweep + 0.087 * pull + 0.043 * s * sway) * open,
      )
      elbow?.bend(-(0.46 * fall + 0.21 * inside + 0.09 * drag) * open, 0, 0)
      // Both palms flare forward to brake, including during the authored
      // AirBrake clip. Keep the clip's shoulder twist and all finger tracks.
      if (stop > 0.001) {
        arm?.point(s * 0.82, -0.34, 0.57, stop)
        elbow?.point(s * 0.36, -0.14, 1, stop)
      }
    }
    return attitude
  }
  return { apply, reset, restore }
}
