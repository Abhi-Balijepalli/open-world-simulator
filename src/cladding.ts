import { random } from './world.ts'
import { floorPitch } from './wallLayout.ts'

// One texel spans 10.4 mm on the existing 1536 px façade. Source patches
// are slightly wider than a bay, so each can start at a different offset.
// The four styles still use their original maps and material masks.
export const claddingDensity = 96
export const sidingCourses = 17
const course = (floorPitch(1) * claddingDensity) / sidingCourses

export function cladding(style: number) {
  const paint = style === 1
  const enamel = style === 0
  const width = enamel ? 192 : 512
  const height = enamel ? 80 : paint ? 384 : 416
  const rng = random(40537 + style * 617)
  const field = new Float32Array(width * height)
  function layer(sx: number, sy: number, contrast: number) {
    const pitch = 1 + Math.ceil(width / sx)
    const knots = new Float32Array(pitch * (1 + Math.ceil(height / sy)))
    for (let i = 0; i < knots.length; i++) knots[i] = (rng() - 0.5) * contrast
    for (let y = 0; y < height; y++) {
      const row = Math.floor(y / sy)
      const v = y / sy - row
      for (let x = 0; x < width; x++) {
        const col = Math.floor(x / sx)
        const u = x / sx - col
        const i = row * pitch + col
        const a = knots[i] + (knots[i + 1] - knots[i]) * u
        const b = knots[i + pitch] + (knots[i + pitch + 1] - knots[i + pitch]) * u
        field[y * width + x] += a + (b - a) * v
      }
    }
  }
  if (enamel) {
    // Slight vertical waviness of the sheet under a brushed finish.
    layer(14, 72, 13)
    layer(56, 1, 7)
  } else if (paint) {
    layer(68, 6, 13)
    layer(18, 1, 32)
    layer(4, 1, 11)
  } else {
    // Cast panels have a broad change of tone between pours, grains of
    // aggregate and occasional pinholes catching light on their lower lip.
    layer(46, 24, 17)
    layer(5, 4, 17)
    for (let i = 0; i < field.length - width; i++) {
      field[i] += (rng() - 0.5) * 25
      if (rng() < 0.014) {
        field[i] -= 20 + rng() * 30
        field[i + width] += 18
      }
    }
  }
  const data = new Uint8ClampedArray(width * height * 4)
  const offsets = new Float32Array(width)
  for (let y = 0; y < height; y++) {
    const board = Math.floor(y / course)
    // Deflect fibres together within a board. Each course gets a different
    // grain direction, sampled once per column along its length.
    if (paint && y === Math.ceil(board * course))
      for (let x = 0; x < width; x++)
        offsets[x] = 1.8 * Math.sin(x * 0.025 + board * 3.7) + 0.48 * Math.sin(x * 0.103 + board)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      let value = field[i]
      if (paint) {
        const row = Math.max(0, Math.min(height - 1, y + offsets[x]))
        const base = Math.floor(row)
        const a = field[base * width + x]
        value = a + (field[Math.min(base + 1, height - 1) * width + x] - a) * (row - base)
      }
      if (enamel) {
        const tone = value > 0 ? 255 : 0
        data[4 * i] = data[4 * i + 1] = data[4 * i + 2] = tone
        data[4 * i + 3] = Math.abs(value) * (value > 0 ? 1.4 : 3.1)
      } else {
        data[4 * i] = (paint ? 212 : 199) + value
        data[4 * i + 1] = (paint ? 207 : 195) + value
        data[4 * i + 2] = (paint ? 197 : 186) + value
        data[4 * i + 3] = 255
      }
    }
  }
  return { data, width, height }
}
