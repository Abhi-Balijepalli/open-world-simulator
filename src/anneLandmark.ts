import { Color, ShapeUtils, Vector2 } from 'three'
import { wallTint } from './buildingFinishes.ts'
import { lettering } from './lettering.ts'
import { glassTile } from './storefrontAtlas.ts'
import { storefronts } from './storefronts.ts'
import { grid, type Point } from './world.ts'

type Geometry = { positions: number[]; uv: number[]; colors: number[]; faces: number[][] }
type Vertex = [number, number, number]
type Plan = [number, number]

const enamel = 0x25667a,
  zinc = 0x929599,
  slate = 0x393e44,
  shadow = 0x191e24
const cream = 0xffedc8,
  tube = 0x9edfff,
  stone = 0xaca69f
const east = Math.cos(Math.PI / 6)

// SIFF Cinema Uptown. Positive u runs north along the storefront, d east
// toward Queen Anne Avenue. The marquee is centered on the raised parapet
// 27 m north of the south corner, not the midpoint of the whole parcel.
export function anneLandmark(g: Geometry, ring: Point[], base: number, h: number, bottom: number) {
  const p = grid(47.623373, -122.356866)
  function at(u: number, d: number) {
    return { x: p.x + (27 + u) * 0.5 + east * d, z: p.z - (27 + u) * east + 0.5 * d }
  }
  const start = g.positions.length / 3
  const outline = ring.map((q) => new Vector2(q.x, q.z))
  if (!ShapeUtils.isClockWise(outline)) outline.reverse()
  const deck = h - 0.76
  for (const q of outline) {
    g.positions.push(q.x, base + deck, q.y)
    g.colors.push(0.71, 0.72, 0.72)
    g.uv.push(q.x, q.y)
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(outline, []))
    g.faces[4].push(start + a, start + c, start + b)

  // The nine clear courses straddle the 4 m seam between the window
  // lintel and the next sill. Keep the sill's baked shadow off the brick.
  const vTop = 4 + 4.5 / 14
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length]
    const width = a.distanceTo(b)
    const tint = wallTint((a.x - p.x) * 0.5 - (a.y - p.z) * east > 36.2 ? '#a07359' : '#878585', 3)
    for (let y = deck; y > bottom - base; y -= 9 / 14) {
      const low = Math.max(bottom - base, y - 9 / 14)
      const j = g.positions.length / 3
      for (const q of [a, b]) g.positions.push(q.x, base + low, q.y)
      for (const q of [b, a]) g.positions.push(q.x, base + y, q.y)
      const vLow = vTop - y + low
      g.uv.push(0.2, vLow, 0.2 + width, vLow, 0.2 + width, vTop, 0.2, vTop)
      for (const level of [low, low, y, y]) {
        const shade = Math.min(1, 0.74 + Math.max(0, level) * 0.06)
        g.colors.push(...tint.map((v) => v * shade))
      }
      g.faces[3].push(j, j + 1, j + 2, j, j + 2, j + 3)
    }
  }

  function quad(points: Vertex[], paint: number, material = 5, tile?: readonly number[]) {
    const j = g.positions.length / 3
    const ink = new Color(paint)
    for (const [u, y, d] of points) {
      const { x, z } = at(u, d)
      g.positions.push(x, y + base, z)
      g.colors.push(ink.r, ink.g, ink.b)
    }
    if (tile) {
      const [s, t, w, h] = tile
      const left = (s + 3) / 2048,
        right = (s + w - 3) / 2048,
        lo = 1 - (t + h - 3) / 1024,
        hi = 1 - (t + 3) / 1024
      g.uv.push(left, lo, right, lo, right, hi, left, hi)
    } else g.uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    g.faces[material].push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  function panel(
    u: number,
    d: number,
    w: number,
    lo: number,
    hi: number,
    color: number,
    mat = 5,
    tile?: readonly number[],
  ) {
    const a = u - w / 2,
      b = u + w / 2
    quad(
      [
        [a, lo, d],
        [b, lo, d],
        [b, hi, d],
        [a, hi, d],
      ],
      color,
      mat,
      tile,
    )
  }
  function box(
    u: number,
    d: number,
    w: number,
    depth: number,
    lo: number,
    hi: number,
    color: number,
    mat = 5,
  ) {
    const a = u - w / 2,
      b = u + w / 2,
      f = d + depth / 2,
      r = d - depth / 2
    panel(u, f, w, lo, hi, color, mat)
    panel(u, r, -w, lo, hi, color, mat)
    for (const [x, t, v] of [
      [a, r, f],
      [b, f, r],
    ])
      quad(
        [
          [x, lo, t],
          [x, lo, v],
          [x, hi, v],
          [x, hi, t],
        ],
        color,
        mat,
      )
    for (const [y, t, v] of [
      [hi, f, r],
      [lo, r, f],
    ])
      quad(
        [
          [a, y, t],
          [b, y, t],
          [b, y, v],
          [a, y, v],
        ],
        color,
        mat,
      )
  }

  // Other shop bays share the same source polygon and damage range.
  for (const [u, d, width] of [
    [-18.1, 0, 17.6],
    [18.8, 0, 18.7],
    [34.8, 1.21, 11.5],
  ]) {
    const q = at(u, d)
    storefronts(g, q.x, q.z, 0.5, -east, width, base + 4.4, Math.round(3173 + u), 2.2)
    box(u, d + 0.06, width, 0.28, deck - 0.38, deck - 0.17, stone)
    box(u, d + 0.12, width, 0.31, deck - 0.16, deck, zinc)
  }
  for (const [u, d, w] of [
    [-12, -24, 4.4],
    [-4, -12, 3.1],
    [35, -19, 3.4],
  ]) {
    box(u, d, w, 2.2, deck, deck + 0.53, zinc)
    for (let i = -1; i <= 1; i++)
      box(u + i * w * 0.29, d, w * 0.23, 1.61, deck + 0.53, deck + 0.64, slate)
  }

  // Stepped cast-stone surround and the paired narrow windows either side.
  box(0, 0.08, 9.4, 0.57, deck - 0.15, h - 0.08, 0x888481)
  for (const [u, w, top] of [
    [-6.85, 4.4, deck],
    [0, 9.45, h],
    [6.85, 4.4, deck],
  ]) {
    box(u, 0.32, w, 0.24, top - 0.48, top - 0.12, stone)
    box(u, 0.19, w + 0.04, 0.64, top - 0.12, top, slate)
  }
  box(0, 0.14, 18.05, 0.45, 3.74, 3.86, stone)
  for (const s of [-1, 1]) {
    box(s * 4.56, 0.31, 0.32, 0.26, deck - 0.46, h - 0.15, stone)
    box(s * 8.82, 0.1, 0.34, 0.42, -0.32, deck - 0.42, stone)
    const u = s * 6.28
    box(u, 0.13, 1.65, 0.32, 3.85, 6.23, stone)
    panel(u, 0.31, 1.12, 3.87, 5.97, shadow)
    panel(u, 0.335, 0.95, 3.93, 5.88, s < 0 ? 0xffc57c : 0x3c4351, 6)
    for (const y of [4.45, 5.14]) box(u, 0.35, 1.01, 0.055, y, y + 0.038, slate)
    // Cast stone volutes run out from the jambs onto the sill.
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 7; j++) {
        const a = (j * Math.PI) / 14,
          b = a + Math.PI / 14
        const scroll = (t: number, r: number): Vertex => [
          u + sign * (1.64 - r * Math.cos(t)),
          4.79 - r * Math.sin(t),
          0.24,
        ]
        const q = [scroll(a, 0.87), scroll(b, 0.87), scroll(b, 0.73), scroll(a, 0.73)]
        quad(sign > 0 ? q : q.reverse(), stone)
      }
      box(u + sign * 0.64, 0.324, 0.105, 0.09, 6.04, 6.145, zinc)
    }
  }

  // Recessed doors, stainless concession counter and four illuminated
  // poster cases. Glass uses the same reflected interiors and sidewalk
  // irradiance mask as the other district storefronts.
  box(-6.29, 0.036, 4.95, 0.11, -0.35, 2.99, shadow)
  for (let i = 0; i < 4; i++) {
    const u = -7.96 + i * 1.09
    // Crop out the generic shop number and opening hours on the left door.
    const [left, top] = glassTile(2, true)
    panel(u, 0.117, 1.02, 0.1, 2.53, 0xe8d9c4, 7, [left + 128, top + 56, 128, 264])
    box(u, 0.158, 1.04, 0.052, 1.08, 1.13, zinc)
    box(u + 0.52, 0.144, 0.06, 0.08, 0.03, 2.58, zinc)
  }
  lettering(
    g,
    '511',
    { ...at(-6.32, 0.15), y: base + 2.72 },
    { x: east, z: 0.5 },
    0.39,
    0.17,
    cream,
  )
  for (const s of [-1, 1]) {
    box(s * 3.78, 0.21, 0.67, 0.54, -0.26, 3, 0x706f70)
    box(s * 3.78, 0.29, 0.86, 0.58, 2.67, 2.97, stone)
  }
  box(0, 0.16, 6.92, 0.43, -0.15, 1.22, zinc)
  box(0, 0.27, 6.98, 0.47, 1.2, 1.29, slate)
  // Pressed diamond-pattern stainless sheet. Alternate the direction
  // of the creases so highlights follow the folds under moving light.
  for (let i = 0; i < 32; i++) {
    const x = (i - 16) * 0.214
    for (let j = 0; j < 4; j++) {
      const y = 0.27 + j * 0.223
      function fold(s: number, t: number): Vertex {
        return [x + s * 0.214, y + t * 0.223, 0.389 + ((i + j + s + t) % 2) * 0.022]
      }
      const corners = [fold(0, 0), fold(1, 0), fold(1, 1), fold(0, 1)]
      if ((i + j) % 2) corners.push(corners.shift()!)
      quad(corners, 0xc1c2c8)
    }
  }
  for (const y of [0.23, 1.17]) panel(0, 0.421, 6.89, y, y + 0.026, 0x7786aa, 6)
  for (let i = 0; i < 4; i++) {
    const u = (i - 1.5) * 1.71
    panel(u, 0.33, 1.71, 1.29, 2.95, 0xffd5a2, 7, glassTile([2, 0, 2, 7][i]))
    box(u + 0.855, 0.341, 0.048, 0.078, 1.29, 2.95, slate)
    const x = 4.76 + 1.08 * i
    box(x, 0.112, 0.93, 0.29, 0.65, 2.55, shadow)
    panel(x, 0.27, 0.82, 0.72, 2.48, cream, 6)
    panel(x, 0.29, 0.77, 1.27, 2.46, [0x594676, 0xa16533, 0x167078, 0x9d4744][i], 6)
    // A small run of original Puget Sound travel prints.
    for (let j = -4; j <= 4; j++) {
      const y = 2.15 + j * 0.041
      panel(
        x + 0.135 * (i % 2 ? 1 : -1),
        0.304,
        0.38 * Math.sqrt(1 - (j / 4.6) ** 2),
        y,
        y + 0.041,
        cream,
        6,
      )
    }
    for (let j = 0; j < 9; j++) {
      const u = x - 0.38 + j * 0.084
      const crest = 1.76 + 0.21 * Math.cos(0.73 * j + i)
      quad(
        [
          [u, 1.39, 0.32],
          [u + 0.084, 1.39, 0.32],
          [u + 0.084, 1.76 + 0.21 * Math.cos(0.73 * (j + 1) + i), 0.32],
          [u, crest, 0.32],
        ],
        shadow,
        6,
      )
      panel(u + 0.04, 0.31, 0.06, 1.31, 1.342 + 0.023 * Math.sin(j + i), cream, 6)
    }
    lettering(
      g,
      'SIFF',
      { ...at(x, 0.312), y: base + 0.986 },
      { x: east, z: 0.5 },
      0.55,
      0.19,
      shadow,
    )
  }
  for (const [u, label] of [
    [-0.83, 'POPCORN'],
    [2.57, 'TICKETS'],
  ] as const) {
    box(u, 0.407, 1.03, 0.127, 1.28, 2.36, slate)
    panel(u, 0.478, 0.956, 1.93, 2.31, 0xab3e28, 6)
    lettering(
      g,
      label,
      { ...at(u, 0.492), y: base + 2.124 },
      { x: east, z: 0.5 },
      0.82,
      0.14,
      cream,
    )
    panel(u, 0.476, 0.91, 1.32, 1.91, u < 0 ? 0xda7c27 : 0x3d5264, 6)
    for (let i = -3; i <= 3; i++)
      panel(
        u + i * 0.123,
        0.489,
        0.123,
        1.33,
        1.54 + 0.046 * Math.cos(i * 4),
        u < 0 ? 0xffda86 : 0x1c303b,
        6,
      )
  }
  box(0, 0.94, 18.08, 2, 2.92, 3.31, enamel)
  panel(0, 1.946, 18.05, 2.96, 3.255, 0x095781, 6)
  for (let i = -8; i <= 8; i++) box(i, 1.6, 0.14, 0.14, 2.9, 2.93, cream, 6)

  // The marquee is a projecting wedge, readable in both directions of
  // traffic. Trim follows three planes around its clipped nose.
  function wedge(w: number, d: number): Plan[] {
    return [
      [-w, 0.24],
      [-w, d],
      [-0.44, d + (w - 0.44) * 0.62],
      [0.44, d + (w - 0.44) * 0.62],
      [w, d],
      [w, 0.24],
    ]
  }
  function tier(path: Plan[], lo: number, hi: number, color: number, mat = 5, crown = path) {
    for (let i = 0; i < path.length; i++) {
      const next = (i + 1) % path.length
      const [a, b] = path[i],
        [c, d] = path[next]
      quad(
        [
          [a, lo, b],
          [c, lo, d],
          [crown[next][0], hi, crown[next][1]],
          [crown[i][0], hi, crown[i][1]],
        ],
        color,
        mat,
      )
    }
    for (const y of [lo, hi]) {
      const row = (y === lo ? path : crown).map(([x, z]): Vertex => [x, y, z])
      if (y === lo) row.reverse()
      for (const i of [1, 3]) quad([row[0], row[i], row[i + 1], row[i + 2]], color, mat)
    }
  }
  tier(wedge(3.47, 2.22), 2.89, 3.43, 0x104dbc, 6)
  for (let i = 0; i < 5; i++) tier(wedge(3.49, 2.25), 2.94 + i * 0.096, 2.98 + i * 0.096, tube, 6)
  tier(wedge(3.49, 2.25), 3.43, 5.52, enamel, 5, wedge(3.99, 1.94))
  tier(wedge(4.09, 1.99), 5.52, 5.66, slate)
  tier(wedge(3.7, 2.14), 5.66, 6.56, 0x0c3d89, 6)
  tier(wedge(3.73, 2.15), 5.652, 5.698, 0x4bbfff, 6)
  tier(wedge(3.73, 2.15), 6.53, 6.574, 0x498aff, 6)
  for (const sign of [-1, 1]) {
    const c = 1 / Math.hypot(1, 0.62),
      s = 0.62 * c * sign
    const normal = { x: east * c + 0.5 * s, z: 0.5 * c - east * s }
    function point(u: number, y: number, d: number): Vertex {
      return [sign * 2.2 + u * c + d * s, y, 3.09 - u * s + d * c]
    }
    function face(w: number, lo: number, hi: number, d: number, color: number, top = w) {
      quad(
        [point(-w / 2, lo, d), point(w / 2, lo, d), point(top / 2, hi, d), point(-top / 2, hi, d)],
        color,
        6,
      )
    }
    function text(label: string, y: number, d: number, w: number, height: number, color: number) {
      const [u, , z] = point(0, y, d)
      lettering(g, label, { ...at(u, z), y: base + y }, normal, w, height, color)
    }
    face(3.44, 3.51, 5.48, 0.035, shadow, 4.07)
    face(3.31, 3.58, 5.41, 0.05, cream, 3.93)
    for (let i = 1; i < 6; i++)
      face(3.3 + 0.1 * i, 3.58 + i * 0.306, 3.59 + i * 0.306, 0.061, 0xd3bd98)
    text('SEATTLE', 5.04, 0.087, 2.23, 0.32, shadow)
    text('INTERNATIONAL', 4.49, 0.087, 3.09, 0.32, shadow)
    text('FILM FESTIVAL', 3.94, 0.087, 2.8, 0.32, shadow)
    for (let i = -10; i <= 10; i++) {
      for (const y of [3.43, 5.59]) {
        const u = i * (y < 4 ? 0.159 : 0.196)
        quad(
          [
            point(u - 0.033, y - 0.034, 0.15),
            point(u + 0.033, y - 0.034, 0.15),
            point(u + 0.033, y + 0.034, 0.15),
            point(u - 0.033, y + 0.034, 0.15),
          ],
          0xffc777,
          6,
        )
      }
    }
    // Individual blue backplates keep the neon rim centered on each
    // glyph. The smaller letters sit on a pair of raised mounting rails.
    for (const [i, letter] of [...'UPTOWN'].entries()) {
      const offset = (i - 2.5) * 0.578
      for (const [d, w, height, color] of [
        [0.074, 0.538, 0.82, 0x2255eb],
        [0.109, 0.47, 0.736, 0xd0eaff],
      ]) {
        const [u, , z] = point(offset, 6.11, d)
        lettering(g, letter, { ...at(u, z), y: base + 6.11 }, normal, w, height, color)
      }
    }
    for (const u of [-1.19, 0, 1.19]) {
      const [x, , z] = point(u, 6.56, -0.072)
      box(x, z, 0.044, 0.06, 6.5, 7.02, slate)
    }
    for (const y of [6.7, 6.97]) face(3, y, y + 0.023, -0.042, shadow)
    text('siff cinema', 6.865, 0.005, 2.98, 0.43, 0x84ebff)
  }
}
