import coastlines from '../data/shoreline.json' with { type: 'json' }

// Shared local projection, rotated thirty degrees from true north.
export function grid(lat: number, lon: number) {
  const e = (lon + 122.3493) * 75171.005,
    s = (47.6205 - lat) * 111182.946
  return { x: e * Math.cos(Math.PI / 6) - s * 0.5, z: e * 0.5 + s * Math.cos(Math.PI / 6) }
}
export const shorelines = coastlines.map((ring) => ring.map(([lat, lon]) => grid(lat, lon)))

// Depths approximate the submerged shelf using horizontal shoreline distance.
// Cache a coarse distance field lazily as the pilot moves along the shore.
const shore = new Map<number, number>()
function distance(i: number, j: number) {
  const key = i * 65536 + j
  const cached = shore.get(key)
  if (cached !== undefined) return cached
  const x = i * 32,
    z = j * 32
  let squared = 2000 ** 2
  for (const ring of shorelines) {
    let a = ring.at(-1)!
    for (const b of ring) {
      const dx = b.x - a.x,
        dz = b.z - a.z
      const u = x - a.x,
        v = z - a.z
      const t = Math.max(0, Math.min(1, (u * dx + v * dz) / (dx * dx + dz * dz || 1)))
      squared = Math.min(squared, (u - dx * t) ** 2 + (v - dz * t) ** 2)
      a = b
    }
  }
  const d = Math.sqrt(squared)
  if (shore.size >= 4096) shore.clear()
  shore.set(key, d)
  return d
}

export function bedVertex(x: number, z: number) {
  const i = Math.floor(x / 32),
    j = Math.floor(z / 32)
  const u = x / 32 - i,
    v = z / 32 - j
  const north = distance(i, j) * (1 - u) + distance(i + 1, j) * u
  const south = distance(i, j + 1) * (1 - u) + distance(i + 1, j + 1) * u
  const d = north * (1 - v) + south * v
  const bank = Math.sin(0.027 * x + 0.041 * z) + 0.6 * Math.cos(0.081 * x - 0.035 * z)
  const silt =
    0.31 * Math.sin(x * 0.28 + z * 0.14 + bank) +
    0.24 * Math.cos(0.34 * z - 0.095 * x) +
    0.072 * Math.sin(1.3 * x + 0.62 * z)
  return Math.max(-94, Math.min(-3.15, -3.9 - 0.046 * d + bank + silt))
}

// Same one-metre grid and diagonal as the indexed floor mesh. In particular,
// collision and scattering stay fixed when the visible patch recenters.
export function bedHeight(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = x - i,
    v = z - j
  const b = bedVertex(i + 1, j),
    c = bedVertex(i, j + 1)
  return u + v <= 1
    ? bedVertex(i, j) * (1 - u - v) + b * u + c * v
    : bedVertex(i + 1, j + 1) * (u + v - 1) + b * (1 - v) + c * (1 - u)
}
