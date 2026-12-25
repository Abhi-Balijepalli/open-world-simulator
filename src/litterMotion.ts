import type { GutterKind } from './gutter.ts'

export type Loose = {
  x: number
  y: number
  z: number
  yaw: number
  kind: 'bag' | 'cup' | 'can' | 'carton' | GutterKind
  tilt?: number
}

type Floor = (x: number, z: number) => number | undefined
type Spawn = { x: number; z: number; last: number; peak: number }
type Motion = {
  spawn: Spawn
  dx: number
  dz: number
  speed: number
  vertical: number
  airborne: boolean
  height: number
  ground: number
  travel: number
  spin: number
}

// Launch speeds (m/s), air drag (1/s), rolling/sliding resistance (m/s²),
// normal restitution and the distance from the model origin to its roll axis.
const response = {
  cup: { speed: 2.08, lift: 2.16, drag: 1.08, friction: 3.5, bounce: 0.26, radius: 0.05 },
  can: { speed: 2.24, lift: 1.15, drag: 0.49, friction: 2.35, bounce: 0.39, radius: 0.033 },
  carton: { speed: 1.72, lift: 1.64, drag: 1.27, friction: 5.7, bounce: 0.17, radius: 0.076 },
  bottle: { speed: 2.01, lift: 1.24, drag: 0.57, friction: 2.5, bounce: 0.32, radius: 0.034 },
  receipt: { speed: 2.14, lift: 2.58, drag: 2.18, friction: 5.3, bounce: 0.09, radius: 0.038 },
  wrapper: { speed: 2.12, lift: 2.35, drag: 1.65, friction: 4.6, bounce: 0.15, radius: 0.044 },
  leaf: { speed: 2.2, lift: 2.83, drag: 2.73, friction: 6.1, bounce: 0.08, radius: 0.052 },
}

export function litterMotion() {
  const moving = new Map<Loose, Motion>()
  let origins = new WeakMap<Loose, Spawn>()
  let now = 0

  function kick(items: readonly Loose[], x: number, y: number, z: number, strength: number) {
    if (!Number.isFinite(x + y + z + strength) || strength <= 0) return
    for (const item of items) {
      if (item.kind === 'bag' || !Number.isFinite(item.x + item.y + item.z + item.yaw)) continue
      const x0 = item.x - x,
        z0 = item.z - z
      const d2 = x0 * x0 + z0 * z0
      if (d2 >= 2.3 ** 2 || Math.abs(y - item.y) > 0.65) continue
      const force = Math.min(1, strength) * (1 - d2 / 2.3 ** 2)
      if (force < 0.065) continue
      let spawn = origins.get(item)
      if (!spawn) {
        spawn = { x: item.x, z: item.z, last: -Infinity, peak: 0 }
        origins.set(item, spawn)
      }
      // Two nozzles may report contact on every frame. Treat continuous
      // wash as one impulse, allowing a stronger landing to supersede it.
      if (now - spawn.last > 0.32) spawn.peak = 0
      spawn.last = now
      if (spawn.peak && force < spawn.peak + 0.2) continue
      spawn.peak = force
      const model = response[item.kind]
      const distance = Math.sqrt(d2)
      const dx = distance ? x0 / distance : Math.cos(item.yaw)
      const dz = distance ? z0 / distance : Math.sin(item.yaw)
      const previous = moving.get(item)
      const energy = Math.sqrt(force)
      const spin = Math.sin(item.yaw) * dx + Math.cos(item.yaw) * dz >= 0 ? 1 : -1
      moving.set(item, {
        spawn,
        dx,
        dz,
        speed: model.speed * energy,
        vertical: model.lift * energy,
        airborne: true,
        height: previous?.height ?? item.y,
        ground: previous?.ground ?? item.y,
        travel: 0,
        spin,
      })
    }
  }

  function stop(item: Loose) {
    const body = moving.get(item)
    if (!body) return
    item.y = body.ground
    item.tilt = 0
    moving.delete(item)
  }

  function step(dt: number, floor: Floor) {
    if (!Number.isFinite(dt) || dt <= 0) return
    now += dt
    for (const [item, b] of moving) {
      if (item.kind === 'bag') {
        stop(item)
        continue
      }
      const m = response[item.kind]
      const flat = item.kind === 'leaf' || item.kind === 'receipt' || item.kind === 'wrapper'
      // At most 19 mm between support samples even on a long frame. Stop
      // at the last valid point above a curb, wall or the local travel limit.
      const time = Math.min(2, dt)
      const steps = Math.ceil(time * 120)
      const h = time / steps
      for (let i = 0; i < steps; i++) {
        if (b.speed > 0) {
          const run = b.speed * h
          const x = item.x + b.dx * run,
            z = item.z + b.dz * run
          const ground = floor(x, z)
          if (
            ground === undefined ||
            !Number.isFinite(ground) ||
            Math.abs(ground - b.ground) > 0.05 ||
            (x - b.spawn.x) ** 2 + (z - b.spawn.z) ** 2 > 1.4 ** 2
          ) {
            b.speed = 0
          } else {
            item.x = x
            item.z = z
            b.ground = ground
            b.travel += run
            item.yaw += b.spin * run * (item.kind === 'can' ? 1.35 : 4.2)
          }
        }
        if (b.airborne) {
          // Paper takes longer to fall as its broad face catches the air.
          const gravity = flat ? 9.81 + b.vertical * Math.abs(b.vertical) * 1.25 : 9.81
          b.height += h * (b.vertical - gravity * h * 0.5)
          b.vertical -= gravity * h
          if (b.height <= b.ground) {
            b.height = b.ground
            b.vertical = b.vertical < -0.54 ? -b.vertical * m.bounce : 0
            b.airborne = b.vertical > 0
            b.speed *= 0.84
          }
        }
        if (!b.airborne) {
          b.height = b.ground
          b.speed = Math.max(0, b.speed - m.friction * h)
          if (!b.speed) {
            stop(item)
            break
          }
        } else b.speed *= 1 - m.drag * h
        // The model pivots at the bottom. Lift the rolling edge back onto
        // the paving for round containers and the flat carton respectively.
        const tilt =
          flat && b.airborne
            ? b.spin *
              Math.sin(b.travel * 9 + b.vertical * 0.78) *
              Math.min(0.92, (b.height - b.ground) * 8)
            : b.spin *
              Math.sin(b.travel / m.radius) *
              Math.min(0.86, b.speed * (flat ? 0.15 : 0.64))
        const clearance =
          flat || item.kind === 'carton' ? Math.abs(Math.sin(tilt)) : 1 - Math.cos(tilt)
        item.tilt = tilt
        item.y = b.height + m.radius * clearance
      }
    }
  }

  function reset() {
    for (const item of moving.keys()) stop(item)
    origins = new WeakMap()
    now = 0
  }

  return {
    kick,
    step,
    stop,
    reset,
    get active() {
      return moving.size > 0
    },
  }
}
