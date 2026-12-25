import type { Player } from './world.ts'

// Metres, seconds and thrust per unit mass. Hover trim counters gravity
// and steady drag. Only the remaining thrust can steer or change speed.
export const cruise = 62
export const gravity = 9.81
export const airDrag = 0.00155

// Acceleration budget (m/s²) and spool rate (m/s³).
const cruiseJet = { thrust: 208, rise: 2250 }
const boostJet = { thrust: 625, rise: 4800 }
const arrest = { thrust: 1010, rise: 18000 }
const coast = { thrust: 345, rise: 7200 }
const swim = { thrust: 148, rise: 3600 }
const dive = { thrust: 235, rise: 3600 }

export function propel(
  p: Player,
  tx: number,
  ty: number,
  tz: number,
  dt: number,
  density: number,
  wet: boolean,
  boost: boolean,
  brake: boolean,
) {
  const dx = tx - p.vx,
    dy = ty - p.vy,
    dz = tz - p.vz
  const gap = Math.hypot(dx, dy, dz)
  if (!gap) {
    p.ax = p.ay = p.az = 0
    return
  }
  const x = dx / gap,
    y = dy / gap,
    z = dz / gap
  const speed = Math.hypot(p.vx, p.vy, p.vz)
  // Release coasts to a hover. A brake command engages both pairs
  // of jets even when the pilot is already holding boost.
  const jets = wet
    ? brake || boost
      ? dive
      : swim
    : brake
      ? arrest
      : !tx && !ty && !tz
        ? coast
        : boost
          ? boostJet
          : cruiseJet
  const power = jets.thrust + (jets === coast ? 0.24 * speed : 0)
  const rise = jets.rise

  // Solve |a*direction + drag + gravity| <= power. The transverse
  // load spends part of the same budget in a bank. Drag assists a
  // reversal, opposes a climb and falls off with air density.
  const drag = speed * (wet ? 0.029 : airDrag * density)
  const rx = drag * p.vx,
    ry = drag * p.vy + (wet ? 0 : gravity),
    rz = drag * p.vz
  const load = rx * x + ry * y + rz * z
  const across = Math.max(0, rx * rx + ry * ry + rz * rz - load * load)
  const available = Math.max(0, Math.sqrt(Math.max(0, power * power - across)) - load)

  // Only thrust already aligned with this correction carries over.
  // Ramp up at bounded jerk, and reserve enough speed error to spool
  // down at the same rate before reaching the requested velocity.
  const prior = Math.max(0, p.ax * x + p.ay * y + p.az * z)
  const step = rise * dt
  const ramp = prior + step
  const taper = Math.sqrt(2 * rise * gap + step * step * 0.25) - step * 0.5
  // Keep vertical trim immediately available for short lift and
  // touchdown corrections. Full-speed ascents still spool up normally.
  const trim = !tx && !tz && ty && Math.abs(ty) < cruise && !wet
  const reserve = trim ? 112 : p.grounded ? 65 : 0
  const advance = Math.min(gap, dt * Math.min(available, Math.max(reserve, Math.min(ramp, taper))))
  const accel = advance / dt
  p.ax = x * accel
  p.ay = y * accel
  p.az = z * accel
  if (advance === gap) {
    p.vx = tx
    p.vy = ty
    p.vz = tz
  } else {
    p.vx += x * advance
    p.vy += y * advance
    p.vz += z * advance
  }
}
