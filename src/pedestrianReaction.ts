import { walkCycle, stride, type shoeContact } from './urbanStride.ts'
import type { Building } from './buildings'
import { blocks } from './curbFixtures.ts'
import { clamp, land, type Point } from './world.ts'

type Ground = (x: number, z: number) => number
type Walker = { delay: number; speed: number; height: number; offset: number }
type Lot = Pick<Building, 'ring' | 'x' | 'z' | 'w' | 'd'>
type Target = Point & { id: number; y: number; height: number }
type Hit = {
  at: number
  braced: number
  duration: number
  down: boolean
  power: number
  from: Point
  to: Point
  yaw: number
  direction: number
}
const ramp = (t: number, a: number, b: number) => {
  const v = clamp((t - a) / (b - a), 0, 1)
  return v * v * (3 - 2 * v)
}
const turnBy = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))

// Test only on a landed blow. Sample clearance for the whole reclining
// figure, including the space behind the shoulders, before tipping back.
// Try a glancing fall along the curb if a wall or step blocks the impulse.
function travel(
  start: Target,
  direction: number,
  down: boolean,
  power: number,
  lots: Lot[],
  floor: Ground,
) {
  const nearby = lots.filter(
    (b) => Math.abs(b.x - start.x) < b.w / 2 + 4 && Math.abs(b.z - start.z) < b.d / 2 + 4,
  )
  const push = down ? 1.03 : 0.36 * power
  const radius = down ? 0.68 : 0.4
  const angles = down ? [0, 0.43, -0.43, 0.86, -0.86, 1.36, -1.36, 1.71, -1.71] : [0, 0.54, -0.54]
  for (const angle of angles) {
    const yaw = direction + angle
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw)
    let previous = start.y
    let clear = true
    for (let step = 1; step <= Math.ceil((push + (down ? 1.05 : 0.33)) / 0.14); step++) {
      const x = start.x + 0.14 * step * dx,
        z = start.z + 0.14 * step * dz
      const y = floor(x, z)
      if (
        !land(x, z) ||
        Math.abs(y - previous) > 0.065 ||
        nearby.some((b) => blocks({ x, z }, b, Math.min(radius, 0.28 + step * 0.075)))
      ) {
        clear = false
        break
      }
      previous = y
    }
    if (clear) return { x: start.x + push * dx, z: start.z + push * dz, yaw, down }
  }
  return { x: start.x, z: start.z, yaw: direction, down: false }
}

export function reactions(lots: Lot[], floor: Ground) {
  const live = new Map<Walker, Hit>()
  const original = new Map<Walker, number>()
  const keys = new WeakMap<Walker, Target>()
  const people = new WeakMap<Target, Walker>()
  const targets: Target[] = []
  let time = 0,
    id = 0
  function reset() {
    for (const [person, delay] of original) {
      person.delay = delay
      person.offset = 0
    }
    targets.length = 0
    live.clear()
    original.clear()
  }
  function update(t: number) {
    if (t < time) reset()
    targets.length = 0
    // Pause only the struck walker's route clock. Do this before streaming
    // nearby lanes so leaving the camera and returning cannot skip recovery.
    for (const [person, hit] of live) {
      const end = hit.at + hit.duration
      person.delay -= person.speed * (Math.min(t, end) - time)
      if (t >= end) live.delete(person)
    }
    time = t
  }
  function show(person: Walker, x: number, y: number, z: number) {
    const hit = live.get(person)
    if (hit && (hit.down || time - hit.at < 0.22)) return
    let target = keys.get(person)
    if (!target) {
      target = { id: ++id, x, y, z, height: person.height * 1.75 }
      keys.set(person, target)
      people.set(target, person)
    }
    target.x = x
    target.y = y
    target.z = z
    targets.push(target)
  }
  function strike(target: Target, dx: number, dz: number, power: number) {
    const person = people.get(target)
    if (
      !person ||
      !targets.includes(target) ||
      !(power > 0) ||
      !Number.isFinite(power) ||
      !Number.isFinite(dx) ||
      !Number.isFinite(dz) ||
      !(Math.hypot(dx, dz) > 0)
    )
      return false
    const old = live.get(person)
    if (old && (old.down || time - old.at < 0.22)) return false
    power = Math.min(power, 1.8)
    const direction = Math.atan2(dx, dz)
    const to = travel(target, direction, power >= 1.45, power, lots, floor)
    if (!original.has(person)) original.set(person, person.delay)
    live.set(person, {
      at: time,
      // A follow-up starts from this stance, not from the old walking shoes.
      braced: old ? 1 - ramp(time - old.at, 0.5, old.duration) : 0,
      from: { x: target.x, z: target.z },
      to,
      down: to.down,
      yaw: to.yaw,
      direction,
      power,
      duration: to.down ? 3.38 : 0.98,
    })
    return true
  }
  function pose(
    person: Walker,
    frame: Point & { yaw: number; dx: number; dz: number },
    base: number,
    pack: boolean,
  ) {
    const hit = live.get(person)
    if (!hit) return
    const { from, to, down, power } = hit
    const a = time - hit.at
    const returnX = frame.x - to.x,
      returnZ = frame.z - to.z
    const recovery = Math.hypot(returnX, returnZ)
    const back = ramp(a, down ? 2.44 : 0.5, hit.duration)
    const shift = 1 - (1 - clamp(a / (down ? 0.5 : 0.29), 0, 1)) ** 2
    const weight = (hit.braced + (1 - hit.braced) * ramp(a, 0, 0.115)) * (1 - back)
    frame.x += (from.x + (to.x - from.x) * shift - frame.x) * (1 - back)
    frame.z += (from.z + (to.z - from.z) * shift - frame.z) * (1 - back)
    const lean = turnBy(frame.yaw, hit.direction)
    const recoil =
      (to.x === from.x && to.z === from.z ? 0.25 : 1) *
      power *
      ramp(a, 0, 0.09) *
      (1 - ramp(a, 0.105, down ? 0.31 : 0.32))
    const fallen = down ? ramp(a, 0.12, 0.57) * (1 - ramp(a, 1.74, 2.29)) : 0
    const seated = down ? ramp(a, 0.08, 0.52) * (1 - ramp(a, 2.04, 2.59)) : 0
    if (down) {
      frame.yaw += turnBy(frame.yaw, hit.yaw) * ramp(a, 0, 0.42) * (1 - back)
      frame.dx = -Math.sin(frame.yaw)
      frame.dz = -Math.cos(frame.yaw)
    }
    const y = floor(frame.x, frame.z)
    // The jacket and backpack are rigidly attached to the torso. Match
    // the underlying slope and leave space for the pack under the back.
    const span = person.height * 0.76
    const slope = fallen
      ? Math.atan2(floor(frame.x - frame.dx * span, frame.z - frame.dz * span) - y, span)
      : 0
    const rise = down ? ramp(a, 1.91, 2.29) * (1 - ramp(a, 2.29, 2.62)) : 0
    const hip =
      base * (1 - weight) +
      weight * (0.799 - 0.061 * recoil) -
      seated * (pack ? 0.447 : 0.626) -
      0.045 * rise
    return {
      y,
      hip,
      weight,
      seated,
      fallen,
      rise,
      pitch:
        0.36 * Math.cos(lean) * recoil +
        fallen * (Math.PI / 2 - slope + (pack ? 0.245 : 0.048)) -
        0.52 * rise,
      roll: -0.32 * Math.sin(lean) * recoil,
      guard: 0.94 * recoil + 0.27 * weight * (1 - fallen),
      age: a,
      armRest: pack ? 0.82 : 0.29,
      returnX,
      returnZ,
      recovery,
      back,
    }
  }
  return { targets, update, show, strike, reset, pose, live }
}

type Recoil = NonNullable<ReturnType<ReturnType<typeof reactions>['pose']>>

// Move the two shoes at different times. Solve the knees from these
// pavement samples in the regular gait rig, also during stand-up.
export function braceFoot(
  foot: ReturnType<typeof shoeContact>,
  frame: Point & { yaw: number; dx: number; dz: number },
  reaction: Recoil,
  side: number,
  height: number,
  width: number,
  floor: Ground,
) {
  const { age, weight, seated, rise, back, recovery, returnX, returnZ } = reaction
  // Alternate steps back to the paused lane, letting the original walk
  // cycle take over as each ankle approaches its normal track.
  const gait = walkCycle((back * recovery) / height / stride + (side > 0 ? 0.5 : 0))
  const blend = Math.sin(Math.PI * back)
  const forward = (blend * gait.forward * height) / Math.max(0.5, recovery)
  const step = Math.sin(Math.PI * clamp((age - (side > 0 ? 0.1 : 0)) / 0.29, 0, 1))
  const reach = height * (side * 0.136 + seated * (0.635 - 0.22 * rise) - 0.07 * step)
  const spread = width * side * (0.154 + 0.045 * seated)
  // The frame has already traveled partway back. Blend only the local
  // ankle offsets to avoid racing the pelvis on the last two steps.
  const advance = forward - back * (1 - back)
  foot.x += advance * returnX + (frame.x + frame.dx * reach - frame.dz * spread - foot.x) * weight
  foot.z += advance * returnZ + (frame.z + frame.dz * reach + frame.dx * spread - foot.z) * weight
  foot.yaw += turnBy(foot.yaw, frame.yaw + 0.094 * side) * weight
  const dx = -Math.sin(foot.yaw),
    dz = -Math.cos(foot.yaw)
  const base = floor(foot.x, foot.z)
  const slope = (x: number, z: number, r: number) =>
    Math.atan2(floor(foot.x + x * r, foot.z + z * r) - floor(foot.x - x * r, foot.z - z * r), 2 * r)
  foot.grade = slope(dx, dz, 0.14)
  foot.pitch += (foot.grade - foot.pitch) * weight
  foot.roll = slope(-dz, dx, 0.064)
  foot.y =
    base +
    blend * height * (gait.ankle - 0.081) +
    (foot.y - foot.base) * (1 - weight) +
    weight * height * (0.081 + 0.084 * (step + rise * (side < 0 ? 0.6 : 0)))
  foot.base = base
  foot.planted = false
}
