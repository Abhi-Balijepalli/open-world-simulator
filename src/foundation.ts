import { inside, terrainHeight, type Point } from './world.ts'

// Heights are measured from grade. Keep the center datum on ordinary lots
// and lower the wall skirt far enough to meet the downhill side.
export function foundation(ring: Point[], x: number, z: number, h: number) {
  const grade = terrainHeight(x, z)
  let low = grade,
    high = grade
  function sample(u: number, v: number) {
    const y = terrainHeight(u, v)
    low = Math.min(low, y)
    high = Math.max(high, y)
  }
  for (const p of ring) sample(p.x, p.z)
  if (high <= grade + h) return { base: grade, bottom: low - 2 }

  // A ridge can cross a long wall or peak inside a roof. Refine only
  // intersecting lots, bounding the cost even for large local imports.
  let west = x,
    east = x,
    north = z,
    south = z
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length]
    west = Math.min(west, a.x)
    east = Math.max(east, a.x)
    north = Math.min(north, a.z)
    south = Math.max(south, a.z)
    const dx = b.x - a.x,
      dz = b.z - a.z
    const n = Math.min(256, Math.ceil(Math.hypot(dx, dz)))
    for (let j = 1; j < n; j++) sample(a.x + (dx * j) / n, a.z + (dz * j) / n)
  }
  const stride = Math.max(1, (east - west) / 200, (south - north) / 200)
  for (let u = west + stride / 2; u < east; u += stride) {
    for (let v = north + stride / 2; v < south; v += stride) {
      if (inside(ring, { x: u, z: v })) sample(u, v)
    }
  }
  // Leave a short upstand above the high side, allowing for paving and
  // sub-meter terrain interpolation. Keep the surveyed height unchanged.
  return { base: high + 0.65 - h, bottom: low - 2 }
}
