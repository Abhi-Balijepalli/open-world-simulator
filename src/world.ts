import water from '../data/water.json' with { type: 'json' }
// Local meters. Grid south follows the approximate downtown avenue bearing.
export const rad = Math.PI / 180
export const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x))
export function grid(lat: number, lon: number) {
  const e = (lon + 122.3493) * 75000,
    s = (47.6205 - lat) * 111200
  return { x: e * Math.cos(Math.PI / 6) - s * 0.5, z: e * 0.5 + s * Math.cos(Math.PI / 6) }
}
function point(name: string, lat: number, lon: number, h: number) {
  return { name, ...grid(lat, lon), h }
}
export const sites = [
  point('Space Needle', 47.6205, -122.3493, 184),
  point('Pike Place Market', 47.6095, -122.3425, 24),
  point('Columbia Center', 47.6049, -122.3303, 284),
  point('Great Wheel', 47.6062, -122.3425, 54),
  point('Climate Pledge Arena', 47.6221, -122.354, 45),
  point('Smith Tower', 47.6019, -122.3318, 148),
  point('Rainier Square', 47.609, -122.3355, 259),
  point('1201 Third Avenue', 47.6077, -122.3367, 235),
]
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export const ground = 12
// Open the clip edges into an offshore background beyond the surveyed rectangle.
const coast = water[0].map(([lat, lon]) => grid(lat, lon))
export const mainland = [
  { x: -2200, z: -3400 },
  coast.at(-1)!,
  ...coast.slice(0, -2),
  { x: -1180, z: 5800 },
  { x: 4900, z: 5800 },
  { x: 4900, z: -3400 },
]
export const lake = water[1].map(([lat, lon]) => grid(lat, lon))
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
for (const ring of [mainland, lake])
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
export type Block = { x: number; z: number; w: number; d: number; h: number }
export function spawn() {
  return { x: -230, y: 246, z: -460, yaw: 0.036, pitch: -0.19, speed: 0 }
}
export type Player = ReturnType<typeof spawn>
export function move(
  p: Player,
  forward: number,
  strafe: number,
  vertical: number,
  boost: boolean,
  dt: number,
) {
  const start = { x: p.x, y: p.y, z: p.z }
  const wet = p.y < 0
  const rate = wet ? (boost ? 40 : 13) : boost ? 310 : 62
  const scale = rate / Math.max(1, Math.hypot(forward, strafe, vertical))
  const vx = (-Math.sin(p.yaw) * Math.cos(p.pitch) * forward - Math.cos(p.yaw) * strafe) * scale
  const vz = (Math.cos(p.yaw) * Math.cos(p.pitch) * forward - Math.sin(p.yaw) * strafe) * scale
  const vy = (Math.sin(p.pitch) * forward + vertical) * scale
  const x = clamp(p.x + vx * dt, -5000, 4750),
    z = clamp(p.z + vz * dt, -3200, 5500)
  if (p.y >= ground + 2 || !land(x, z)) {
    p.x = x
    p.z = z
  }
  p.y = clamp(p.y + vy * dt, land(p.x, p.z) ? ground + 2 : -95, 18000)
  p.speed = dt ? Math.hypot(p.x - start.x, p.y - start.y, p.z - start.z) / dt : 0
}
