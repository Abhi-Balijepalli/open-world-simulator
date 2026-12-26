import { elevation } from './elevation.ts'
import { grid, shorelines, bedHeight } from './bathymetry.ts'
import { propel, cruise, gravity, airDrag } from './propulsion.ts'
import { constrain, margin } from './flightArea.ts'
export { grid, shorelines }
// Local meters. Grid south follows the approximate downtown avenue bearing.
export const rad = Math.PI / 180
export const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x))
function point(name: string, lat: number, lon: number, h: number) {
  return { name, ...grid(lat, lon), h }
}
export const sites = [
  point('Space Needle', 47.6205, -122.3493, 184),
  point('Pike Place Market', 47.608544, -122.340667, 18),
  point('Columbia Center', 47.6049, -122.3303, 284),
  point('Great Wheel', 47.606145, -122.342487, 53),
  point('Climate Pledge Arena', 47.6221, -122.354, 45),
  point('Smith Tower', 47.6019, -122.3318, 148),
  point('Rainier Square', 47.609, -122.3355, 259),
  point('1201 Third Avenue', 47.6077, -122.3367, 235),
]
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
// NAVD88 meters. Keep mapped piers above the simplified zero-height tidal plane.
export function terrainHeight(x: number, z: number) {
  return Math.max(1.6, elevation(x, z, 1.6))
}
export const ground = terrainHeight(0, 0)
// Land exteriors and their holes share one parity rule between physics,
// the terrain alpha mask and the navigation chart. Lake Union now connects
// through the Ship Canal and Salmon Bay in the same shoreline.
export const mainland = shorelines[0]
export type Point = { x: number; z: number }
export function inside(ring: Point[], p: Point) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j]
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x)
      inside = !inside
  }
  return inside
}
// Store only edges crossing each 50m band for fast water contact checks.
const edges = new Map<number, [Point, Point][]>()
for (const ring of shorelines)
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length]
    for (
      let band = Math.floor(Math.min(a.z, b.z) / 50);
      band <= Math.floor(Math.max(a.z, b.z) / 50);
      band++
    ) {
      if (!edges.has(band)) edges.set(band, [])
      edges.get(band)!.push([a, b])
    }
  }
export function land(x: number, z: number) {
  let hit = false
  for (const [a, b] of edges.get(Math.floor(z / 50)) ?? []) {
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) hit = !hit
  }
  return hit
}
// Endpoints alone miss a pilot cutting across the corner of a pier. Sweep
// the water-side step against the exact edges used by land(), including
// short spans at canal bends. High passes clear the top of the wall.
export function shoreCrossing(p: Point, x: number, z: number, clears?: (t: number) => boolean) {
  const dx = x - p.x,
    dz = z - p.z
  const last = Math.floor(Math.max(p.z, z) / 50)
  let first = Infinity
  let tangent: (Point & { t: number }) | undefined
  for (let band = Math.floor(Math.min(p.z, z) / 50); band <= last; band++) {
    for (const [a, b] of edges.get(band) ?? []) {
      const ex = b.x - a.x,
        ez = b.z - a.z
      const det = dx * ez - dz * ex
      if (Math.abs(det) < 1e-10) continue
      const ax = a.x - p.x,
        az = a.z - p.z
      const t = (ax * ez - az * ex) / det
      if (t < 0 || t > 1 || t >= first) continue
      const u = (ax * dz - az * dx) / det
      if (u < 0 || u > 1) continue
      // A spawn exactly on the water side may move away from the edge.
      if (t === 0 && !land(p.x + dx * 1e-6, p.z + dz * 1e-6)) continue
      if (clears?.(t)) continue
      first = t
      const length = Math.hypot(ex, ez)
      tangent = { x: ex / length, z: ez / length, t }
    }
  }
  return tangent
}
function seawall(p: Player, x: number, z: number, dt: number, height: typeof terrainHeight) {
  return shoreCrossing(p, x, z, (t) => {
    const y = p.y + p.vy * dt * t
    return y >= 0 && y >= height(p.x + (x - p.x) * t, p.z + (z - p.z) * t) + sole
  })
}

export type Block = { x: number; z: number; w: number; d: number; h: number }
export const sole = 1.02
export function spawn() {
  return {
    x: -146,
    y: 185,
    z: -275,
    yaw: -0.158,
    pitch: -0.149,
    speed: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    // Net powered acceleration before contact, without hover trim or impact impulses.
    ax: 0,
    ay: 0,
    az: 0,
    grounded: false,
  }
}
export type Player = ReturnType<typeof spawn>
export function move(
  p: Player,
  forward: number,
  strafe: number,
  vertical: number,
  boost: boolean,
  dt: number,
  brake = false,
  freefall = false,
  surfaceHeight = terrainHeight,
  assisted = false,
) {
  if (dt <= 0) return
  const wet = p.y < 0
  if (wet) p.grounded = false
  const walking = p.grounded && vertical <= 0
  const density = Math.exp(-Math.max(0, p.y) / 8500)
  const speed = walking
    ? boost
      ? 7.1
      : 2.25
    : wet
      ? boost
        ? 40
        : 13
      : boost
        ? 370 + (1 - density) * 70
        : cruise
  const pitch = walking ? 0 : p.pitch
  const c = Math.cos(p.yaw),
    s = Math.sin(p.yaw)
  const dx = -s * Math.cos(pitch) * forward - c * strafe
  const dz = c * Math.cos(pitch) * forward - s * strafe
  const dy = walking ? 0 : vertical + Math.sin(pitch) * forward
  const scale = brake ? 0 : speed / Math.max(1, Math.hypot(dx, dy, dz))
  if (freefall && !walking && !wet && !brake) {
    p.ax = p.ay = p.az = 0
    const drag = 1 / (1 + Math.hypot(p.vx, p.vy, p.vz) * density * airDrag * dt)
    p.vx *= drag
    p.vz *= drag
    p.vy = (p.vy - gravity * dt) * drag
  } else if (walking) {
    // Foot traction does not drive the flight nozzles.
    p.ax = p.ay = p.az = 0
    const traction = 1 - Math.exp(-dt / (brake ? 0.055 : 0.09))
    p.vx += (dx * scale - p.vx) * traction
    p.vy = 0
    p.vz += (dz * scale - p.vz) * traction
  } else {
    propel(p, dx * scale, dy * scale, dz * scale, dt, density, wet, boost, brake)
  }
  const vx = p.vx,
    vz = p.vz
  constrain(p, dt)
  // A clipped velocity isn't a brake impulse. Release the blocked part
  // of the spool while preserving the thrust along the boundary.
  if (p.vx !== vx || p.vz !== vz) {
    const bx = vx - p.vx,
      bz = vz - p.vz
    const blocked = Math.max(0, (p.ax * bx + p.az * bz) / (bx * bx + bz * bz))
    p.ax -= blocked * bx
    p.az -= blocked * bz
  }
  let x = p.x + p.vx * dt
  let z = p.z + p.vz * dt
  let nextLand = land(x, z)
  if ((p.x !== x || p.z !== z) && !land(p.x, p.z)) {
    const edge = seawall(p, x, z, dt, surfaceHeight)
    if (edge || (nextLand && p.y < surfaceHeight(x, z) + sole)) {
      // Preserve a glancing approach along the quay, but stop nose-first
      // hits. A second edge may cap this slide in a concave inlet.
      const along = edge ? p.vx * edge.x + p.vz * edge.z : 0
      const slide = edge && Math.abs(along) > 0.5 * Math.hypot(p.vx, p.vz)
      const sx = p.x + (slide ? along * edge.x * dt : 0),
        sz = p.z + (slide ? along * edge.z * dt : 0)
      const clear =
        slide &&
        margin({ x: sx, z: sz }).distance >= 0 &&
        !land(sx, sz) &&
        !seawall(p, sx, sz, dt, surfaceHeight)
      p.vx = clear ? along * edge.x : 0
      p.vz = clear ? along * edge.z : 0
      x = clear ? sx : p.x
      z = clear ? sz : p.z
      nextLand = false
      p.ax = p.az = 0
    }
  }
  if (x === p.x) p.vx = 0
  if (z === p.z) p.vz = 0
  p.x = x
  p.z = z
  p.y += p.vy * dt
  // A landing requested inside the physical stopping distance can still
  // touch the water at speed. Only F arrests descent at the interface.
  if (assisted && !wet && !nextLand && p.y < 0) p.y = p.vy = p.ay = 0
  // The wet floor supports a dive without switching on land traction.
  // Skip depth queries during flight above open water.
  const floor = nextLand
    ? surfaceHeight(p.x, p.z) + sole
    : p.y < 0
      ? bedHeight(p.x, p.z) + sole
      : -Infinity
  if (wet && !vertical && !forward && !brake && p.y < 0 && p.y > -1.6) {
    // Trim to neutral buoyancy once the suit is fully immersed. Close to
    // the surface the remaining lift eases the pilot into a floating rest.
    const lift = clamp((p.y + 1.6) / 0.8, 0, 1)
    p.y += lift * Math.min(1.25, -p.y * 1.6) * dt
    // Settle on the surface instead of hovering at a negative submillimeter depth.
    if (p.y > -0.01 && p.y < 0 && Math.abs(p.vy) < 0.01) {
      p.y = 0
      p.vy = 0
    }
  }
  p.grounded = floor > 0 && p.y <= floor + (walking ? 0.28 : 0.00001) && vertical <= 0
  if (p.grounded || p.y < floor || p.y >= 18000) {
    p.y = p.grounded ? floor : clamp(p.y, floor, 18000)
    p.vy = p.ay = 0
    if (p.grounded) p.ax = p.az = 0
  }
  if (!wet && p.y < 0) {
    // Initial water impact dissipates most kinetic energy before submerged drag.
    p.ax = p.ay = p.az = 0
    p.vx *= 0.22
    p.vz *= 0.22
    p.vy *= 0.22
  }
  p.speed = Math.hypot(p.vx, p.vy, p.vz)
  if (p.speed < 0.003) p.speed = p.vx = p.vy = p.vz = 0
}
