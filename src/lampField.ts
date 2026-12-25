import type { Point } from './world'
import { DataTexture, FloatType, RGBAFormat, Vector2, type Vector3 } from 'three'

// Unflipped world X,Z, aligned to the roof height map. One linear channel,
// including the northern districts. No canvas readback or per-frame paint.
export const lampGrid = { side: 4096, span: 12288, west: -6016, north: -8384 }
export const emitter = { x: -2.36, y: 8.12 }

// The long throw of a street luminaire runs along the curb. The shorter
// house-side beam limits the light thrown across lawns and behind doors.
export function lampIrradiance(lamps: Point[], towardRoad?: Point[]) {
  const { side, span, west, north } = lampGrid
  const pixels = new Uint8Array(side * side)
  const pitch = span / side,
    radius = 24 / pitch
  for (const [index, lamp] of lamps.entries()) {
    const axis = towardRoad?.[index]
    const ax = axis?.x ?? 1,
      az = axis?.z ?? 0
    const x = (lamp.x - west) / pitch - 0.5,
      z = (lamp.z - north) / pitch - 0.5
    for (let j = Math.max(0, Math.ceil(z - radius)); j <= Math.min(side - 1, z + radius); j++)
      for (let i = Math.max(0, Math.ceil(x - radius)); i <= Math.min(side - 1, x + radius); i++) {
        const cross = ((i - x) * ax + (j - z) * az) * pitch
        const along = ((i - x) * az - (j - z) * ax) * pitch
        const a = 1 - (along / 24) ** 2 - (cross / (cross < 0 ? 12 : 17)) ** 2
        if (a <= 0) continue
        const texel = j * side + i
        pixels[texel] = Math.min(255, pixels[texel] + Math.round(255 * a * a))
      }
  }
  return pixels
}

// Cache the 3x3 neighborhood. A pilot crossing a cell at boost speed
// cannot skip the next query. The maximum lighting reach is 25 m.
export function localLamps<T extends Point>(lamps: T[], size = 50) {
  const key = (x: number, z: number) => x * 65536 + z
  const cells = new Map<number, T[]>()
  for (const p of lamps) {
    const id = key(Math.floor(p.x / size), Math.floor(p.z / size))
    const entries = cells.get(id) ?? []
    entries.push(p)
    cells.set(id, entries)
  }
  let previous = NaN
  const result: T[] = []
  return (p: Point) => {
    const x = Math.floor(p.x / size),
      z = Math.floor(p.z / size)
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

// A small window of true emitter coordinates supplies normal-dependent
// lighting and moving highlights. Two slots handle overlapping cones at
// junctions. Store world-space metres to keep reflections steady as the
// camera crosses a cell. No extra draw calls or per-light shadow passes.
export const lightCells = 64
export const lightPitch = 4
export const lightStep = 32
export function lampSources(lamps: Vector3[]) {
  const side = lightCells
  const half = (side * lightPitch) / 2
  const reach = 20
  const local = localLamps(lamps, half + reach)
  const pixels = new Float32Array(side * side * 2 * 4)
  const map = new DataTexture(pixels, side * 2, side, RGBAFormat, FloatType)
  map.name = 'Nearest lamp positions'
  const origin = new Vector2(Infinity, Infinity)
  function update(eye: Point) {
    const x = lightStep * Math.round(eye.x / lightStep)
    const z = lightStep * Math.round(eye.z / lightStep)
    if (origin.x === x && origin.y === z) return
    origin.set(x, z)
    pixels.fill(0)
    for (const p of local({ x, z })) {
      const cx = (p.x - x + half) / lightPitch - 0.5
      const cz = (p.z - z + half) / lightPitch - 0.5
      const r = reach / lightPitch
      for (let j = Math.max(0, Math.ceil(cz - r)); j <= Math.min(side - 1, cz + r); ++j) {
        for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(side - 1, cx + r); ++i) {
          // Zero is a vacant slot. Keep higher scores first.
          const score = r * r - (i - cx) ** 2 - (j - cz) ** 2
          let at = (j * side + i) * 8
          if (score <= pixels[at + 7]) continue
          if (score > pixels[at + 3]) pixels.copyWithin(at + 4, at, at + 4)
          else at += 4
          p.toArray(pixels, at)
          pixels[at + 3] = score
        }
      }
    }
    map.needsUpdate = true
  }
  return { origin, map, update }
}
