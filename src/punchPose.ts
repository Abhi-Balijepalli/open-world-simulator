import * as T from 'three'
import type { Swing } from './punch.ts'

export type Punch = Swing
export type Grip = { weight: number; release: number }
const { smoothstep, clamp } = T.MathUtils

// Animation follows the combat clock, including on a skipped impact frame.
// Load the shoulder, turn the fist over, catch the extension, then retract.
export function punchCycle({ phase: t, power, left }: Punch) {
  const pulse = (a: number, b: number, c: number, d: number) =>
    smoothstep(t, a, b) * (1 - smoothstep(t, c, d))
  const heavy = clamp((power - 1) / 0.65, 0, 1)
  return {
    left,
    heavy,
    guard: pulse(0, 0.19, 0.71, 1),
    fist: pulse(0, 0.16, 0.74, 1),
    draw: pulse(0, 0.14, 0.17, 0.33),
    drive: pulse(0.16, 0.4, 0.45, 0.79),
    turn: pulse(0.12, 0.38, 0.49, 0.86),
    carry: pulse(0.34, 0.52, 0.54, 0.79),
  }
}

// The body looks down +Z with the left shoulder at +X. Use the sampled
// posture as the base and solve the arm directions in body coordinates,
// so the same contact frame works over a walk, planted feet and prone flight.
export function punchPose(body: T.Object3D) {
  const tracked: { bone: T.Object3D; rest: T.Quaternion; digit: boolean }[] = []
  const parent = new T.Quaternion(),
    root = new T.Quaternion(),
    delta = new T.Quaternion()
  const axis = new T.Vector3(),
    direction = new T.Vector3(),
    back = new T.Vector3()
  const basis = new T.Matrix4()
  const angles = new T.Euler()
  function track(name: string, digit = false) {
    const bone = body.getObjectByName(name)
    if (!bone?.parent) return
    tracked.push({ bone, rest: new T.Quaternion(), digit })
    return bone
  }
  const spine = track('Spine'),
    chest = track('Chest'),
    head = track('Head')
  const armsStart = tracked.length
  const arms = ['L', 'R'].map((key, i) => ({
    left: !i,
    s: i ? -1 : 1,
    collar: track('Clavicle_' + key),
    upper: track('UpperArm_' + key),
    elbow: track('Forearm_' + key),
    hand: track('Hand_' + key),
    digits: ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].map((name) =>
      track(name + '_' + key, true),
    ),
  }))
  function point(bone: T.Object3D | undefined, child: T.Object3D | undefined, amount: number) {
    if (!bone || !child || child.parent !== bone || child.position.lengthSq() < 1e-9) return
    bone.parent!.getWorldQuaternion(parent).invert().multiply(root)
    axis.copy(child.position).normalize().applyQuaternion(bone.quaternion)
    direction.normalize().applyQuaternion(parent)
    delta.setFromUnitVectors(axis, direction).multiply(bone.quaternion)
    bone.quaternion.slerp(delta, amount)
  }
  function bend(bone: T.Object3D | undefined, x: number, y: number, z: number) {
    bone?.quaternion.multiply(delta.setFromEuler(angles.set(x, y, z)))
  }
  let active = false
  function restore() {
    if (active) for (const { bone, rest } of tracked) bone.quaternion.copy(rest)
    active = false
  }
  function apply(punch: Punch, pitch: number, prone: number) {
    const { left, heavy, guard, fist, draw, drive, turn, carry } = punchCycle(punch)
    if (!guard) return
    for (const { bone, rest } of tracked) rest.copy(bone.quaternion)
    active = true
    body.getWorldQuaternion(root)
    const side = left ? 1 : -1
    const upright = 1 - prone
    const aim = clamp(pitch, -0.85, 0.88) * upright
    const twist =
      side *
      ((0.23 + 0.1 * heavy) * draw - (0.45 + 0.12 * heavy) * turn - 0.075 * carry) *
      (1 - 0.78 * prone)
    const lean = ((0.195 + 0.095 * heavy) * turn - 0.09 * draw - 0.19 * aim * guard) * upright
    bend(spine, lean * 0.68, twist * 0.46, side * 0.055 * turn)
    bend(chest, lean * 0.32, twist * 0.54, -side * 0.018 * turn)
    bend(head, -lean - 0.24 * aim * guard, -twist * 0.88, 0)
    const c = Math.cos(aim),
      h = -Math.sin(aim)
    for (const arm of arms) {
      const { s, collar, upper, elbow, hand, digits } = arm
      const striking = left === arm.left
      const load = striking ? draw : 0,
        reach = striking ? drive : 0,
        through = striking ? carry : 0
      direction.set(s, 0.06 + 0.09 * reach, 0.18 + 0.21 * reach - 0.49 * load)
      point(collar, upper, 1 - 0.68 * prone)
      const y = -0.89 + 0.8 * reach - 0.05 * load - 0.11 * prone
      const z = 0.61 + 0.39 * reach - 0.83 * load
      direction.set(
        s * (0.24 + 0.22 * load - 0.28 * reach - 0.09 * through),
        y * c - z * h,
        y * h + z * c,
      )
      point(upper, elbow, 1)
      const fy = 0.82 - 0.67 * reach - 0.22 * load - 0.17 * through
      const fz = 0.67 + 0.33 * reach + 0.15 * load
      direction.set(s * (-0.36 + 0.09 * reach - 0.105 * through), fy * c - fz * h, fy * h + fz * c)
      point(elbow, hand, 1)
      if (hand?.parent) {
        // Hand +Y runs through the middle knuckle. Rotate the back of the
        // hand upwards at impact, keeping the wrist in line with the elbow.
        direction
          .set(s * (-0.32 + 0.06 * reach - 0.08 * through), fy * c - fz * h, fy * h + fz * c)
          .normalize()
        const roll = 0.32 + 0.95 * reach + 0.18 * through
        back.set(Math.cos(roll), s * Math.sin(roll) * c, s * Math.sin(roll) * h)
        axis.crossVectors(back, direction).normalize()
        back.crossVectors(direction, axis)
        hand.parent.getWorldQuaternion(parent).invert().multiply(root)
        delta.setFromRotationMatrix(basis.makeBasis(back, direction, axis)).premultiply(parent)
        hand.quaternion.copy(delta)
        for (const [i, finger] of digits.entries()) {
          if (!finger || finger.parent !== hand) continue
          if (i === 4) angles.set(0.92, -s * 0.68, s * 0.54)
          else angles.set(0.02 * (i - 1), 0, s * (1.94 + i * 0.07))
          finger.quaternion.setFromEuler(angles)
        }
      }
    }
    // Solve the entire chain before blending. A prone pilot's forearm
    // points back along the body and otherwise flips over mid-transition.
    for (let i = armsStart; i < tracked.length; i++) {
      const { bone, rest, digit } = tracked[i]
      bone.quaternion.slerp(rest, 1 - (digit ? fist : guard))
    }
  }
  // A carried object uses the same arm chain and restoration order. Keep
  // the right fist forward of the knee, then open it on the upward swing.
  function hold({ weight, release }: Grip) {
    if (!weight) return
    for (const { bone, rest } of tracked) rest.copy(bone.quaternion)
    active = true
    body.getWorldQuaternion(root)
    const { upper, elbow, hand, digits } = arms[1]
    direction.set(-0.44 + 0.22 * release, -0.91 + 0.62 * release, 0.27 + 0.6 * release)
    point(upper, elbow, weight)
    direction.set(-0.13 + 0.31 * release, -0.24 + 0.82 * release, 0.91)
    point(elbow, hand, weight)
    const curl = weight * (1 - release)
    for (const [i, digit] of digits.entries()) {
      if (!digit || digit.parent !== hand) continue
      if (i === 4) angles.set(0.74, 0.41, -0.34)
      else angles.set(0.03 * (i - 1), 0, -(1.32 + 0.095 * i))
      digit.quaternion.slerp(delta.setFromEuler(angles), curl)
    }
  }
  return { apply, restore, hold }
}
