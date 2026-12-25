import type { Point } from './world'

// Unflipped world X,Z, aligned to the roof height map. One linear channel,
// including the northern districts. No canvas readback or per-frame paint.
export const lampGrid = { side: 4096, span: 12288, west: -6016, north: -8384 }

export function lampIrradiance(lamps: Point[]) {
  const { side, span, west, north } = lampGrid
  const pixels = new Uint8Array(side * side)
  const pitch = span / side,
    radius = 16 / pitch
  for (const lamp of lamps) {
    const x = (lamp.x - west) / pitch - 0.5,
      z = (lamp.z - north) / pitch - 0.5
    for (let j = Math.max(0, Math.ceil(z - radius)); j <= Math.min(side - 1, z + radius); j++)
      for (let i = Math.max(0, Math.ceil(x - radius)); i <= Math.min(side - 1, x + radius); i++) {
        const a = 1 - ((i - x) ** 2 + (j - z) ** 2) / (radius * radius)
        if (a <= 0) continue
        const index = j * side + i
        pixels[index] = Math.min(255, pixels[index] + Math.round(255 * a * a * a))
      }
  }
  return pixels
}

// Cache the 3x3 neighborhood. A pilot crossing a cell at boost speed
// cannot skip the next query. The maximum lighting reach is 25 m.
export function localLamps<T extends Point>(lamps: T[]) {
  const key = (x: number, z: number) => x * 65536 + z
  const cells = new Map<number, T[]>()
  for (const p of lamps) {
    const id = key(Math.floor(p.x / 50), Math.floor(p.z / 50))
    const entries = cells.get(id) ?? []
    entries.push(p)
    cells.set(id, entries)
  }
  let previous = NaN
  const result: T[] = []
  return (p: Point) => {
    const x = Math.floor(p.x / 50),
      z = Math.floor(p.z / 50)
    const id = key(x, z)
    if (id !== previous) {
      previous = id
      result.length = 0
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = z - 1; j <= z + 1; j++) {
          const list = cells.get(key(i, j))
          if (list) result.push(...list)
        }
    }
    return result
  }
}
