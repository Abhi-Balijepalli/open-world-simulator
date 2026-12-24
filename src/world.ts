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
export const shore = (z: number) => -390 - 0.34 * Math.max(0, 1200 - z)
export const land = (x: number, z: number) => x >= shore(z) && x <= 4900 && z >= -3400 && z <= 5800
export type Block = { x: number; z: number; w: number; d: number; h: number }
export function blocks() {
  const list: Block[] = [],
    rand = random(206)
  for (let i = -11; i < 33; i++)
    for (let j = -19; j < 34; j++) {
      const a = i * 150,
        b = j * 170
      if (a < shore(b + 85) + 66 || (Math.abs(b) < 540 && a >= -450 && a <= 150)) continue
      const density = Math.exp(-(((a - 120) / 630) ** 2 + ((b - 2020) / 810) ** 2))
      for (const dx of [-32, 32])
        for (const dz of [-38, 38]) {
          const x = a + dx,
            z = b + dz
          if (sites.some((p) => Math.abs(p.x - x) < 73 && Math.abs(p.z - z) < 78) || rand() < 0.08)
            continue
          const h =
            9 + rand() ** 2 * (38 + 155 * density + (Math.abs(a) < 550 && b > 350 && b < 1650 ? 75 : 0))
          list.push({ x, z, w: 39 + rand() * 20, d: 44 + rand() * 24, h })
        }
    }
  return list
}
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
