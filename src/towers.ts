import { ShapeUtils, Vector2, Vector3 } from 'three'
import { markFacade, smithFacade, smithDormers } from './towerRelief.ts'
import type { Point } from './world.ts'

type Geometry = { positions: number[]; uv: number[]; colors: number[]; faces: number[][] }
type Tint = [number, number, number]

export function towerHeight(x: number, z: number, h: number, w: number, d: number) {
  // At 8th & Howell a single outline would extrude the entire convention
  // podium to hotel height, obscuring the nested 42/46/152/160 m parts.
  if (
    h === 158 &&
    Math.hypot(x - 656.5, z - 1106.4) < 2 &&
    Math.abs(w - 80.7) < 2 &&
    Math.abs(d - 121.1) < 2
  )
    return 38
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
  if (z > 1100 && z < 2250 && x > 0 && x < 700) {
    if (h === 201 && Math.hypot(x - 337.2, z - 2157.4) < 1.5) return 'f5'
    if (h === 220 && Math.hypot(x - 424.2, z - 2214.8) < 1.5) return 'municipal'
    if ([202, 214, 226, 235, 243].includes(h) && Math.hypot(x - 563, z - 1618) < 30) return 'union'
    if ([159, 167, 179].includes(h) && Math.hypot(x - 26, z - 1648) < 31) return 'russell'
    if ([152, 160].includes(h) && Math.hypot(x - 652, z - 1131) < 4) return 'hyatt'
    if ([37, 156, 157].includes(h) && Math.hypot(x - 323, z - 1686) < 2) return 'yamasaki'
  }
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
  type Height = number | ((p: Point) => number)
  const elevation = (y: Height, p: Point) => (typeof y === 'number' ? y : y(p))
  function roof(pts: Point[], y: Height, tint: Tint, material = 4) {
    const start = g.positions.length / 3
    for (const p of pts) {
      g.positions.push(p.x, elevation(y, p) + base, p.z)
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
  function skin(pts: Point[], lo: Height, hi: Height, color: Tint, mat = 5, upper = pts) {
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
      const ya = elevation(lo, a),
        yb = elevation(lo, b),
        yc = elevation(hi, c),
        yd = elevation(hi, d)
      g.positions.push(
        a.x,
        ya + base,
        a.z,
        b.x,
        yb + base,
        b.z,
        c.x,
        yc + base,
        c.z,
        d.x,
        yd + base,
        d.z,
      )
      const shade = ya < 0 ? 0.62 : 1
      for (const v of [shade, shade, 1, 1]) g.colors.push(color[0] * v, color[1] * v, color[2] * v)
      g.uv.push(along, ya, along + w, yb, along + w, yc, along, yd)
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

  // Square-section mullions can bridge different floor plans and still use
  // the district's opaque metal batch.
  function strut(a: Point, b: Point, lo: number, hi: number, size: number, tint: Tint = steel) {
    skin(rect(a.x, a.z, size, size), lo, hi, tint, 5, rect(b.x, b.z, size, size))
  }

  if (id === 'f5') {
    // At Fifth and Columbia the tower reaches wider floors above a narrow
    // hotel. Each face folds about its diagonal, rising to the NW roof edge.
    const planes = [
      rect(x + 2.5, z, 29, 34),
      rect(x + 2.5, z, 29, 34),
      // At the hotel transition the north-west and south-east steel
      // joints stand proud of the other two corners. Keeping all four
      // on a rectangle would flatten both planes of every lower brace.
      rect(x + 1, z, 36.5, 35.5).map((p, i) => {
        const flare = i % 2 ? -0.9 : 0.32
        return { x: p.x + Math.sign(p.x - x) * flare, z: p.z + Math.sign(p.z - z) * flare }
      }),
      loop,
      loop.map((p) => ({ x: p.x + (p.z > z ? 1.2 : -2.4), z: p.z + (p.x > x ? 1.5 : -0.8) })),
    ]
    const slope = (p: Point) => 192 - 0.35 * (p.x - x) - 0.185 * (p.z - z)
    const heights: Height[] = [floor, 22, 79, 143, slope]
    const palette: Tint[] = [
      [0.42, 0.53, 0.65],
      [0.85, 1.11, 1.28],
      [0.69, 0.94, 1.16],
      [1, 1.2, 1.36],
    ]
    // Keep the NW corner as the first vertex on every level.
    const nw = loop.findIndex((p) => p.x < x && p.z < z)
    for (let k = 3; k < 5; k++) planes[k] = planes[k].slice(nw).concat(planes[k].slice(0, nw))
    for (let k = 0; k < 4; k++) {
      const lower = planes[k],
        upper = planes[k + 1]
      const lo = heights[k],
        hi = heights[k + 1]
      for (let i = 0; i < 4; i++) {
        const a = lower[i],
          b = upper[i],
          c = upper[(i + 1) % 4]
        strut(a, b, elevation(lo, a), elevation(hi, b), 0.39)
        const corners = [a, lower[(i + 1) % 4], c, b].map(
          (p, j) => new Vector3(p.x, base + elevation(j < 2 ? lo : hi, p), p.z),
        )
        markFacade(g, corners, base, k, i, palette[k])
        // The folded panels meet at a common steel knuckle. Lap the
        // corner post and both diagonal channels behind the face plate.
        if (k && (k + i) % 2 === 0) {
          const y = elevation(lo, a)
          box(a.x, a.z, 0.95, 0.95, y - 0.68, y + 0.68, steel)
          box(a.x, a.z, 1.05, 1.05, y - 0.27, y + 0.27, ivory)
        }
      }
    }
    const cap = planes[4]
    roof(cap, slope, [0.3, 0.43, 0.54], 5)
    skin(scale(cap, 1.012), (p) => slope(p) - 0.6, slope, steel)
    for (let j = -4; j <= 4; j++) {
      const cx = x + j * 3.7
      const ridge = rect(cx, z, 0.19, 33)
      skin(ridge, slope, (p) => slope(p) + 0.21, steel)
      roof(ridge, (p) => slope(p) + 0.21, steel, 5)
    }
    return true
  }

  if (id === 'municipal') {
    const stone: Tint = [0.58, 0.49, 0.44],
      tint: Tint = [0.61, 0.71, 0.81]
    skin(loop, floor, 181, tint, 0)
    for (let y = 15; y < 181; y += 4.1) rim(loop, y, 0.75, stone, 1.008)
    fins(loop, 10, 181, stone, 5.45, 0.45)
    for (const sign of [-1, 1]) {
      box(x + sign * 34, z, 2.7, 8, 0, 181, stone)
      box(x + sign * 35.4, z, 1, 4, 0, 181, black)
    }
    rim(loop, 182, 2, steel, 1.033)
    // Continuous glazed barrel vault. The visible ribs follow the crown,
    // which climbs 24 m from the eaves to a narrow service deck.
    let prev = loop,
      y = 181
    for (let i = 1; i <= 9; i++) {
      const angle = (i * Math.PI) / 18
      const top = 181 + 24 * Math.sin(angle)
      const upper = loop.map((p) => ({
        x: x + (p.x - x) * (1 - 0.08 * Math.sin(angle)),
        z: z + (p.z - z) * (0.135 + 0.865 * Math.cos(angle)),
      }))
      skin(prev, y, top, [0.155, 0.36, 0.46], 5, upper)
      for (let j = 0; j < loop.length; j++) {
        const next = (j + 1) % loop.length
        const point = (arr: Point[], t: number) => ({
          x: arr[j].x * (1 - t) + arr[next].x * t,
          z: arr[j].z * (1 - t) + arr[next].z * t,
        })
        const steps = Math.abs(loop[j].x - loop[next].x) > 30 ? 10 : 3
        for (let n = 0; n < steps; n++)
          strut(point(prev, n / steps), point(upper, n / steps), y, top, 0.32, black)
      }
      rim(upper, top, 0.24, black, 1.014)
      prev = upper
      y = top
    }
    roof(prev, y, steel, 5)
    box(x, z, 37, 5, 205, 208, steel)
    for (let j = -4; j <= 4; j++) box(x + 3.93 * j, z, 2.2, 4, 208, 208.6, black)
    // Asymmetric rooftop equipment at the western end of the ridge.
    box(x - 21, z, 11, 10, 202, 215, steel)
    for (let i = 0; i < 5; i++) box(x - 21, z, 11.3, 10.3, 205 + i * 2, 205.63 + i * 2, black)
    for (const s of [-1, 1]) box(x - 21, z + s * 3, 0.44, 0.44, 215, 220, steel)
    return true
  }

  if (id === 'union') {
    const tint: Tint = [0.64, 0.92, 1.24],
      enamel: Tint = [0.74, 0.77, 0.76]
    if (h === 243) {
      // Eastern sail rises to a single corner. Carry the curve round the
      // mapped plan instead of extruding the entire service floor to its peak.
      const slope = (p: Point) => 230 + 0.022 * Math.max(0, p.x - x + 5) ** 2
      skin(loop, floor, 222, tint, 0)
      // Subdivide both long edges for the dip above the equipment well.
      const shell: Point[] = []
      loop.forEach((a, i) => {
        const b = loop[(i + 1) % loop.length]
        const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 3.8)
        for (let j = 0; j < steps; j++)
          shell.push({ x: a.x + ((b.x - a.x) * j) / steps, z: a.z + ((b.z - a.z) * j) / steps })
      })
      skin(shell, 222, slope, enamel)
      const inner = scale(shell, 0.946)
      skin(shell, slope, (p) => slope(p) + 0.04, steel, 5, inner)
      skin(inner.reverse(), 228, slope, enamel)
      roof(loop, 228, steel, 5)
      for (let j = -2; j <= 2; j++) {
        box(x + 5 * j, z, 3.7, 12, 228, 229.3, ivory)
        box(x + 5 * j, z, 3.3, 11.5, 229.3, 229.4, black)
      }
      // The mast is on the west bay, 17 m above the 226 m main roof.
      box(x - 31.7, z, 0.36, 0.36, 226, 243, ivory)
    } else if (h === 235) {
      // The rounded mechanical penthouse at the west end.
      const top = scale(loop, 0.97)
      skin(loop, floor, 226, tint, 0)
      skin(loop, 226, 232, enamel, 5, top)
      roof(top, 232, enamel, 5)
      box(x - 5, z, 5.6, 8, 232, 233.4, steel)
    } else {
      skin(loop, floor, h, tint, 0)
      roof(loop, h, steel)
      fins(loop, Math.max(2, floor), h, [0.36, 0.31, 0.27], 6.5, 0.31)
      if (h !== 226) {
        for (let y = 10; y < h; y += 4.05) if (y - 1.88 > floor) rim(loop, y, 1.88, enamel, 1.04)
      } else {
        for (let y = 18; y < h; y += 16.2) rim(loop, y, 0.29, steel)
        // A short cylindrical bay hangs off the flat west facade.
        const drum = Array.from({ length: 12 }, (_, i) => ({
          x: x - 26.6 + 2.5 * Math.cos((i * Math.PI) / 6),
          z: z - 2.5 * Math.sin((i * Math.PI) / 6),
        }))
        skin(drum, 208, 226, black)
        roof(drum, 226, enamel, 5)
        for (let y = 208; y <= 226; y += 3) rim(drum, y, 0.51, enamel, 1.004)
      }
      rim(loop, h, 1, enamel)
    }
    return true
  }

  if (id === 'russell') {
    // Three parallel blades along the museum block. Mechanical louvres
    // continue above the glass, with a recessed roof behind a thin crest.
    const tint: Tint = h === 179 ? [0.75, 0.95, 1.06] : [0.92, 1.23, 1.34]
    const eave = h === 179 ? 165 : h - 1
    skin(loop, floor, eave, tint, 0)
    for (let y = 30; y < eave; y += 4.06) rim(loop, y, 0.36, steel, 1.008)
    fins(loop, 24, eave, steel, 3.2, 0.19)
    if (h === 179) {
      skin(loop, eave, h - 2, steel)
      for (let i = 0; i < 10; i++) rim(loop, eave + 1 + i * 1.04, 0.28, black, 1.01)
      fins(loop, eave, h, ivory, 3.04, 0.31)
      rim(loop, h, 0.57, ivory)
      roof(loop, h - 2, black, 5)
      for (let j = -4; j <= 4; j++) box(x, z + j * 6.35, 7, 4.3, h - 2, h - 1.6, steel)
    } else {
      rim(loop, h, 1.04, steel)
      roof(loop, h, steel)
    }
    return true
  }

  if (id === 'hyatt') {
    const glass: Tint = [0.62, 0.92, 1.07]
    skin(loop, floor, h, glass, 0)
    roof(loop, h, steel)
    if (h === 152) {
      for (let y = 45; y < h; y += 3.43) rim(loop, y, 0.59, steel)
      fins(loop, 41, h, [0.27, 0.32, 0.35], 3.45, 0.24)
    } else {
      skin(scale(loop, 1.01), 153, 160, steel)
      for (let i = 0; i < 6; i++) rim(loop, 154 + i, 0.34, black, 1.022)
    }
    rim(loop, h, 1, ivory)
    return true
  }

  if (id === 'yamasaki') {
    if (h === 37) {
      // Flare the concrete core into the cantilevered office slab.
      let prev = scale(loop, 0.93)
      skin(prev, floor, 8, ivory)
      for (let i = 1; i <= 8; i++) {
        const next = scale(loop, 0.93 + 1.12 * (i / 8) ** 2)
        skin(prev, 8 + (i - 1) * 3.625, 8 + i * 3.625, ivory, 5, next)
        prev = next
      }
      roof(prev, h, ivory)
    } else if (h === 156) {
      // The pedestal and office floor come from separate, slightly offset
      // polygons. Return the underside into the concrete to close the joint.
      skin(scale(loop, 0.72), 36.5, 36.63, ivory, 5, scale(loop, 1.012))
      skin(loop, 37, h, [0.4, 0.54, 0.68], 0)
      fins(loop, 37, h, ivory, 1.85, 0.55)
      rim(loop, 38, 1.38, ivory)
      rim(loop, h, 2.4, ivory)
      roof(loop, h, steel)
    } else {
      skin(loop, 37, h, steel)
      roof(loop, h, steel)
      box(x, z, 24, 20, h, h + 2, black)
      for (let j = -3; j <= 3; j++) box(x + 3.5 * j, z, 2.1, 17, h + 2, h + 2.6, steel)
    }
    return true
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
  smithFacade(g, loop, base, bottom, h === 141)
  roof(loop, top, ivory)
  // Corbel out below the observation floor, leaving its windows clear.
  // Carry the same deep shadow line around the broad office roof.
  const balcony = h === 141
  const eave = balcony ? top - 3.86 : top
  const flare = balcony ? 0.148 : 0.062
  const course = (f: number) => scale(loop, 1 + flare * f)
  let last = course(0),
    y = eave - 1.28
  for (const [f, drop] of [
    [0.44, 1.08],
    [0.44, 0.91],
    [0.8, 0.58],
    [0.8, 0.42],
    [1, 0.36],
    [1, 0],
    [0, 0.04],
  ]) {
    const next = course(f)
    skin(last, y, eave - drop, ivory, 5, next)
    last = next
    y = eave - drop
  }
  if (h === 141) {
    rim(loop, top, 0.48, ivory, 1.057)
    skin(course(0.955), eave, eave + 0.48, granite)
    skin(course(0.955), eave + 1.03, eave + 1.11, amber, 6)
    fins(course(0.955), eave + 0.46, eave + 1.1, steel, 1.64, 0.056)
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
    smithDormers(g, loop, x, z, base + 117)
    box(x, z, 2.1, 2.1, 138, 139.4, steel)
    box(x, z, 1.56, 1.56, 139.4, 141, blue, 6)
  }
  return true
}
