import { Color } from 'three'
import { wallTint } from './buildingFinishes.ts'
import { lettering } from './lettering.ts'
import type { RoofBatch, Tint } from './roofBrick.ts'
import { terrainHeight, type Point } from './world.ts'

type UV = [number, number, number, number]
type Vertex = [number, number, number]
type Palette = number | Tint
const sash = 0x312e30
const stone = 0xc5b6a4
const iron = 0x272b31
const displayRooms = [
  [0, 2, 0],
  [1, 5, 1],
  [2, 0, 5],
  [3, 0, 3],
  [4, 5, 4],
  [5, 4, 7],
  [6, 7, 1],
  [7, 5, 2],
]

// All selected source rings are counterclockwise. Reverse a single edge
// so that local u follows the lettering, with d towards the sidewalk.
export function frontage(g: RoofBatch, ring: Point[], edge: number, base: number) {
  const a = ring[(edge + 1) % ring.length],
    b = ring[edge]
  const w = Math.hypot(b.x - a.x, b.z - a.z)
  const x = (b.x - a.x) / w,
    z = (b.z - a.z) / w
  const normal = { x: -z, z: x }
  const pos = (u: number, y: number, d = 0) => ({
    x: a.x + u * x - d * z,
    y: base + y,
    z: a.z + u * z + d * x,
  })
  const at = (u: number) => {
    const p = pos(u, 0, 0.24)
    return terrainHeight(p.x, p.z) - base
  }
  const rgb = new Color()
  function color(ink: Palette) {
    if (typeof ink === 'number') rgb.setHex(ink)
    else rgb.fromArray(ink)
  }

  function vertex([u, y, d]: Vertex) {
    g.positions.push(a.x + u * x - d * z, base + y, a.z + u * z + d * x)
    g.colors.push(rgb.r, rgb.g, rgb.b)
  }
  function quad(points: Vertex[], ink: Palette, material = 5, [s, t, r, v]: UV = [0, 0, 1, 1]) {
    const j = g.positions.length / 3
    color(ink)
    for (const p of points) vertex(p)
    g.uv.push(s, t, r, t, r, v, s, v)
    g.faces[material].push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  function face(
    u: number,
    y: number,
    width: number,
    height: number,
    d: number,
    ink: Palette,
    material = 5,
    uv?: UV,
  ) {
    const l = u - width / 2,
      r = u + width / 2
    quad(
      [
        [l, y, d],
        [r, y, d],
        [r, y + height, d],
        [l, y + height, d],
      ],
      ink,
      material,
      uv,
    )
  }

  // Use eight shared vertices for flat-shaded trim and decorative rails.
  function box(
    u: number,
    y: number,
    width: number,
    height: number,
    back: number,
    d: number,
    ink: number,
    material = 5,
  ) {
    color(ink)
    const j = g.positions.length / 3,
      l = u - width / 2,
      r = u + width / 2,
      t = y + height
    for (const depth of [d, back]) {
      vertex([l, y, depth])
      vertex([r, y, depth])
      vertex([r, t, depth])
      vertex([l, t, depth])
      g.uv.push(0, 0, 1, 0, 1, 1, 0, 1)
    }
    const faces = g.faces[material]
    faces.push(j, j + 1, j + 2, j, j + 2, j + 3, j + 7, j + 6, j + 5, j + 7, j + 5, j + 4)
    for (let i = 0; i < 4; i++) {
      const k = j + i,
        next = j + ((i + 1) % 4)
      faces.push(k, k + 4, next + 4, k, next + 4, next)
    }
  }

  function sign(
    label: string,
    u: number,
    y: number,
    d: number,
    width: number,
    height: number,
    ink = 0xffe7bc,
  ) {
    lettering(g, label, pos(u, y, d), normal, width, height, ink)
  }

  // Tile the strip of bare masonry between a lintel and the sill above.
  // Align all cuts to full 14-course texture repeats, including on pilasters.
  function brick(u: number, y: number, width: number, top: number, d: number, paint: string) {
    const tint = wallTint(paint, 3),
      cap = 4 + 4.5 / 14
    for (let t = top; t > y + 0.0001; t -= 9 / 14) {
      const lo = Math.max(y, t - 9 / 14)
      face(u, lo, width, t - lo, d, tint, 3, [u - width / 2, cap - t + lo, u + width / 2, cap])
    }
  }
  function window(
    u: number,
    y: number,
    width: number,
    height: number,
    d: number,
    panes = 1,
    frame = sash,
  ) {
    const s = 1.6 * Math.round(u / 1.6),
      v = Math.round(y / 4) * 4
    face(u, y, width, height, d, 0xebedfc, 0, [
      s + 0.07,
      v + 0.94,
      s + panes * 1.6 - 0.07,
      v + 3.43,
    ])
    for (const h of [y, y + height])
      box(u, h - 0.057, width + 0.17, 0.11, d - 0.028, d + 0.092, frame)
    for (let i = 0; i <= panes; i++) {
      const p = u + width * (i / panes - 0.5)
      box(p, y - 0.04, 0.1, height + 0.08, d - 0.045, d + 0.106, frame)
    }
  }
  function crown(y: number, paint = stone, teeth = true) {
    box(w / 2, y - 0.64, w, 0.26, -0.09, 0.21, paint)
    box(w / 2, y - 0.22, w + 0.21, 0.16, -0.3, 0.4, paint)
    box(w / 2, y - 0.06, w + 0.22, 0.12, -0.35, 0.35, iron)
    if (teeth) {
      const n = Math.round(w / 0.51)
      for (let j = 0; j < n; j++) box(((j + 0.5) * w) / n, y - 0.4, 0.23, 0.18, -0.04, 0.34, paint)
    }
  }
  function doubleHung(u: number, y: number, width: number, height: number, arched = false) {
    window(u, y, width, height, 0.082)
    const center = y + height * 0.53
    box(u, center, width, 0.068, 0.084, 0.19, sash)
    box(u, center + 0.056, 0.04, y + height - center - 0.063, 0.083, 0.14, sash)
    box(u, y - 0.16, width + 0.48, 0.152, -0.02, 0.26, stone)
    const head = y + height + 0.06
    if (!arched) {
      box(u, head, width + 0.4, 0.18, -0.02, 0.2, stone)
      return
    }
    // A low segmental arch of differently fired headers over each sash.
    const pt = (t: number, r: number): Vertex => [
      u + t * (width * 0.5 + 0.095 + r * 0.03),
      head + (1 - t * t) * 0.203 + r * 0.164,
      0.109,
    ]
    for (let i = 0; i < 13; i++) {
      const l = (i * 2) / 13 - 1,
        r = l + 1.88 / 13
      quad([pt(l, 0), pt(r, 0), pt(r, 1), pt(l, 1)], i % 3 === 0 ? 0xbc6844 : 0x8f422e)
    }
  }

  // Reuse glass and interior pixels, omitting the atlas's fictional
  // address strip. The quad order is also the window light spill contract.
  function display(
    start: number,
    end: number,
    grade: number,
    head: number,
    tile: number,
    ink: number,
    door = true,
  ) {
    const width = end - start,
      mid = (start + end) / 2
    box(mid, grade - 0.58, width, head - grade + 0.59, -0.09, 0.054, ink)
    const count = Math.max(2, Math.round((width - 0.35) / 2.04)),
      step = (width - 0.35) / count
    const entry = door ? Math.floor(count * 0.5) : -1
    const transom = head - 0.58
    for (let i = 0; i < count; i++) {
      const u = start + 0.175 + step * (i + 0.5)
      const entrance = i === entry
      const room = entrance && tile === 6 ? 7 : displayRooms[tile][Math.floor(i / 2) % 3]
      const low = grade + (entrance ? 0.065 : 0.39)
      const left = i > 0 && i - 1 !== entry && !entrance && i % 2 ? 0.5 : 0.025
      const right = left < 0.5 && i + 1 < count && i + 1 !== entry && !entrance ? 0.5 : 0.975
      face(
        u,
        low,
        step - 0.054,
        transom - low,
        entrance ? 0.073 : 0.162,
        [0xfff5e8, 0xd8e7fe, 0xffdeb0, 0xe5ded8][i % 4],
        7,
        [(room + left) / 8, entrance ? 0.383 : 0.69, (room + right) / 8, entrance ? 0.625 : 0.995],
      )
      if (entrance) {
        // Set the doors behind their display neighbors. The recess returns
        // to a brass threshold, meeting the actual grade of this entrance.
        box(u, grade - 0.14, step, 0.22, 0.04, 0.39, 0x98816b)
        box(u, low, 0.061, transom - low, 0.055, 0.121, ink)
        for (const dir of [-1, 1]) {
          box(u + dir * 0.16, grade + 1.04, 0.035, 0.41, 0.071, 0.17, 0xd09d63)
          box(u + dir * step * 0.25, grade + 0.115, step * 0.415, 0.16, 0.069, 0.093, 0x9c7752)
        }
      } else {
        box(u, grade - 0.34, step, 0.72, 0.05, 0.168, ink)
        box(u, low - 0.095, step, 0.105, 0.05, 0.266, ink)
        box(u, low - 0.035, step, 0.032, 0.16, 0.286, 0xb9a38c)
      }
      box(u - step / 2, grade - 0.13, 0.087, head - grade + 0.13, 0.05, 0.226, ink)
    }
    window(mid, transom, width - 0.34, 0.51, 0.083, count * 2, ink)
    box(mid, transom - 0.065, width - 0.31, 0.093, 0.051, 0.241, ink)
    for (const k of [start + 0.065, end - 0.065])
      box(k, grade - 0.5, 0.17, head - grade + 0.54, -0.07, 0.24, ink)
  }
  function shop(
    start: number,
    end: number,
    head: number,
    name: string,
    tile: number,
    ink: number,
    canvas?: number,
  ) {
    const u = (start + end) / 2,
      width = end - start
    display(start, end, at(u), head, tile, ink)
    box(u, head, width, 0.67, 0.012, 0.24, ink)
    box(u, head + 0.61, width + 0.02, 0.105, 0.04, 0.33, stone)
    if (canvas !== undefined) {
      const l = start + 0.025,
        r = end - 0.025
      quad(
        [
          [l, head - 0.14, 1.56],
          [r, head - 0.14, 1.56],
          [r, head + 0.57, 0.24],
          [l, head + 0.57, 0.24],
        ],
        canvas,
      )
      box(u, head - 0.49, width - 0.05, 0.365, 1.49, 1.56, canvas)
      if (name)
        sign(
          name,
          u,
          head - 0.3,
          1.572,
          Math.min(width * 0.68, name.length * 0.27),
          0.26,
          canvas === 0xe5d1aa ? 0x2b2630 : 0xffebcd,
        )
    } else if (name)
      sign(name, u, head + 0.333, 0.26, Math.min(width * 0.77, name.length * 0.362), 0.335)
  }
  return {
    w,
    normal,
    pos,
    at,
    quad,
    face,
    box,
    sign,
    brick,
    window,
    crown,
    doubleHung,
    display,
    shop,
  }
}

export type Front = ReturnType<typeof frontage>
