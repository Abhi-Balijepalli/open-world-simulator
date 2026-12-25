import type { LitterKind } from './litterModels.ts'
import { random, sole, type Player } from './world.ts'

type Ground = { x: number; y: number; z: number }
export type Basket = Ground & { dx: number; dz: number; setting: 'bench' | 'stop' | 'street' }
export type Piece = Ground & {
  kind: LitterKind
  yaw: number
  tilt?: number
  size: number
  disposed: boolean
}
export type Site = Basket & { pieces: Piece[] }
export const labels: Record<LitterKind, string> = {
  bag: 'trash bag',
  cup: 'coffee cup',
  can: 'drink can',
  carton: 'takeout box',
}
export const heights = { bag: 0.645, cup: 0.1, can: 0.066, carton: 0.255 }

// The approach side of a campus basket is free. Its other side has a bench.
// At transit stops leave room for the shelter on one end and the kiosk on the other.
const spread: [LitterKind, number, number][] = [
  ['bag', -0.86, 0.03],
  ['carton', -1.83, 0.39],
  ['can', -2.64, 0.39],
  ['cup', -1.13, 1.06],
]
const transit: typeof spread = [
  ['bag', 0.8, 0.09],
  ['carton', -0.95, 0.16],
  ['can', -1.3, 0.86],
  ['cup', 0.67, 1.01],
]
export function curbLitter(
  baskets: Basket[],
  ground: (x: number, z: number) => number | undefined,
) {
  return baskets.map((b): Site => {
    const rand = random(Math.imul(Math.round(b.x * 100), 72851) ^ Math.round(b.z * 100))
    const pieces: Piece[] = []
    const demo = Math.hypot(b.x + 139.977, b.z - 141.7) < 0.35
    const cluster = b.setting === 'stop' || demo
    const full = cluster || rand() < 0.13
    for (const [kind, u, v] of b.setting === 'stop' ? transit : spread) {
      // Most blocks have a stray small item or two. Only a minority have
      // a whole set waiting for collection.
      if (!full && rand() > (kind === 'bag' ? 0.15 : 0.49)) continue
      const along = (u + (rand() - 0.5) * 0.29) * (b.setting === 'street' && rand() < 0.5 ? -1 : 1)
      const side = v + (rand() - 0.5) * 0.24
      const x = b.x + along * b.dx - side * b.dz
      const z = b.z + along * b.dz + side * b.dx
      const y = ground(x, z)
      if (y === undefined || Math.abs(y - b.y) > 0.53) continue
      if (pieces.some((q) => (x - q.x) ** 2 + (z - q.z) ** 2 < 0.5 ** 2)) continue
      pieces.push({
        x,
        y,
        z,
        kind,
        disposed: false,
        yaw: rand() * Math.PI * 2,
        size: 0.91 + rand() * 0.16,
      })
    }
    return { ...b, pieces }
  })
}

type Pilot = Pick<Player, 'x' | 'y' | 'z' | 'yaw' | 'grounded' | 'speed'>
type Clear = (p: Pilot, to: Ground, bin: boolean) => boolean
export const pickRange = 2.55
export const throwRange = 4.65
export function canCollect(p: Pilot) {
  return p.grounded && p.y > 0 && p.speed < 8
}

// Score in the player's frame, independent of the chase camera's distance.
// The nearest object at your feet stays reachable when you walk over it.
export function pickupTarget(p: Pilot, pieces: readonly Piece[], clear: Clear, range = pickRange) {
  if (!canCollect(p)) return
  let best = Infinity,
    target: Piece | undefined
  const dx = -Math.sin(p.yaw),
    dz = Math.cos(p.yaw)
  for (const q of pieces) {
    const x = q.x - p.x,
      z = q.z - p.z,
      d2 = x * x + z * z
    if (q.disposed || d2 > range ** 2 || Math.abs(q.y + sole - p.y) > 0.82) continue
    const forward = dx * x + dz * z
    if (forward < -0.7) continue
    const score = d2 - 0.65 * forward + 1.7 * (x * dz - z * dx) ** 2
    if (score < best && clear(p, q, false)) {
      best = score
      target = q
    }
  }
  return target
}

export function basketTarget(p: Pilot, sites: readonly Site[], clear: Clear) {
  if (!canCollect(p)) return
  let best = throwRange ** 2,
    target: Site | undefined
  for (const b of sites) {
    const d2 = (b.x - p.x) ** 2 + (b.z - p.z) ** 2
    if (d2 <= best && Math.abs(p.y - sole - b.y) < 1.2 && clear(p, b, true)) {
      best = d2
      target = b
    }
  }
  return target
}

// Reach the mouth from above. The liner arrests horizontal motion inside
// the rim and gravity finishes the drop before the pickup is credited.
export function throwPath(start: Ground, target: Basket) {
  const dx = target.x - start.x,
    dz = target.z - start.z
  const duration = 0.63 + Math.min(5, Math.hypot(dx, dz)) * 0.059
  const y = target.y + 1.105
  const g = 9.81
  const vy = (y - start.y) / duration + (g * duration) / 2
  return (t: number) => {
    const u = Math.min(1, t / duration)
    return {
      x: start.x + dx * u,
      z: start.z + dz * u,
      y: start.y + vy * t - (g * t * t) / 2,
      progress: u,
      done: t >= duration && start.y + vy * t - (g * t * t) / 2 <= target.y + 0.13,
    }
  }
}
