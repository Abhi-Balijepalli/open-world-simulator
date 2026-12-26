import { floorCount } from './buildingContext.ts'
import type { RoofBatch, Tint } from './roofBrick.ts'
import { bayCounts, floorPitch } from './wallLayout.ts'
import { random, terrainHeight } from './world.ts'

export type ApartmentFront = {
  x: number
  z: number
  ux: number
  uz: number
  width: number
  shops: boolean
}

const metal: Tint = [0.052, 0.062, 0.074]
const pale: Tint = [0.5, 0.51, 0.49]
const panels: Tint[] = [
  [0.16, 0.23, 0.25],
  [0.45, 0.238, 0.103],
  [0.58, 0.55, 0.46],
  [0.178, 0.22, 0.22],
  [0.36, 0.102, 0.06],
  [0.124, 0.21, 0.25],
  [0.31, 0.377, 0.36],
  [0.12, 0.128, 0.146],
]

// Stack shallow glazed bays and guards on one street-facing elevation.
// Each bay shares the wall's floor lines and horizontal window module.
// Keep these small projections in the owning district's trim range, with
// one glass strip per stack for the existing reflected-room lighting.
export function apartmentFront(
  g: RoofBatch,
  front: ApartmentFront,
  base: number,
  height: number,
  levels: number,
  style: number,
  seed: number,
) {
  const { x, z, ux, uz, width, shops } = front
  const floors = floorCount(height, floorPitch(style), levels)
  const pitch = height / floors
  const bays = Math.round((width * bayCounts[style]) / 16)
  if (floors < 3 || bays < 3) return
  const span = width / bays
  const rand = random(seed ^ 0x71493f)
  const panel = panels[Math.floor(rand() * panels.length)]
  const cap = rand() > 0.42 ? metal : pale
  const depth = 0.54 + 0.24 * rand()
  const steel = rand() < 0.54
  // Paired masonry openings on some long blocks. Keep the brick
  // shoulders visible between them and the neighboring apartment.
  const pairedBrick = style === 3 && width > 24 && rand() < 0.5
  const modules = style === 0 || style === 2 || pairedBrick ? 2 : 1
  const count = Math.min(Math.floor(bays / (modules + 1)), width > 45 ? 3 : width > 19 ? 2 : 1)
  const half = span * (pairedBrick ? 0.862 : modules === 2 ? 0.97 : style === 1 ? 0.398 : 0.36)
  const trim = g.faces[5]
  function vertex(u: number, y: number, d: number, c: Tint, light: number, s = 0, t = 0) {
    g.positions.push(x + ux * u - uz * d, y, z + uz * u + ux * d)
    g.colors.push(light * c[0], light * c[1], light * c[2])
    g.uv.push(s, t)
  }
  function quad(a: number, b: number, c: number, d: number) {
    trim.push(a, b, c, a, c, d)
  }
  function panelFace(
    l: number,
    r: number,
    lo: number,
    hi: number,
    d: number,
    c: Tint,
    light = 0.64,
  ) {
    const a = g.positions.length / 3
    vertex(l, lo, d, c, light)
    vertex(r, lo, d, c, light)
    vertex(r, hi, d, c, 1)
    vertex(l, hi, d, c, 1)
    quad(a, a + 1, a + 2, a + 3)
  }
  // Shared corners along both folded returns. Side silhouettes and top
  // rails still read from the sidewalk without a box for every upright.
  function folded(
    l: number,
    r: number,
    lo: number,
    hi: number,
    d: number,
    back: number,
    c: Tint,
    slab = false,
  ) {
    const a = g.positions.length / 3
    for (const y of [lo, hi]) {
      const shade = y === hi ? 1 : slab ? 0.38 : 0.76
      vertex(l, y, back, c, shade * 0.54)
      vertex(r, y, back, c, shade * 0.54)
      vertex(r, y, d, c, shade)
      vertex(l, y, d, c, shade)
    }
    quad(a + 3, a + 2, a + 6, a + 7)
    quad(a, a + 3, a + 7, a + 4)
    quad(a + 2, a + 1, a + 5, a + 6)
    if (slab) {
      quad(a, a + 1, a + 2, a + 3)
      quad(a + 4, a + 7, a + 6, a + 5)
    }
  }
  const grade = (u: number) => terrainHeight(x + ux * u - uz * 0.4, z + uz * u + ux * 0.4)
  const top = base + height
  for (let i = 0; i < count; i++) {
    const k = Math.round((bays * (i + 0.5)) / count - modules * 0.5)
    const mid = (k + modules * 0.5) * span - width / 2
    const l = mid - half,
      r = mid + half
    const curb = Math.max(grade(l), grade(mid), grade(r))
    // Above the highest possible 3.92 m shopfront plus display plinth.
    const first = Math.max(1, Math.ceil((curb + (shops ? 4.27 : 2.87) - base) / pitch))
    if (first >= floors - 1) continue
    const lo = base + pitch * first
    const a = g.positions.length / 3
    // Start on an atlas jamb and fit whole panes to the opening.
    const u = 1.6 * (k + Math.floor(rand() * 8))
    const w = 1.6 * Math.max(1, Math.round((2 * half) / 1.6))
    const high = (floors - first - 0.145 / pitch) * 4
    vertex(l, lo, 0.172, pale, 0.82, u, 0)
    vertex(r, lo, 0.172, pale, 0.82, u + w, 0)
    vertex(r, top - 0.145, 0.172, pale, 1.1, u + w, high)
    vertex(l, top - 0.145, 0.172, pale, 1.1, u, high)
    g.faces[0].push(a, a + 1, a + 2, a, a + 2, a + 3)
    const casing = Math.min(0.34, (span * modules) / 2 - half + 0.068)
    for (const edge of [l - casing, r]) folded(edge, edge + casing, lo, top - 0.08, 0.267, 0, panel)
    folded(l - casing, r + casing, top - 0.29, top - 0.098, 0.354, 0, panel, true)
    for (let j = first; j < floors; j++) {
      const y = base + j * pitch
      folded(l - 0.05, r + 0.05, y - 0.108, y + 0.042, depth + 0.045, 0, cap, true)
      folded(l, r, y + 0.975, y + 1.046, depth, 0.196, steel ? pale : metal)
      if (steel) {
        for (let n = 1; n < 4; n++)
          panelFace(l, r, y + n * 0.238, y + n * 0.238 + 0.043, depth, metal)
      } else {
        // A folded, enamel-faced privacy panel with a shadow gap.
        folded(l, r, y + 0.143, y + 0.926, depth - 0.025, 0.205, panel)
      }
      for (const u of [l + 0.034, mid, r - 0.034])
        panelFace(u - 0.032, u + 0.032, y + 0.034, y + 1.042, depth + 0.012, metal)
    }
  }
}
