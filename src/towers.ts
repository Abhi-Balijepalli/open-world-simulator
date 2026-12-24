import { ShapeUtils, Vector2 } from 'three'
import type { Point } from './world.ts'

type Geometry = { positions: number[]; uv: number[]; colors: number[]; faces: number[][] }
type Tint = [number, number, number]

export function towerHeight(x: number, z: number, h: number, w: number, d: number) {
  // The parent outline includes a wing south of the actual tower. Extruding it
  // to its OSM height covers the nested parts and their sloping curtain wall.
  if (
    Math.abs(x - 305.6) < 2 &&
    Math.abs(z - 1657.4) < 2 &&
    Math.abs(h - 259) < 2 &&
    Math.abs(w - 77) < 3 &&
    Math.abs(d - 110) < 3
  )
    return 10
  // Align the collision tops of the two shoulders with the modeled roof.
  if (Math.abs(x - 120.5) < 1.5 && Math.abs(z - 1777.5) < 1.5) {
    if (h === 189 && Math.abs(w - 52) < 2 && Math.abs(d - 52) < 2) return 174
    if (h === 219 && Math.abs(w - 45) < 2 && Math.abs(d - 45) < 2) return 212
  }
  return h
}

// [top above grade, east-wall offset, depth] in meters, from the nested OSM
// parts of Rainier Square. Corresponding surfaces are joined at the floor bands.
// See docs/asset-library/skyline.md for the independent 3DEP profile checks.
const slope = [
  [26, 75.4, 43.6],
  [31, 72.7, 43.3],
  [35, 69.9, 43.5],
  [39, 66.9, 43.5],
  [43, 64.1, 43.0],
  [47, 62.1, 42.2],
  [52, 59.7, 42],
  [56, 58.1, 41.6],
  [60, 56.0, 41],
  [64, 54.2, 40.6],
  [68, 52.7, 40.4],
  [72, 51.3, 40],
  [77, 49.9, 39.8],
  [81, 48.7, 39.7],
  [85, 47.6, 39.2],
  [89, 46.3, 39.1],
  [98, 44.3, 38.5],
  [110, 42.3, 37.9],
  [127, 40.1, 37.7],
  [148, 38.5, 37.2],
  [255, 36.4, 36.9],
]

function tower(x: number, z: number, h: number) {
  if (z < 1600 || z > 2460 || x < 88 || x > 350) return
  if (Math.abs(x - 120.5) < 1.5 && Math.abs(z - 1777.5) < 1.5 && [174, 212, 234, 236].includes(h))
    return 'third'
  if (
    (h === 141 && Math.hypot(x - 104, z - 2441) < 2) ||
    (h === 75 && Math.hypot(x - 113.7, z - 2444.9) < 2)
  )
    return 'smith'
  if (Math.abs(x - 286) < 22 && Math.abs(z - 1623) < 4 && slope.some((r) => r[0] === h))
    return 'rainier'
  if (Math.abs(x - 331) < 17 && Math.abs(z - 2238) < 14 && [160, 223, 226, 280, 286].includes(h))
    return 'columbia'
}
export function towerStyle(x: number, z: number, h: number): number | undefined {
  const key = tower(x, z, h)
  if (key) return key === 'smith' ? 2 : 0
}

const steel: Tint = [0.34, 0.38, 0.41],
  ivory: Tint = [0.72, 0.67, 0.57],
  amber: Tint = [1, 0.54, 0.18],
  black: Tint = [0.042, 0.055, 0.064]
const granite: Tint = [0.33, 0.28, 0.24],
  blue: Tint = [0.19, 0.56, 0.98]

/** Emit all sections into the same district and damage range as the source part.
 * Loops run clockwise in XZ. Height offsets are relative to local terrain.
 * Material slots 0/2 use the city's glass/office lighting, 4 the roof painter,
 * 5 flat-shaded metal and stone, 6 tiny emissive features. */
export function towerDetails(
  g: Geometry,
  ring: Point[],
  x: number,
  z: number,
  base: number,
  h: number,
  bottom: number,
): boolean {
  const id = tower(x, z, h)
  if (!id) return false
  const loop = ShapeUtils.isClockWise(ring.map((p) => new Vector2(p.x, p.z)))
    ? ring
    : [...ring].reverse()
  const floor = bottom - base
  function scale(pts: Point[], ratio: number) {
    return pts.map((p) => ({ x: x + (p.x - x) * ratio, z: z + (p.z - z) * ratio }))
  }
  function rect(cx: number, cz: number, w: number, d: number) {
    return [
      { x: cx - w / 2, z: cz - d / 2 },
      { x: cx - w / 2, z: cz + d / 2 },
      { x: cx + w / 2, z: cz + d / 2 },
      { x: cx + w / 2, z: cz - d / 2 },
    ]
  }
  function roof(pts: Point[], y: number, tint: Tint, material = 4) {
    const start = g.positions.length / 3
    for (const p of pts) {
      g.positions.push(p.x, y + base, p.z)
      g.colors.push(...tint)
      g.uv.push(p.x, p.z)
    }
    for (const [a, b, c] of ShapeUtils.triangulateShape(
      pts.map((p) => new Vector2(p.x, p.z)),
      [],
    )) {
      g.faces[material].push(start + a, start + c, start + b)
    }
  }
  function skin(pts: Point[], lo: number, hi: number, color: Tint, mat = 5, upper = pts) {
    let along = 0
    for (let i = 0; i < pts.length; i++) {
      const next = (i + 1) % pts.length
      const a = pts[i],
        b = pts[next],
        c = upper[next],
        d = upper[i]
      const w = Math.hypot(a.x - b.x, a.z - b.z)
      if (w < 0.001) continue
      const start = g.positions.length / 3
      g.positions.push(
        a.x,
        lo + base,
        a.z,
        b.x,
        lo + base,
        b.z,
        c.x,
        hi + base,
        c.z,
        d.x,
        hi + base,
        d.z,
      )
      const shade = lo < 0 ? 0.62 : 1
      for (const v of [shade, shade, 1, 1]) g.colors.push(color[0] * v, color[1] * v, color[2] * v)
      g.uv.push(along, lo, along + w, lo, along + w, hi, along, hi)
      along += w
      g.faces[mat].push(start, start + 1, start + 2, start, start + 2, start + 3)
    }
  }
  function box(
    cx: number,
    cz: number,
    w: number,
    d: number,
    lo: number,
    hi: number,
    color: Tint,
    mat = 5,
  ) {
    const pts = rect(cx, cz, w, d)
    skin(pts, lo, hi, color, mat)
    roof(pts, hi, color, mat)
  }
  function rim(points: Point[], top: number, depth: number, tint: Tint, ratio = 1.012, mat = 5) {
    const outer = scale(points, ratio)
    skin(outer, top - depth, top, tint, mat)
    // Slightly pitched coping with an inward return.
    skin(outer, top, top + 0.044, tint, mat, scale(points, 0.992))
  }
  function fins(pts: Point[], lo: number, hi: number, color: Tint, pitch: number, size: number) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i],
        b = pts[(i + 1) % pts.length]
      const count = Math.max(1, Math.round(Math.hypot(a.x - b.x, a.z - b.z) / pitch))
      for (let j = 0; j < count; j++)
        box(
          a.x + ((b.x - a.x) * j) / count,
          a.z + ((b.z - a.z) * j) / count,
          size,
          size,
          lo,
          hi,
          color,
        )
    }
  }

  if (id === 'columbia') {
    // Five mapped pieces form three interlocking black glass shafts. Separate
    // the mechanical floors, dark spandrels and the parapet-edge LEDs.
    skin(loop, floor, h, [0.19, 0.2, 0.235], 0)
    roof(loop, h, [0.3, 0.31, 0.32])
    fins(loop, 0, h, black, 4.75, 0.18)
    for (let y = 4; y < h - 5; y += 8) rim(loop, y, 0.54, black, 1.006)
    for (let y = 65; y < h - 8; y += 66) {
      rim(loop, y, 3.4, black)
      for (let j = 0; j < 4; j++) rim(loop, y - 0.28 - 0.78 * j, 0.11, [0.16, 0.17, 0.18], 1.018)
    }
    rim(loop, h - 0.54, 2.14, black, 1.018)
    rim(loop, h, 1.13, blue, 1.027, 6)
    if (h === 286) {
      for (const s of [-1, 1]) {
        box(x + s * 5, z + s * 6, 3, 4, h, h + 1.51, black)
        box(x + s * 5, z + s * 6, 0.34, 0.34, h + 1.51, h + 2.19, [1, 0.08, 0.03], 6)
      }
    }
    return true
  }

  if (id === 'rainier') {
    const i = slope.findIndex(([a]) => a === h)
    // Anchor every ring to the same NW corner and elevation. Otherwise the
    // sloping street contributes a different ground datum to every part.
    const at = (j: number) => {
      const [, w, d] = slope[j]
      return [
        [0, 0],
        [0, d],
        [w, d],
        [w, 0],
      ].map(([e, s]) => ({ x: 267.2 + e + s * 0.024, z: 1604 + s - e * 0.024 }))
    }
    const offset = 42.43 - base
    const lo = i ? slope[i - 1][0] + offset : floor
    const hi = h + offset
    const lower = at(Math.max(0, i - 1)),
      upper = at(i)
    const tint: Tint = [0.87, 1.21, 1.44]
    // Recessed backup walls remain if a lower component is removed.
    if (i) skin(scale(lower, 0.963), floor, lo, tint, 0, scale(lower, 0.995))
    if (h === 255) {
      const middle = upper.map((p, j) => ({ x: p.x + (lower[j].x - p.x) * 0.13, z: p.z }))
      skin(lower, lo, lo + 22, tint, 0, middle)
      skin(middle, lo + 22, hi, [1.04, 1.35, 1.48], 0, upper)
      fins(upper, lo + 26, hi, steel, 3.3, 0.18)
      for (let y = lo + 26; y < hi - 3; y += 4) rim(upper, y, 0.28, steel)
      rim(upper, hi, 3, steel, 1.014)
      rim(upper, hi, 0.4, [0.73, 0.91, 1], 1.02, 6)
      box(x, z, 21, 18, hi, hi + 2.6, steel)
      for (let n = -2; n <= 2; n++) box(x + 3.5 * n, z, 1.8, 10, hi + 2.5, hi + 3.2, black)
    } else {
      skin(lower, lo, hi, tint, 0, upper)
      rim(upper, hi, 0.33, steel, 1.007)
      // The curved eastern elevation carries continuous silver mullions.
      for (let n = 0; n <= 11; n++) {
        const post = (pts: Point[]) => {
          const a = pts[2],
            b = pts[3]
          return rect(a.x + ((b.x - a.x) * n) / 11, a.z + ((b.z - a.z) * n) / 11, 0.22, 0.21)
        }
        skin(post(lower), lo, hi, steel, 5, post(upper))
      }
    }
    roof(upper, hi, [1, 1, 1])
    return true
  }

  if (id === 'third') {
    // Rounded bays, granite piers, a stepped cruciform lantern and nested cap.
    const tint: Tint = [0.57, 1.02, 0.88]
    const top = h === 212 ? 207 : h
    if (h === 236) {
      skin(loop, floor, 235.5, steel)
      skin(loop, 235.5, 236, amber, 6)
      roof(loop, 236, amber, 6)
      return true
    }
    if (h === 234) {
      skin(loop, floor, 212, tint, 0)
      let lower = loop,
        y = 212
      for (const [to, s] of [
        [215, 0.88],
        [219, 0.74],
        [224, 0.48],
        [227, 0.27],
        [232, 0.17],
        [234, 0.16],
      ]) {
        const upper = scale(loop, s)
        skin(lower, y, y + 0.45, steel, 5, upper)
        skin(upper, y + 0.45, to, granite)
        fins(upper, y + 0.45, to, ivory, 2.6, 0.21)
        rim(upper, to, 1.36, amber, 1.027, 6)
        y = to
        lower = upper
      }
      roof(lower, 234, granite)
      return true
    }
    skin(loop, floor, top, tint, 0)
    roof(loop, top, [0.68, 0.65, 0.56])
    fins(loop, 0, top, granite, h === 174 ? 4.5 : 3.6, h === 174 ? 0.57 : 0.84)
    if (h === 174) {
      for (let y = 13; y < top; y += 12) rim(loop, y, 0.66, granite)
      rim(loop, top - 11, 4, granite)
      rim(loop, top - 7, 0.52, ivory)
    } else {
      for (let y = 181; y < 207; y += 6) rim(loop, y, 1.3, granite, 1.026)
      const crown = scale(loop, 0.81)
      skin(loop, top, top + 5, granite, 5, crown)
      rim(crown, top + 5, 1.37, amber, 1.015, 6)
      roof(crown, top + 5, granite)
    }
    rim(loop, top, 1.3, granite, 1.029)
    rim(loop, top, 1.25, amber, 1.034, 6)
    return true
  }

  // Smith Tower. Keep the 1914 office base independent of the narrow shaft.
  const top = h === 141 ? 117 : h
  skin(loop, floor, top, [1.53, 1.53, 1.47], 2)
  fins(loop, 0, top, ivory, 3.25, 0.32)
  roof(loop, top, ivory)
  for (let k = 0; k < 4; k++) rim(loop, top - 0.71 * k, 0.36, ivory, 1.02 + 0.007 * (4 - k))
  if (h === 141) {
    rim(loop, top - 5, 0.64, amber, 1.045, 6)
    const tip = scale(loop, 0.105)
    skin(scale(loop, 1.03), 117, 138, ivory, 5, tip)
    for (let i = 0; i < loop.length; i++) {
      const a = loop[i],
        b = tip[i]
      skin(
        rect(x + (a.x - x) * 1.037, z + (a.z - z) * 1.037, 0.27, 0.27),
        117,
        138,
        amber,
        6,
        rect(b.x, b.z, 0.14, 0.14),
      )
    }
    // Set dormer windows into the four sloping faces, just above the cornice.
    for (const side of [-1, 1]) {
      for (const [alongX, r] of [
        [1, 7.65],
        [0, 9.68],
      ]) {
        for (const u of [-3.65, 0, 3.65]) {
          const cx = x + (alongX ? side * r * 0.852 : u),
            cz = z + (alongX ? u : side * r * 0.852)
          const w = alongX ? 1.17 : 2.08,
            d = alongX ? 2.08 : 1.17
          box(cx, cz, w, d, 119.36, 122.02, ivory)
          box(
            cx + (alongX ? side * 0.14 : 0),
            cz + (alongX ? 0 : side * 0.14),
            w - 0.18,
            d - 0.18,
            119.59,
            121.73,
            black,
          )
          skin(rect(cx, cz, w + 0.21, d + 0.21), 122, 123.12, steel, 5, rect(cx, cz, 0.14, 0.14))
        }
      }
    }
    box(x, z, 2.1, 2.1, 138, 139.4, steel)
    box(x, z, 1.56, 1.56, 139.4, 141, blue, 6)
  }
  return true
}
