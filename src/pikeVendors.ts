import type { Front } from './pikeFacade.ts'
import { upper, arcades, display } from './pikeShops.ts'

const bronze = 0x44342b,
  evergreen = 0x23483d,
  brass = 0xc68d49,
  cream = 0xffedc7

// Along the east curb of Pike Place. Positions are metres from the north
// end of each building, projected from the individual shop locations.
function coffee(f: Front, top: number) {
  const { box, face, label, quad, p } = f
  face(0, f.w, 31.1, top, 0.027, evergreen)
  box(0, f.w, top - 0.24, top - 0.12, -0.21, 0.414, bronze)
  face(0, f.w, 36.003, 37.03, 0.043, 0x654333)
  for (let u = 0.18; u < f.w; u += 0.422) face(u, u + 0.029, 36.003, 37.03, 0.054, 0x311d15)
  for (const [l, r, t] of [
    [0.06, 5.54, 0],
    [5.79, 10.48, 2],
    [10.72, 13.99, 0],
    [14.23, 15.76, 2],
    [15.97, 19.19, 3],
  ]) {
    display(f, l, r, 32.5, 35.95, 0.122, t, l === 14.23)
    box(r, r + 0.17, 31.96, 36.11, 0.08, 0.22, evergreen)
    if (l === 14.23) continue
    box(l, r, 32.41, 33.52, 0.026, 0.255, evergreen)
    face(l + 0.093, r - 0.093, 32.97, 33.435, 0.265, 0x182d24)
    box(l - 0.02, r + 0.02, 33.51, 33.564, 0.11, 0.329, bronze)
  }
  label('THE SOUK', 2.93, 36.52, 0.166, 3, 0.4)
  label('MAIZ', 8.29, 36.52, 0.166, 1.93, 0.41)
  // Helvetiker has no accented I.
  quad(
    p(8.609, 36.773, 0.17),
    p(8.706, 36.773, 0.17),
    p(8.826, 36.896, 0.17),
    p(8.67, 36.896, 0.17),
    cream,
    6,
  )
  label('S T A R B U C K S', 14.99, 36.51, 0.166, 6.28, 0.579)
  // Marquee with rods, close-spaced joists and exposed warm lights.
  box(0.02, f.w, 35.84, 35.978, 0.014, 1.65, evergreen)
  face(0, f.w, 35.896, 35.931, 1.672, brass)
  for (let x = 0.1; x < f.w; x += 0.52) box(x, x + 0.037, 35.77, 35.84, 0.11, 1.61, 0xbcb29b)
  for (const x of [0.32, 5.65, 10.69, 14.01, 15.88, 19.27]) {
    quad(
      p(x - 0.022, 35.94, 1.563),
      p(x + 0.022, 35.94, 1.563),
      p(x + 0.022, 37.09, 0.064),
      p(x - 0.022, 37.09, 0.064),
      bronze,
    )
    box(x - 0.018, x + 0.018, 35.59, 35.84, 1.24, 1.268, bronze)
    box(x - 0.064, x + 0.064, 35.5, 35.63, 1.177, 1.316, 0xffda8d)
    face(x - 0.063, x + 0.063, 35.5, 35.63, 1.319, cream, 6)
  }
  for (let i = 0; i < 4; i++) {
    const x = 14.398 + 0.387 * i
    face(x - 0.178, x + 0.178, 35.11, 35.532, 0.22, bronze)
    label('1912'[i], x, 35.31, 0.237, 0.24, 0.302, 0xffd485)
  }
  face(14.25, 15.73, 35.57, 35.817, 0.2, evergreen)
  for (const x of [14.47, 15.52]) box(x - 0.026, x + 0.026, 33.58, 34.05, 0.18, 0.267, brass)
  label('CAPPUCCINO    CAFFE', 12.37, 34.013, 0.242, 2.8, 0.13)
  label('LATTE    ESPRESSO', 17.56, 34.013, 0.242, 2.73, 0.13)
  box(0.6, 11.6, top, 40.78, -28, -16, 0xe5d7c1, true)
  box(0.47, 11.74, 40.77, 40.94, -28.09, -15.84, 0x676863)
  box(15.8, 18.62, top, 39.16, -15.7, -13.42, 0xaaaba2, true)
}

function cheese(f: Front, top: number, edge: number) {
  const { box, face, p, quad, label, w } = f
  const east = edge === 0
  const hi = east ? 37.71 : 36.96,
    lo = east ? 34.53 : 33.38
  const white = 0xecd7c5,
    trim = 0x20282f
  const count = edge === 3 ? 4 : edge === 2 ? 2 : 3
  box(0, w, lo - 0.76, top, -0.03, 0.222, white)
  for (let i = 0; i < count; i++) {
    const l = (i * w) / count + 0.23,
      r = ((i + 1) * w) / count - 0.23
    face(l, r, lo - 0.28, hi, 0.254, trim)
    display(f, l + 0.1, r - 0.1, lo, hi - 0.16, 0.291, [3, 2, 1, 3][i])
    face(l + 0.07, r - 0.07, hi - 0.952, hi - 0.913, 0.374, trim)
    if (!east) {
      box(l - 0.19, l, lo - 0.18, hi, 0.21, 0.372, white)
      for (let j = 1; j < 4; j++) face(l - 0.04 * j, l - 0.04 * j + 0.011, lo, hi, 0.376, 0xb4937b)
    }
  }
  if (!east) {
    const depth = edge === 2 ? 1.93 : 1.663
    box(-0.05, w + 0.05, hi - 0.33, hi, 0.19, depth, trim)
    for (const y of [hi - 0.21, hi - 0.111]) face(0, w, y, y + 0.03, depth + 0.011, 0x94928c)
    for (let x = 0.84; x < w; x += 1.54)
      face(x - 0.08, x + 0.08, hi - 0.395, hi - 0.33, depth - 0.3, 0xffca64, 6)
  }
  // Shallow dark wave along the pale, stepped parapet at Pine Street.
  const n = 6 * Math.round(w / 1.68)
  const crest = (i: number) => top + 0.113 * Math.cos((i * Math.PI) / 3)
  for (let i = 0; i < n; i++) {
    const x = (i * w) / n,
      r = ((i + 1) * w) / n,
      a = crest(i),
      b = crest(i + 1)
    quad(
      p(x, a - 0.081, 0.268),
      p(r, b - 0.081, 0.268),
      p(r, b + 0.028, 0.268),
      p(x, a + 0.028, 0.268),
      trim,
    )
    if (a > top || b > top)
      quad(p(x, top - 0.1, 0.236), p(r, top - 0.1, 0.236), p(r, b, 0.236), p(x, a, 0.236), white)
  }
  label(
    east ? 'Sur La Table' : edge === 2 ? "BEECHER'S" : "BEECHER'S  HANDMADE  CHEESE",
    w * 0.5,
    (hi + top) * 0.5 - 0.047,
    0.28,
    w * (east ? 0.36 : 0.718),
    east ? 0.59 : 0.57,
    0x1f2122,
  )
}

export function pikeVendors(row: number, sides: Front[], top: number) {
  if (row === 2443) {
    const f = sides[6]
    for (const i of [5, 6, 7, 8]) upper(sides[i], top, 2, 3.2, bronze)
    arcades(f, top - 5.94, 0.07, 7, {
      0: 'MARKET OPTICAL',
      1: 'PIROSHKY PIROSHKY',
      2: 'TOTEM SMOKEHOUSE',
      3: 'MICHOU DELI',
      4: 'LE PANIER',
    })
    f.box(0, f.w, 37.44, 37.661, -0.075, 1.32, evergreen)
    f.face(0, f.w, 37.534, 37.594, 1.339, brass)
    for (let i = 0; i < 7; i++) {
      const x = (i * f.w) / 7
      f.box(x, x + 0.104, 37.68, top - 0.34, 0.023, 0.179, 0x97764f)
      f.box(x + 0.46, x + 0.82, top, top + 0.92, -13.7, -13.34, 0x7e807b, true)
    }
  } else if (row === 4851) coffee(sides[3], top)
  else for (const i of [0, 2, 3]) cheese(sides[i], top, i)
}
