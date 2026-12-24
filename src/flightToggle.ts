import { clamp, land, sole, terrainHeight, type Player } from './world.ts'

// The pilot stays under the regular movement and collision solver. During
// assistance, move() receives zero steering and no boost, even for Shift+F.
const cruise = 62
const response = 0.16
const liftHeight = 2.45
const duration = 0.5

export function flightToggle(surface = terrainHeight) {
  let mode: 'lift' | 'land' | 'heavy' | undefined
  let start = 0
  let elapsed = 0
  let brakeTime = 0

  function reset() {
    mode = undefined
  }

  function toggle(p: Player, heavy = false) {
    if (p.y <= 0) return reset()
    mode = p.grounded ? 'lift' : heavy ? 'heavy' : 'land'
    start = p.y
    elapsed = 0
    brakeTime = Math.min(0.52, Math.hypot(p.vx, p.vz) / 50)
  }

  function vertical(p: Player, dt: number) {
    if (!mode || dt <= 0) return 0
    if (p.y < 0 || (p.grounded && (mode !== 'lift' || elapsed > 0))) {
      reset()
      return 0
    }
    elapsed += dt
    // Invert the exponential motor response for a desired end-of-step
    // velocity. Thrust stays bounded, including after an interrupted dive.
    const motor = (vy: number) =>
      clamp((p.vy + (vy - p.vy) / -Math.expm1(-dt / response)) / cruise, -1, 1)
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

    const heavy = mode === 'heavy'
    const limit = heavy ? 41 : 14
    if (!land(p.x, p.z)) {
      // There is no solid collider at sea level. Reserve braking distance
      // and settle at the waterline without issuing a dive command.
      if (p.y < 0.0001 && Math.abs(p.vy) < 0.05) {
        reset()
        return motor(0)
      }
      return motor(-Math.min(limit, Math.sqrt(180 * p.y), p.y / (2 * dt)))
    }

    if (elapsed < brakeTime) return motor(0)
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
    get active() {
      return mode !== undefined
    },
  }
}
