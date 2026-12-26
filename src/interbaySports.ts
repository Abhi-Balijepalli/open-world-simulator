import { Color, ShapeUtils, Vector2 } from 'three'
import { lettering } from './lettering.ts'
import type { RoofBatch } from './roofBrick.ts'
import type { Point } from './world.ts'

const steel = 0x64737b,
  silver = 0xc5c9c6,
  white = 0xe8e5d8,
  concrete = 0x968c7c
const oxide = 0x8d4140,
  maroon = 0x642942,
  teal = 0x326366,
  glass = 0x263e46

// Local X follows the facade from left to right, +Z faces the playing surface.
// Shared corners work with the district's flat trim normals. Sloped members
// interpolate the rise between the back and front of a stair rail or roof.
function frame(g: RoofBatch, a: Point, b: Point, base: number) {
  const w = Math.hypot(b.x - a.x, b.z - a.z)
  const dx = (b.x - a.x) / w,
    dz = (b.z - a.z) / w
  const color = new Color()
  function position(x: number, y: number, z: number) {
    return { x: a.x + dx * x - dz * z, y: base + y, z: a.z + dz * x + dx * z }
  }
  function box(
    c: number,
    l: number,
    r: number,
    lo: number,
    hi: number,
    rear: number,
    front: number,
    rise = 0,
  ) {
    const i = g.positions.length / 3
    color.setHex(c)
    for (const y of [lo, hi]) {
      for (const p of [
        position(l, y, rear),
        position(r, y, rear),
        position(r, y + rise, front),
        position(l, y + rise, front),
      ]) {
        g.positions.push(p.x, p.y, p.z)
        g.uv.push(0, 0)
        g.colors.push(color.r, color.g, color.b)
      }
    }
    const f = g.faces[5]
    for (const [j, k, m, n] of sides) f.push(i + j, i + k, i + m, i + j, i + m, i + n)
  }
  function sign(label: string, x: number, y: number, z: number, width: number, height: number) {
    lettering(g, label, position(x, y, z), { x: -dz, z: dx }, width, height, 0xfff5dd, 2)
  }
  function gable(l: number, r: number, rear: number, front: number, h: number, rise: number) {
    const mid = (rear + front) * 0.5
    box(silver, l - 0.24, r + 0.24, h - rise - 0.14, h - rise, rear - 0.18, mid, rise)
    box(silver, l - 0.24, r + 0.24, h - 0.14, h, mid, front + 0.18, -rise)
    color.setHex(teal)
    for (const x of [l, r]) {
      const i = g.positions.length / 3
      for (const p of [
        position(x, h - rise, rear),
        position(x, h - rise, front),
        position(x, h, mid),
      ]) {
        g.positions.push(p.x, p.y, p.z)
        g.uv.push(0, 0)
        g.colors.push(color.r, color.g, color.b)
      }
      if (x === l) g.faces[5].push(i, i + 1, i + 2)
      else g.faces[5].push(i, i + 2, i + 1)
    }
  }
  return { w, box, sign, gable }
}
const sides = [
  [0, 1, 2, 3],
  [4, 7, 6, 5],
  [3, 2, 6, 7],
  [1, 0, 4, 5],
  [0, 3, 7, 4],
  [2, 1, 5, 6],
]

// The five north edges bend around the practice field. Extend the back walls
// through their mitres, keeping the two floors and their fascia continuous.
function hittingBays(
  { w, box, sign }: ReturnType<typeof frame>,
  stalls: number,
  h: number,
  foot: number,
  center: boolean,
) {
  const step = w / stalls
  const deck = h * 0.47
  box(0x565e60, -0.8, w + 0.8, foot, h - 0.3, -6.6, -6.4)
  box(concrete, 0, w, foot, 0.32, -6.5, 0.14)
  box(steel, 0, w, deck - 0.28, deck, -6.5, 0.17)
  box(0x514643, 0, w, h - 0.55, h - 0.04, -6.5, 0.72)
  box(oxide, 0, w, h - 1.05, h, -0.08, 0.78)
  box(white, 0, w, h - 0.99, h - 0.9, 0.78, 0.83)
  if (center) sign('INTERBAY GOLF CENTER', w / 2, h - 0.46, 0.8, 13.8, 0.65)
  for (let i = 0; i <= stalls; i++) {
    const x = i * step
    box(white, x - 0.07, x + 0.07, 0.26, h - 0.47, -1.7, -1.55)
    box(steel, x - 0.08, x + 0.08, deck, h - 1, -6.4, -6.2)
    box(0xad6456, x - 0.045, x + 0.045, h - 0.02, h + 0.06, -7.4, 0.75)
    if (i === stalls) break
    for (const y of [0.32, deck]) {
      const mid = x + step / 2
      box(0x39865c, mid - 1.12, mid + 1.12, y, y + 0.07, -2.8, 0.36)
      box(0x365656, x + 0.08, x + 0.17, y, y + 0.8, -2.7, 0.38)
      box(silver, x + 0.055, x + 0.2, y + 0.8, y + 0.86, -2.75, 0.4)
      box(white, mid - 0.28, mid + 0.28, y + 3.25, y + 3.35, -1.85, -1.5)
      box(0x17232a, x + 0.03, x + 0.78, y + 1.28, y + 1.82, -1.75, -1.44)
      box(i % 5 ? 0x528e9b : 0x538562, x + 0.09, x + 0.72, y + 1.34, y + 1.77, -1.44, -1.41)
    }
  }
}

function golfCenter(g: RoofBatch, ring: Point[], base: number, h: number, foot: number) {
  const first = g.positions.length / 3
  const roof = new Color(oxide)
  for (const p of ring) {
    g.positions.push(p.x, base + h, p.z)
    g.colors.push(roof.r, roof.g, roof.b)
    g.uv.push(p.x, p.z)
  }
  for (const [i, j, k] of ShapeUtils.triangulateShape(
    ring.map((p) => new Vector2(p.x, p.z)),
    [],
  ))
    g.faces[5].push(first + i, first + k, first + j)
  for (let i = 0; i < ring.length; i++) {
    const face = frame(g, ring[(i + 1) % ring.length], ring[i], base)
    if (i >= 21 && i <= 25) {
      hittingBays(face, [10, 10, 7, 10, 3][i - 21], h, foot, i === 23)
      continue
    }
    const { box, sign, w } = face
    box(0xb89174, 0, w, foot, h - 0.2, -0.28, 0)
    box(oxide, 0, w, h - 1.16, h, 0, 0.48)
    box(0x743f33, 0, w, foot, 1.1, 0, 0.09)
    if (w < 4) continue
    const bays = Math.round(w / 3)
    for (let n = 0; n < bays; n++) {
      const l = (n * w) / bays + 0.21,
        r = ((n + 1) * w) / bays - 0.21
      for (const y of [1.1, 5.5]) {
        const entry = i === 3 && n === 1 && y === 1.1
        box(glass, l, r, entry ? 0.12 : y, y + 2.02, 0, 0.11)
        box(white, l, r, y + 2, y + 2.13, 0, 0.2)
        box(steel, (l + r) / 2 - 0.05, (l + r) / 2 + 0.05, y, y + 2, 0.11, 0.17)
      }
    }
    box(oxide, 0, w, 4, 4.27, 0, i === 3 ? 2.8 : 0.68)
    if (i === 3) {
      box(teal, 0.3, w - 0.3, 4.1, 5.27, 2.66, 2.91)
      sign('INTERBAY GOLF CENTER', w / 2, 4.7, 2.94, w - 1.55, 0.73)
      for (const x of [0.55, w - 0.55]) box(white, x - 0.13, x + 0.13, foot, 4.08, 2.4, 2.66)
    }
  }
}

function kiosk(g: RoofBatch, ring: Point[], base: number, h: number, foot: number) {
  const { box, sign, gable, w } = frame(g, ring[2], ring[1], base)
  box(teal, 0, w, foot, h - 0.85, -5.58, 0)
  box(concrete, 0, w, foot, 1.1, 0, 0.18)
  box(silver, 0.5, w - 0.5, 1.1, 2.71, 0, 0.1)
  for (let j = 0; j < 8; j++) box(steel, 0.52, w - 0.52, 1.2 + j * 0.19, 1.24 + j * 0.19, 0.1, 0.13)
  box(steel, 0.22, w - 0.22, 1, 1.13, 0.1, 0.45)
  box(maroon, 0.12, w - 0.12, 2.74, 3.56, 0, 0.22)
  sign('INTERBAY', w * 0.5, 3.15, 0.24, 4.8, 0.51)
  gable(0, w, -5.58, 0, h, 0.85)
}

function stadium(g: RoofBatch, ring: Point[], base: number, h: number, foot: number) {
  // Anchor at the centre of the entry recess between the two stands.
  const a = ring[27],
    b = ring[26]
  const { box, sign, gable } = frame(g, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, b, base)
  box(0xbdb39d, -12.9, 12.9, foot, 4.55, -15, -3.6)
  box(steel, -13.15, 13.15, 4.48, 4.67, -15.15, -3.49)
  box(teal, -10.8, 10.8, 4.58, h - 0.65, -8.7, -3.53)
  box(glass, -10.55, 10.55, 4.89, h - 0.75, -3.54, -3.43)
  for (let i = -6; i <= 6; i++) {
    const x = i * 1.74
    box(white, x - 0.05, x + 0.05, 4.86, h - 0.67, -3.44, -3.38)
  }
  gable(-10.8, 10.8, -8.7, -3.53, h, 0.68)
  box(maroon, -10.9, 10.9, 3.76, 4.8, -3.55, -2.94)
  sign('INTERBAY STADIUM', 0, 4.32, -2.9, 11, 0.68)
  for (const side of [-1, 1]) {
    const start = side < 0 ? -32.5 : 2.45
    const end = start + 30
    const mid = (start + end) / 2
    box(maroon, start, end, foot, 0.86, -4.27, 3.66)
    box(maroon, start, end, 0.84, 4.51, -4.4, -4.11)
    box(silver, start, end, 4.5, 4.58, -4.48, -4.05)
    for (let row = 0; row < 9; row++) {
      const d = 3.51 - row * 0.81,
        y = 0.9 + row * 0.329
      box(steel, start, end, 0.83, y, d - 0.83, d)
      box(concrete, mid - 0.73, mid + 0.73, y, y + 0.165, d - 0.81, d - 0.405)
      for (const [left, right] of [
        [start, mid - 0.81],
        [mid + 0.81, end],
      ]) {
        box(0x7a8586, left, right, y, y + 0.32, d - 0.73, d - 0.53)
        box(silver, left, right, y + 0.28, y + 0.39, d - 0.81, d - 0.32)
        box(white, left, right, y + 0.32, y + 0.38, d - 0.33, d - 0.29)
      }
    }
    for (const x of [start, mid, end]) {
      box(silver, x - 0.043, x + 0.043, 4.69, 4.77, -3.91, 3.54, -3)
      for (let j = 0; j < 5; j++) {
        const d = -3.9 + 1.85 * j
        box(silver, x - 0.04, x + 0.04, 3.12 - 0.74 * j, 4.72 - 0.74 * j, d - 0.04, d + 0.04)
      }
    }
    for (const y of [1.26, 1.8]) box(silver, start, end, y, y + 0.055, 3.5, 3.59)
    for (let j = 0; j <= 12; j++)
      box(silver, start + j * 2.5 - 0.035, start + j * 2.5 + 0.035, 0.82, 1.82, 3.5, 3.59)
  }
}

// Match the surveyed first corner as well as the centre and vertex count.
// If a future import changes the outline, use the normal facade generator.
export function interbayDetails(
  g: RoofBatch,
  ring: Point[],
  x: number,
  z: number,
  base: number,
  h: number,
  bottom: number,
) {
  if (z > -3300 || z < -3700) return false
  if (
    ring.length === 32 &&
    Math.hypot(x + 531.82, z + 3374.69) < 1 &&
    Math.hypot(ring[0].x + 506.7, ring[0].z + 3347.9) < 0.25 &&
    h > 9
  ) {
    golfCenter(g, ring, base, h, bottom - base)
    return true
  }
  if (
    ring.length === 38 &&
    Math.hypot(x + 415.85, z + 3670.32) < 1 &&
    Math.hypot(ring[0].x + 441.7, ring[0].z + 3691.3) < 0.25 &&
    h > 6
  ) {
    stadium(g, ring, base, h, bottom - base)
    return true
  }
  if (
    ring.length === 4 &&
    Math.hypot(x + 454.88, z + 3695.83) < 1 &&
    Math.hypot(ring[0].x + 453.33, ring[0].z + 3700.86) < 0.25 &&
    h > 4.5
  ) {
    kiosk(g, ring, base, h, bottom - base)
    return true
  }
  return false
}
