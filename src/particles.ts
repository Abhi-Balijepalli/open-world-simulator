import { terrainHeight, land, random } from './world.ts'
export type Material =
  'panel' | 'concrete' | 'glass' | 'steel' | 'dust' | 'smoke' | 'spray' | 'spark' | 'bubble'
export type Particle = {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  size: number
  age: number
  life: number
  kind: Material
  spin: number
  sleep: boolean
  support?: number
  restHeight?: number
  slopeX?: number
  slopeZ?: number
  source: number
  mass: number
}
// Representative fragments. Mass (kg), quadratic drag coefficient in air,
// restitution, fraction of tangential speed retained, extent (m), lifetime (s).
const properties: Record<Material, [number, number, number, number, number, number]> = {
  panel: [215, 0.31, 0.16, 0.44, 2.35, 19],
  concrete: [95, 0.14, 0.23, 0.51, 0.91, 24],
  steel: [160, 0.09, 0.32, 0.69, 1.5, 20],
  glass: [1.2, 0.032, 0.36, 0.71, 0.42, 3],
  dust: [0.001, 0.000089, 0, 0, 4.8, 6.6],
  smoke: [0.0005, 0.000092, 0, 0, 5.8, 8.8],
  spray: [0.005, 0.00012, 0, 0, 0.31, 3],
  spark: [0.003, 0.00005, 0.44, 0.82, 0.075, 0.86],
  bubble: [0.001, 0.00005, 0, 0, 0.12, 4.5],
}
export type SecondaryContact = (q: Particle, from: { x: number; y: number; z: number }) => void

export type SupportHeight = (index: number) => number
export function particleScale(q: Particle) {
  return q.size * Math.max(0, Math.min(1, (q.life - q.age) * 2))
}
export function particleHalfHeight(q: Particle) {
  const half = q.kind === 'glass' ? 0.025 : q.kind === 'panel' || q.kind === 'steel' ? 0.09 : 0.5
  return particleScale(q) * half
}

export function restOn(q: Particle, support: number, height: number) {
  q.support = support
  q.restHeight = height
  q.sleep = true
  q.vx = q.vy = q.vz = 0
  q.y = height + particleHalfHeight(q)
  q.slopeX = q.slopeZ = 0
  if (support < 0 && q.kind !== 'spark' && land(q.x, q.z)) {
    // Cache a local tangent only at rest. Avoid pitching along a cliff at the coast.
    const dx = terrainHeight(q.x + 0.5, q.z) - terrainHeight(q.x - 0.5, q.z)
    const dz = terrainHeight(q.x, q.z + 0.5) - terrainHeight(q.x, q.z - 0.5)
    if (dx * dx + dz * dz < 0.64) {
      q.slopeX = dx
      q.slopeZ = dz
    }
  }
}

export function integrate(
  q: Particle,
  dt: number,
  contact?: SecondaryContact,
  supportHeight?: SupportHeight,
) {
  q.age += dt
  if (q.sleep) {
    if (q.restHeight === undefined) return
    const h =
      q.support !== undefined && q.support >= 0 && supportHeight
        ? supportHeight(q.support)
        : q.restHeight
    if (Number.isFinite(h) && h >= q.restHeight - 0.001) {
      q.restHeight = h
      q.y = h + particleHalfHeight(q)
      return
    }
    // Roof dropped away. Resume gravity in this substep, without injecting momentum.
    q.sleep = false
    q.support = q.restHeight = undefined
  }
  const [mass, drag, bounce, friction] = properties[q.kind]
  const wet = q.y < 0
  const speed = Math.hypot(q.vx, q.vy, q.vz)
  const decay = 1 / (1 + (drag * (wet ? 820 : 1) * speed * dt) / mass)
  q.vx *= decay
  q.vz *= decay
  const acceleration =
    q.kind === 'bubble'
      ? 5
      : q.kind === 'dust'
        ? 0.52
        : q.kind === 'smoke'
          ? 1.5
          : wet
            ? -5.8
            : -9.81
  q.vy = q.vy * decay + acceleration * dt
  const from = contact && q.mass > 60 ? { x: q.x, y: q.y, z: q.z } : undefined
  q.x += q.vx * dt
  q.z += q.vz * dt
  q.y += q.vy * dt
  if (from) contact!(q, from)
  if (q.sleep) return
  if (q.kind === 'dust' || q.kind === 'smoke') {
    // Advect the trailing dust with a light crosswind. Smoke separates
    // upward while the heavy front rolls out across the pavement.
    const blend = dt * (q.kind === 'dust' ? 0.42 : 0.76)
    q.vx += (1.45 + Math.sin(q.spin + q.age * 1.7) - q.vx) * blend
    q.vz += (0.43 + Math.cos(q.spin - q.age) - q.vz) * blend
    if (q.kind === 'dust') q.vy -= q.vy * dt * 0.68
    const floor = terrainHeight(q.x, q.z) + 0.35
    if (q.y < floor && land(q.x, q.z)) {
      q.y = floor
      q.vy = Math.max(0, -q.vy * 0.32)
    }
    return
  }
  if ((q.kind === 'bubble' && q.y >= 0) || (q.kind === 'spray' && q.y <= 0)) q.age = q.life
  const height = land(q.x, q.z) ? terrainHeight(q.x, q.z) : -100
  const floor = height + particleHalfHeight(q)
  if (q.y <= floor) {
    q.y = floor
    if (q.vy >= 0) return
    q.vy *= -bounce
    q.vx *= friction
    q.vz *= friction
    q.spin *= 0.56
    if (q.vy < 0.7 && q.vx * q.vx + q.vz * q.vz < 2.25) restOn(q, -1, height)
  }
}

export function emitter(capacity = 1800) {
  const rand = random(506),
    pool: Particle[] = []
  let cursor = 0
  function emit(
    kind: Material,
    x: number,
    y: number,
    z: number,
    count: number,
    power: number,
    budget = Infinity,
    source = -1,
    shape?: (q: Particle) => void,
  ) {
    const [mass, , , , diameter, lifetime] = properties[kind]
    const start = cursor
    count = Math.min(count, capacity)
    let kinetic = 0
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2
      const v = (0.15 + rand() * 0.85) * power * Math.min(1.4, Math.pow(10 / mass, 0.2))
      const variation = 0.4 + rand()
      const q = pool[cursor] ?? (pool[cursor] = {} as Particle)
      q.x = x
      q.y = y
      q.z = z
      q.vx = Math.cos(a) * v
      q.vz = Math.sin(a) * v
      q.vy = v * (rand() - 0.24 + (kind === 'spray' ? 0.83 : 0))
      q.mass = mass * variation ** 3
      q.age = 0
      q.life = lifetime * (0.65 + rand() * 0.7)
      q.kind = kind
      q.size = diameter * variation
      q.spin = rand() * 6 - 3
      q.sleep = false
      q.support = q.restHeight = q.slopeX = q.slopeZ = undefined
      q.source = source
      shape?.(q)
      kinetic += 0.5 * q.mass * (q.vx * q.vx + q.vy * q.vy + q.vz * q.vz)
      cursor = (cursor + 1) % capacity
    }
    // Adding fragments may increase detail but must never create extra energy.
    if (kinetic > budget) {
      const ratio = Math.sqrt(budget / kinetic)
      for (let i = 0; i < count; i++) {
        const q = pool[(start + i) % capacity]
        q.vx *= ratio
        q.vy *= ratio
        q.vz *= ratio
      }
    }
  }
  return { emit, pool }
}
