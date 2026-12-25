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

// Use the same mitered offsets as the rendered sidewalk. An offset on
// each independent centerline segment jumps several metres at sharp bends.
// Recompute distances after offsetting so both legs move at walking speed.
export function walkingLane(road: Road, side: number) {
  const from = road.begin.inset + 6
  const to = road.length - road.end.inset - 6
  if (road.walkLift || road.pieces.length === 1) {
    return {
      span: to - from,
      frame: (along: number, sign: number, turn: number) =>
        road.frame(from + along, road.walkLift ? side * sign * Math.min(1, turn / 1.12) : side),
    }
  }
  const first = road.frame(from, side)
  const nodes = [{ x: first.x, z: first.z, s: 0 }]
  function add(x: number, z: number) {
    const prev = nodes.at(-1)!
    const d = Math.hypot(x - prev.x, z - prev.z)
    if (d > 1e-5) nodes.push({ x, z, s: prev.s + d })
  }
  for (let i = 1; i < road.pieces.length; i++) {
    const a = road.pieces[i - 1],
      b = road.pieces[i]
    if (b.start <= from || b.start >= to) continue
    const k = side / Math.max(0.8, 1 + a.dx * b.dx + a.dz * b.dz)
    add(b.a.x - (a.dz + b.dz) * k, b.a.z + (a.dx + b.dx) * k)
  }
  const last = road.frame(to, side)
  add(last.x, last.z)
  const span = nodes.at(-1)!.s
  const at = (s: number) => {
    let i = 1
    while (i < nodes.length - 1 && nodes[i].s < s) i++
    const a = nodes[i - 1],
      b = nodes[i]
    const f = (s - a.s) / (b.s - a.s)
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }
  }
  return {
    span,
    frame: (s: number) => {
      const a = at(s - 0.55),
        b = at(s + 0.55)
      const length = Math.hypot(b.x - a.x, b.z - a.z) || 1
      return { ...at(s), dx: (b.x - a.x) / length, dz: (b.z - a.z) / length }
    },
  }
}

// Keep the original sidewalk when possible. On a divided street the
// nominal inner sidewalk may lie entirely inside the opposite travel lane.
// Fit the longest usable run, switching sides only if that run is too short.
export function pavedLane(road: Road, side: number, concrete: (x: number, z: number) => boolean) {
  if (road.walkLift) return walkingLane(road, side)
  for (const offset of [side, -side]) {
    const lane = walkingLane(road, offset)
    let start = 0,
      from = 0,
      span = 0
    const n = Math.ceil(lane.span * 2)
    for (let i = 0; i <= n; i++) {
      const d = (lane.span * i) / n
      const p = lane.frame(d, 1, 2)
      const pass = concrete(p.x, p.z)
      if (pass && i < n) continue
      const length = (pass ? d : d - 1) - start
      if (length > span) {
        from = start
        span = length
      }
      start = d + 1
    }
    if (span === lane.span) return lane
    if (span >= 16)
      return {
        span,
        frame: (s: number, sign: number, turn: number) => lane.frame(from + s, sign, turn),
      }
  }
}

type Walker = { lane: ReturnType<typeof walkingLane>; height: number }

// Sample the same continuous route for both the body and the planted
// shoe. Keeping the distance unwrapped lets a step straddle either turn.
export function walkPose({ lane }: Walker, distance: number) {
  const { span } = lane
  const travel = ((distance % (2 * span)) + 2 * span) % (2 * span)
  const sign = travel < span ? 1 : -1
  const turn = Math.min(travel, Math.abs(span - travel), 2 * span - travel)
  const p = lane.frame(sign === 1 ? travel : 2 * span - travel, sign, turn)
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
    planted: cycle.swing === 0,
    heelX,
    heel,
    heelZ,
    dx,
    dz,
  }
}
