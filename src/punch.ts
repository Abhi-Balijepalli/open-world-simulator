import { clamp, type Player } from './world.ts'

export type PunchTarget = { id: number; x: number; y: number; z: number; height: number }
export type Swing = { phase: number; left: boolean; power: number }
type Clear = (from: Player, target: PunchTarget) => boolean

// Start lining up a step on approach. At contact the fist must actually
// reach the torso, even if somebody moved during the windup.
export function inReach(
  p: Player,
  people: readonly PunchTarget[],
  clear: Clear,
  approaching = false,
) {
  const reach = approaching && p.grounded ? 1.83 : 1.32
  const fx = -Math.sin(p.yaw),
    fz = Math.cos(p.yaw)
  let best: PunchTarget | undefined,
    score = Infinity
  if (p.y < 0 || Math.abs(p.pitch) > 1.08) return
  for (const person of people) {
    const dx = person.x - p.x,
      dz = person.z - p.z
    const d2 = dx * dx + dz * dz
    if (d2 > reach * reach) continue
    const forward = dx * fx + dz * fz
    const across = Math.abs(dx * fz - dz * fx)
    const hand = p.y + 0.47 + Math.sin(p.pitch) * 0.55
    if (hand < person.y + 0.32 || hand > person.y + person.height + 0.14) continue
    if (forward < 0.06 || forward < Math.sqrt(d2) * (approaching ? 0.45 : 0.71)) continue
    if (across > (approaching ? 1.14 : 0.56)) continue
    const cost = d2 + across * across * 1.5
    if (cost < score && clear(p, person)) {
      best = person
      score = cost
    }
  }
  return best
}

// One contact per swing regardless of render rate. A whiff breaks the chain.
// Buffer a tap made during recovery. Holding the key repeats automatically.
export function punches() {
  const duration = 0.46
  let current: Swing | undefined
  let left = false,
    pending = false,
    streak = 0,
    rest = 0
  let focus = 0,
    shock = 0,
    cooldown = 0
  let impacts = 0
  function reset() {
    left = pending = false
    current = undefined
    streak = rest = focus = shock = cooldown = impacts = 0
  }
  function press() {
    if (!current || current.phase > 0.48) pending = true
  }
  function start() {
    current = { phase: 0, left, power: [1, 1.18, 1.65][streak] }
    pending = false
    left = !left
    rest = 0
  }
  function step(dt: number, held: boolean, contact: (s: Swing) => boolean) {
    if (!Number.isFinite(dt) || dt <= 0) return
    shock *= Math.exp(-dt * 15)
    cooldown = Math.max(0, cooldown - dt)
    if (!current && cooldown <= 0 && (pending || held)) start()
    if (current) {
      const prev = current.phase
      current.phase += dt / duration
      if (prev < 0.4 && current.phase >= 0.4) {
        const connected = contact(current)
        if (connected) {
          impacts++
          shock = current.power
        }
        streak = connected ? (streak + 1) % 3 : 0
      }
      if (current.phase >= 1) {
        if (current.power > 1.4) cooldown = 0.19
        current = undefined
      }
    } else {
      rest += dt
      if (rest > 0.37) {
        streak = 0
        left = false
      }
    }
    const framed = current || (rest < 0.26 && focus > 0)
    focus += ((framed ? 1 : 0) - focus) * (1 - Math.exp(-dt * (framed ? 11 : 5)))
    if (focus < 0.001) focus = 0
  }
  function approach(
    p: Player,
    target: PunchTarget | undefined,
    dt: number,
    forward: number,
    strafe: number,
  ) {
    if (!target || !current || forward < 0 || strafe) return forward
    const dx = target.x - p.x,
      dz = target.z - p.z
    const turn = Math.atan2(-dx, dz) - p.yaw
    const limit = dt * 6
    p.yaw += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -limit, limit)
    if (!p.grounded) return forward
    // The last fraction of the stride decelerates before the toes overlap.
    const distance = Math.hypot(dx, dz)
    const step = clamp((distance - 0.86) / 0.24, 0, 1)
    return current.phase <= 0.45 ? step : Math.min(forward, step)
  }
  return {
    press,
    step,
    reset,
    approach,
    get busy() {
      return !!current || pending
    },
    get pose() {
      return current
    },
    get focus() {
      return focus
    },
    get shock() {
      return shock
    },
    get impacts() {
      return impacts
    },
    get streak() {
      return streak
    },
  }
}
