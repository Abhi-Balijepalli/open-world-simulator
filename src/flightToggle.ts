import { cruise } from './propulsion.ts'
import { clamp, land, sole, terrainHeight, type Player } from './world.ts'

// The pilot stays under the regular movement and collision solver. During
// assistance, move() receives zero steering and no boost, even for Shift+F.
const liftHeight = 2.45
const duration = 0.5
const surfaceTolerance = 0.0001
const stopped = 0.05
const descentSpeed = 14

export function flightToggle(surface = terrainHeight) {
  let mode: 'lift' | 'land' | 'heavy' | undefined
  let start = 0
  let elapsed = 0
  let braking = false

  function reset() {
    mode = undefined
    braking = false
  }

  function toggle(p: Player, heavy = false) {
    if (p.y < 0) return reset()
    // Water has no ground collider. Treat a settled surface hover like
    // a landing for F without enabling walking on water.
    const afloat =
      p.y < surfaceTolerance && !land(p.x, p.z) && Math.hypot(p.vx, p.vy, p.vz) < stopped
    mode = p.grounded || afloat ? 'lift' : heavy ? 'heavy' : 'land'
    braking = mode !== 'lift' && (Math.hypot(p.vx, p.vz) > stopped || Math.abs(p.vy) > descentSpeed)
    start = p.y
    elapsed = 0
  }

  function vertical(p: Player, dt: number) {
    if (!mode || dt <= 0) return 0
    if (p.y < 0 || (p.grounded && (mode !== 'lift' || elapsed > 0))) {
      reset()
      return 0
    }
    elapsed += dt
    // Request a vertical speed. The same thrust and steering limits
    // govern manual flight, an interrupted dive and both landing modes.
    const motor = (vy: number) => clamp(vy / cruise, -1, 1)
    if (mode === 'lift') {
      const u = Math.min(1, elapsed / duration)
      const y = start + liftHeight * u * u * (3 - 2 * u)
      if (elapsed > duration + 1e-8 || p.y >= 18000) {
        if (Math.abs(p.vy) < 0.003 || p.y >= 18000) reset()
        return motor(0)
      }
      // Make the first airborne frame register with the takeoff animation.
      return motor(clamp((y - p.y) / dt, u < 0.1 ? 0.5 : 0, 9))
    }

    // Steering and vertical trim share one thrust budget. Arrest the
    // actual lateral drift first, leaving full authority for the flare
    // even after a boost just above the water.
    if (braking) {
      if (Math.hypot(p.vx, p.vy, p.vz) > stopped) return motor(0)
      braking = false
    }
    const heavy = mode === 'heavy'
    const limit = heavy ? 41 : descentSpeed
    if (!land(p.x, p.z)) {
      // There is no solid collider at sea level. Reserve braking distance
      // and settle at the waterline without issuing a dive command.
      if (p.y < surfaceTolerance && Math.abs(p.vy) < stopped) {
        reset()
        return motor(0)
      }
      return motor(-Math.min(limit, Math.sqrt(70 * p.y), p.y / (2 * dt)))
    }

    const clearance = Math.max(0, p.y - surface(p.x, p.z) - sole)
    // Remain below the 18 m/s hard-landing trigger even on an unexpected
    // roof. For a deliberate heavy landing cross that trigger from a hover.
    if (!heavy) return -Math.min(limit, Math.sqrt(3.2 + 34 * clearance)) / cruise
    const target = -Math.min(limit, Math.sqrt(22 ** 2 + 42 * clearance))
    return motor(target + (p.vy - target) * Math.exp(-24 * dt))
  }

  return {
    toggle,
    reset,
    vertical,
    get braking() {
      return braking
    },
    get active() {
      return mode !== undefined
    },
  }
}
