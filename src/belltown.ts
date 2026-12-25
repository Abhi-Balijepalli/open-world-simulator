import { ShapeUtils, Vector2 } from 'three'
import { storefronts } from './storefronts.ts'
import type { Point } from './world.ts'
type Geometry = { positions: number[]; uv: number[]; colors: number[]; faces: number[][] }
type Tint = [number, number, number]

// Denny Triangle includes building outlines overlapping narrower, measured parts.
// Limit these adjustments to the bundled shapes, including their dimensions.
export function belltownHeight(x: number, z: number, h: number, w: number, d: number) {
  if (
    h === 136 &&
    Math.hypot(x - 493.63, z - 645.34) < 0.5 &&
    Math.abs(w - 49.1) < 0.5 &&
    Math.abs(d - 61.3) < 0.5
  )
    return 13
  // The north Insignia tower has near-duplicate outlines for its shaft and
  // both roof elements. Keep those overlaps inside the shared podium.
  if (
    (h === 122 && Math.hypot(x - 178.13, z - 550) < 0.3 && Math.abs(w - 47.3) < 0.4) ||
    (h === 134 && Math.hypot(x - 176.26, z - 552.25) < 0.3 && Math.abs(w - 42.3) < 0.4) ||
    (h === 127 && Math.hypot(x - 192.88, z - 537.36) < 0.3 && Math.abs(w - 17.8) < 0.4)
  )
    return 10
  return h
}
function identify(x: number, z: number, h: number) {
  if (z < 370 || z > 670 || x < 170 || x > 510) return
  if (Math.hypot(x - 197, z - 384) < 6 && [25, 122, 126, 133].includes(h)) return 'spire'
  if (Math.hypot(x - 493, z - 647) < 4 && [13, 122, 129, 133].includes(h)) return 'mckenzie'
  if (
    (h === 25 && Math.hypot(x - 181.84, z - 586) < 0.5) ||
    (h === 122 &&
      (Math.hypot(x - 181.39, z - 550) < 0.5 || Math.hypot(x - 202.95, z - 617) < 0.5)) ||
    (h === 127 &&
      (Math.hypot(x - 193.37, z - 537.36) < 0.3 || Math.hypot(x - 220.61, z - 618.14) < 0.5)) ||
    (h === 134 &&
      (Math.hypot(x - 177.27, z - 552.25) < 0.5 || Math.hypot(x - 198.76, z - 615.82) < 0.5))
  )
    return 'insignia'
}
export function belltownStyle(x: number, z: number, h: number): number | undefined {
  if (identify(x, z, h)) return 0
}
const limestone: Tint = [0.71, 0.69, 0.63],
  zinc: Tint = [0.36, 0.41, 0.44],
  charcoal: Tint = [0.065, 0.08, 0.1],
  shade: Tint = [0.025, 0.046, 0.062],
  rail: Tint = [0.085, 0.138, 0.175],
  warm: Tint = [1, 0.56, 0.27]
const glass = {
  spire: [0.58, 0.73, 0.92],
  insignia: [0.92, 1.12, 1.16],
  mckenzie: [0.58, 0.87, 1.29],
} satisfies Record<string, Tint>

/** Model the visible part of each stacked OSM volume. Every slab, reveal,
 * guardrail and rooftop screen stays in its owning district damage range. */
export function belltownDetails(
  g: Geometry,
  ring: Point[],
  x: number,
  z: number,
  base: number,
  h: number,
  bottom: number,
) {
  const id = identify(x, z, h)
  if (!id) return false
  const spire = id === 'spire',
    ellipse = id === 'mckenzie',
    twin = id === 'insignia'
  const shaft = h === 122,
    podium = h < 100
  const deck = ellipse ? 13 : 25
  const start = podium ? bottom - base : shaft ? deck - 1 : h === 133 ? (spire ? 125 : 128) : 120
  const floors = shaft
    ? ellipse
      ? 35
      : 32
    : podium
      ? ellipse
        ? 4
        : 7
      : Math.max(1, Math.round((h - start) / 3.5))
  const pitch = (h - start) / floors
  const loop = ShapeUtils.isClockWise(ring.map((p) => new Vector2(p.x, p.z)))
    ? ring
    : [...ring].reverse()
  // Recess the roofing between the crown's parapets. The highest
  // trim stays on the mapped top, including on the damage hitbox.
  const crown = twin ? h === 134 : h === 133
  const roof = h - (crown ? 1.28 : shaft ? 0.95 : 0.24)
  const first = g.positions.length / 3
  for (const p of loop) {
    g.positions.push(p.x, base + roof, p.z)
    g.colors.push(0.79, 0.8, 0.81)
    g.uv.push(p.x, p.z)
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(
    loop.map((p) => new Vector2(p.x, p.z)),
    [],
  ))
    g.faces[4].push(first + a, first + c, first + b)
  // UV addresses select the blinds and occupancy in the facade shader.
  // Vary the starting bay so the twins do not have identical occupied rooms.
  let offset = 1.6 * Math.floor(z % 53)
  let plant = false
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i],
      b = loop[(i + 1) % loop.length]
    const width = Math.hypot(b.x - a.x, b.z - a.z)
    if (width < 0.02) continue
    const dx = (b.x - a.x) / width,
      dz = (b.z - a.z) / width
    // u runs along the wall, v from grade and n out towards the street.
    function vertex(u: number, v: number, n: number, tint: Tint, s = 0, t = 0) {
      g.positions.push(a.x + dx * u - dz * n, base + v, a.z + dz * u + dx * n)
      g.colors.push(...tint)
      g.uv.push(s, t)
    }
    function strip(
      left: number,
      right: number,
      y: number,
      height: number,
      depth: number,
      tint: Tint,
      slot = 5,
    ) {
      const j = g.positions.length / 3
      vertex(left, y, depth, tint)
      vertex(right, y, depth, tint)
      vertex(right, y + height, depth, tint)
      vertex(left, y + height, depth, tint)
      g.faces[slot].push(j, j + 1, j + 2, j, j + 2, j + 3)
    }
    function beam(
      left: number,
      right: number,
      y: number,
      height: number,
      depth: number,
      tint: Tint,
      inner = -0.035,
    ) {
      const j = g.positions.length / 3
      for (const v of [y, y + height]) {
        vertex(left, v, inner, tint)
        vertex(right, v, inner, tint)
        vertex(right, v, depth, tint)
        vertex(left, v, depth, tint)
      }
      // Flat-shaded material shares corner indices. The inner surface
      // stays hidden except on equipment standing above the roof.
      if (inner < -0.1) g.faces[5].push(j + 1, j, j + 4, j + 1, j + 4, j + 5)
      const trim = g.faces[5]
      trim.push(j, j + 1, j + 2, j, j + 2, j + 3)
      trim.push(j + 4, j + 6, j + 5, j + 4, j + 7, j + 6)
      trim.push(j + 3, j + 2, j + 6, j + 3, j + 6, j + 7)
      trim.push(j, j + 3, j + 7, j, j + 7, j + 4)
      trim.push(j + 2, j + 1, j + 5, j + 2, j + 5, j + 6)
    }
    const w = Math.max(1, Math.round(width / 1.48)) * 1.6
    const j = g.positions.length / 3
    const tone = glass[id]
    vertex(0, start, 0, tone, offset, 0)
    vertex(width, start, 0, tone, offset + w, 0)
    vertex(width, h, 0, tone, offset + w, floors * 4)
    vertex(0, h, 0, tone, offset, floors * 4)
    g.faces[0].push(j, j + 1, j + 2, j, j + 2, j + 3)
    offset += w
    if (width < 0.48) continue
    const cap = twin ? limestone : spire ? charcoal : zinc
    beam(0, width, h - 0.36, 0.36, 0.32, cap)
    if (podium) {
      for (let f = 1; f < floors; f++) {
        const y = start + f * pitch
        beam(0, width, y - 0.16, 0.34, f === floors - 2 ? 0.58 : 0.16, twin ? limestone : zinc)
      }
      for (let u = 1; u < width - 0.4; u += 4.6)
        beam(u, u + 0.28, start, h - start, 0.21, twin ? zinc : charcoal)
      if (width > 10) {
        if (g.faces[7])
          storefronts(
            g,
            (a.x + b.x) / 2,
            (a.z + b.z) / 2,
            dx,
            dz,
            width,
            base + 4.2,
            Math.floor(x * 653 + i * 683),
            1.4,
            'podium',
          )
        beam(0.4, width - 0.4, 4.2, 0.28, 1.4, charcoal)
        for (let u = 0.8; u < width - 1; u += 3.4) {
          beam(u, u + 0.12, start, 4.2 - start, 0.24, charcoal)
          beam(u, u + 1.7, 0.13, 0.085, 0.21, zinc)
        }
        strip(0.55, width - 0.55, 4.23, 0.055, 1.41, warm, 6)
      }
      continue
    }
    // Close the inside of the parapet and add roof equipment aligned
    // with a long face. The small vent fins are real silhouettes.
    strip(width, 0, roof, h - roof, -0.04, charcoal)
    if (shaft) {
      // Inboard face of the roof terrace, with a recessed flashing strip.
      strip(width, 0, roof + 0.12, 0.56, -0.07, rail)
      strip(width, 0, roof + 0.68, 0.055, -0.08, zinc)
      for (let u = 0.1; u < width - 0.04; u += 2.2)
        beam(u, u + 0.055, roof, 0.93, -0.085, cap, -0.17)
    }
    if (crown && !plant && width >= (twin ? 35 : ellipse ? 3 : 11)) {
      plant = true
      const count = twin ? 5 : spire ? 2 : 1
      for (let k = 0; k < count; k++) {
        const u = (k - (count - 1) * 0.5) * 3.5 + width / 2
        beam(u - 1.3, u + 1.3, roof, 0.89, -1.4, zinc, -3.7)
        beam(u - 1.18, u + 1.18, roof + 0.89, 0.03, -1.56, charcoal, -3.52)
        for (let j = 0; j < 8; j++)
          beam(u - 1.14 + j * 0.3, u - 1 + j * 0.3, roof + 0.92, 0.075, -1.56, zinc, -3.52)
      }
    }
    if (!shaft) {
      // Louvred screen over Spire's lift, light vertical fins at McKenzie,
      // pale ribbed mechanical crown above Insignia's observation lounges.
      if (spire && h === 133) {
        strip(0, width, start, h - start, 0.025, charcoal)
        for (let y = start + 0.4; y < h - 0.35; y += 0.42) strip(0, width, y, 0.085, 0.09, zinc)
      } else {
        const spacing = ellipse ? 0.85 : 2.3
        for (let u = 0.12; u < width - 0.06; u += spacing)
          beam(u, u + 0.105, start, h - start, 0.3, limestone)
        if (twin && h === 134) {
          strip(0, width, h - 4.4, 4, 0.06, charcoal)
          for (let y = h - 4.25; y < h - 0.33; y += 0.39) strip(0, width, y, 0.14, 0.083, zinc)
        }
      }
      if (width > 7) strip(0.3, width - 0.3, h - 0.28, 0.048, 0.34, warm, 6)
      continue
    }
    const broad = width > 9
    const bay = twin
      ? width > 4.25 && width < 6.15
      : spire
        ? broad
        : width > 5 && Math.abs(dx) > 0.76
    // Pair the folded white frame on Spire with a recessed line of decks.
    if (spire && width > 25) {
      const inset = width * 0.2
      beam(inset, inset + 0.54, start, h - start, 0.43, limestone)
      beam(width - inset - 0.54, width - inset, start, h - start, 0.43, limestone)
      beam(inset, width - inset, start + 1.1, 0.64, 0.44, limestone)
      beam(inset, width - inset, h - 1.3, 0.68, 0.44, limestone)
    } else if (width > 2) {
      beam(0.03, 0.03 + (ellipse ? 0.11 : 0.22), start, h - start, 0.11, ellipse ? zinc : limestone)
    }
    if (ellipse || twin || (spire && width > 2)) {
      for (let floor = 1; floor < floors; floor++) {
        const y = start + floor * pitch
        strip(
          0,
          width,
          y - 0.18,
          twin ? 0.32 : 0.115,
          0.062,
          twin ? limestone : ellipse ? charcoal : zinc,
        )
        if (!bay) continue
        const l = spire ? width * 0.5 - 2.1 : 0.11
        const r = spire ? width * 0.5 + 2.1 : width - 0.11
        const depth = twin ? 1.78 : spire ? 1.18 : 0.68
        beam(l, r, y - 0.19, 0.19, depth, twin ? limestone : zinc)
        // Dark laminated lower guard, an open slot and thin cap rail.
        // Side rails leave the corners open to the reflected sky.
        strip(l, r, y + 0.07, 0.48, depth - 0.04, rail)
        strip(l, r, y + 0.55, 0.04, depth - 0.04, zinc)
        strip(l, r, y + 0.93, 0.058, depth - 0.04, limestone)
        for (const u of [l, (l + r) * 0.5, r - 0.055])
          strip(u, u + 0.055, y, 0.97, depth - 0.027, zinc)
        beam(l, l + 0.05, y + 0.935, 0.05, depth - 0.03, zinc)
        beam(r - 0.05, r, y + 0.935, 0.05, depth - 0.03, zinc)
        strip(l, r, y - 0.33, 0.13, 0.092, shade)
      }
    }
  }
  return true
}
