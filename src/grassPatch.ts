import * as T from 'three'
import { landmarkFootprint } from './campus-sites.ts'
import { cos30, eastScale, southScale, type Region } from './elevation.ts'
import { clamp, inside, land, random, terrainHeight } from './world.ts'
import { dryPatch } from './groundFinish.ts'
import type { Building } from './buildings'

// Same excess green measure used by the ground shader. Input bytes are sRGB.
const linear = Float32Array.from({ length: 256 }, (_, i) =>
  i <= 10 ? i / 3294.6 : ((i / 255 + 0.055) / 1.055) ** 2.4,
)
export function greenery(r: number, g: number, b: number) {
  const green = linear[g]
  const excess = green - linear[r] * 0.55 - linear[b] * 0.45
  return clamp((excess / (0.025 + green) - 0.11) * 4.2, 0, 1)
}

// Read only the photograph immediately around the camera. The original
// HTML image remains the source for both the texture and the blade roots.
export function lawnSampler(grids: Region[], maps: Map<string, T.Texture>) {
  const canvas = document.createElement('canvas')
  const side = 128
  canvas.width = canvas.height = side
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  let x0 = Infinity,
    z0 = Infinity,
    current: Region | undefined
  const cover = new Float32Array(side * side)
  return (x: number, z: number) => {
    const e = (cos30 * x + 0.5 * z) / eastScale
    const s = (cos30 * z - 0.5 * x) / southScale
    const g = grids.find((g) => e >= g.x && e <= g.right && s >= g.z && s <= g.bottom)
    if (!g) return
    const image = maps.get(g.name)?.image as HTMLImageElement | undefined
    if (!image?.naturalWidth) return
    const dx = image.naturalWidth / (g.right - g.x),
      dz = image.naturalHeight / (g.bottom - g.z)
    const u = (e - g.x) * dx,
      v = (s - g.z) * dz
    if (g !== current || Math.abs(u - x0 - side / 2) > 20 || Math.abs(v - z0 - side / 2) > 20) {
      x0 = Math.floor(u) - side / 2
      z0 = Math.floor(v) - side / 2
      current = g
      ctx.clearRect(0, 0, side, side)
      ctx.drawImage(image, x0, z0, side, side, 0, 0, side, side)
      const pixels = ctx.getImageData(0, 0, side, side).data
      for (let i = 0; i < pixels.length; i += 4) {
        cover[i >> 2] = greenery(pixels[i], pixels[i + 1], pixels[i + 2])
      }
    }
    return (px: number, pz: number) => {
      // Match GPU texel centers. The outer photos cover several metres
      // per pixel, so nearest-neighbor sampling produces square bare patches.
      const u = ((cos30 * px + 0.5 * pz) / eastScale - g.x) * dx - x0 - 0.5
      const v = ((cos30 * pz - 0.5 * px) / southScale - g.z) * dz - z0 - 0.5
      const column = Math.floor(u),
        row = Math.floor(v)
      if (column < 0 || row < 0 || column >= side - 1 || row >= side - 1) return 0
      const i = row * side + column,
        a = u - column,
        b = v - row
      return (
        (cover[i] * (1 - a) + cover[i + 1] * a) * (1 - b) +
        (cover[i + side] * (1 - a) + cover[i + side + 1] * a) * b
      )
    }
  }
}

export function blades() {
  const geometry = new T.InstancedBufferGeometry()
  const vertices: number[] = [],
    colors: number[] = [],
    normals: number[] = [],
    faces: number[] = []
  const rand = random(88661)
  for (let i = 0; i < 10; i++) {
    const angle = 2.4 * i + rand() * 0.46,
      dx = Math.cos(angle),
      dz = Math.sin(angle)
    const width = 0.0033 + rand() * 0.0027,
      h = 0.052 + rand() * 0.061
    const rake = 0.013 + rand() * 0.061,
      radius = Math.sqrt(rand()) * 0.047,
      rootAngle = angle + (rand() - 0.5) * 2.7
    const tint = rand(),
      straw = i === 9
    const start = vertices.length / 3
    for (const [rise, across] of [
      [0, -1],
      [0, 1],
      [0.56, -0.72],
      [0.56, 0.72],
      [1, 0],
    ]) {
      const span = rake * rise * rise
      vertices.push(
        Math.cos(rootAngle) * radius + dx * span - dz * width * across,
        h * rise,
        Math.sin(rootAngle) * radius + dz * span + dx * width * across,
      )
      // A shallow fold down the center keeps one edge brighter in side light.
      const tilt = 0.12 + rise * 0.59
      normals.push(dx * tilt - dz * across * 0.23, 1, dz * tilt + dx * across * 0.23)
      const brightness = (0.24 + 1.9 * rise) * (0.7 + 0.66 * tint) * (1 + across * 0.18)
      colors.push(
        (straw ? 0.392 : 0.172) * brightness,
        0.313 * brightness,
        (straw ? 0.116 : 0.082) * brightness,
      )
    }
    for (const j of [0, 1, 2, 2, 1, 3, 2, 3, 4]) faces.push(start + j)
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geometry.setIndex(faces)
  const attribute = () => new T.InstancedBufferAttribute(new Float32Array(18000 * 4), 4)
  const roots = attribute(),
    variation = attribute()
  geometry.setAttribute('root', roots)
  geometry.setAttribute('tuft', variation)
  geometry.instanceCount = 0
  return { geometry, roots, variation }
}

// Seed each square independently. A camera move only changes how many
// members of its low-discrepancy sequence are close enough to draw.
export function scatter(
  eye: T.Vector3,
  quality: number,
  cover: (x: number, z: number) => number,
  pavement: (x: number, z: number) => string,
  buildings: Building[],
  roots: T.InstancedBufferAttribute,
  variation: T.InstancedBufferAttribute,
) {
  const factor = [0.47, 0.73, 1, 1.28][quality]
  const radius = 10.8 * factor + 1
  const near = buildings.filter(
    (b) => Math.abs(b.x - eye.x) < b.w * 0.5 + radius && Math.abs(b.z - eye.z) < b.d * 0.5 + radius,
  )
  // Match the oriented paving rectangles painted by frontageLight. These
  // shop approaches can extend past the mapped sidewalk onto green imagery.
  // Keep them bare during repairs so a broken window never sprouts grass.
  const aprons = []
  for (const b of buildings) {
    if (!b.windows) continue
    for (const w of b.windows) {
      const span = Math.hypot(w.dx, w.dz)
      if (w.house || span < 0.07 || Math.hypot(w.x - eye.x, w.z - eye.z) > radius + 7 + span / 2)
        continue
      aprons.push({ x: w.x, z: w.z, ux: w.dx / span, uz: w.dz / span, half: span / 2 + 0.94 })
    }
  }
  let count = 0
  for (let a = Math.floor(eye.x - radius); a <= eye.x + radius; a++)
    for (let b = Math.floor(eye.z - radius); b <= eye.z + radius; b++) {
      // Keep a half-cell diagonal plus the 80 cm camera update threshold.
      const distance = Math.hypot(a + 0.5 - eye.x, b + 0.5 - eye.z) - 1.52
      if (distance > 10.8 * factor) continue
      const rand = random(Math.imul(a, 37972301) ^ Math.imul(b, 72445211))
      const u = rand(),
        v = rand()
      const limit = distance < 3.5 * factor ? 116 : distance < 6.3 * factor ? 28 : 7
      // The individual blades spread around the root. Sink that root a
      // little farther on hills so the downhill edge stays in the ground.
      const slopeX = terrainHeight(a + 1, b) - terrainHeight(a, b)
      const slopeZ = terrainHeight(a, b + 1) - terrainHeight(a, b)
      const depth = 0.008 + Math.min(0.035, 0.049 * Math.hypot(slopeX, slopeZ))
      for (let i = 0; i < limit; i++) {
        const reach = (i < 7 ? 10.8 : i < 28 ? 6.3 : 3.5) * factor
        const x = a + ((u + i * 0.754877666) % 1),
          z = b + ((v + i * 0.569840296) % 1)
        const height = rand(),
          turn = rand() * Math.PI * 2,
          tint = rand()
        const d = (x - eye.x) ** 2 + (z - eye.z) ** 2
        if (d > (reach + 0.81) ** 2) continue
        const green = cover(x, z)
        if (green < 0.08 || tint > green || !land(x, z) || landmarkFootprint(x, z)) continue
        const y = terrainHeight(x, z)
        if (d + (eye.y - y) ** 2 > (reach + 0.81) ** 2 || pavement(x, z) !== 'ground') continue
        if (near.some((m) => inside(m.ring, { x, z }))) continue
        if (
          aprons.some((p) => {
            const u = (x - p.x) * p.ux + (z - p.z) * p.uz
            const v = (z - p.z) * p.ux - (x - p.x) * p.uz
            return Math.abs(u) < p.half && v >= -0.84 && v <= 6.36
          })
        )
          continue
        // Irregular patches of dry straw and shorter blades.
        const dry = dryPatch(x, z)
        const patch = Math.sin(x * 2.13 + z * 2.8) * Math.sin(z * 1.67 - x * 2.2)
        const tuft = (0.52 + 0.73 * height + 0.2 * green) * (1.09 - 0.32 * dry - 0.21 * patch)
        roots.setXYZW(count, x, y - depth, z, tuft)
        variation.setXYZW(
          count,
          Math.cos(turn),
          Math.sin(turn),
          reach * (0.82 + 0.18 * height),
          clamp(tint * 0.52 + dry * 0.85 + 0.21 * patch - 0.18, 0, 1),
        )
        if (++count === roots.count) return count
      }
    }
  return count
}
