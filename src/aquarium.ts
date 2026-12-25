import { Color, ShapeUtils, Vector2 } from 'three'
import { footprints } from './footprints.ts'
import { lettering } from './lettering.ts'
import type { Passage } from './passages.ts'
import type { RoofBatch } from './roofBrick.ts'
import type { RoofFixture } from './roofscape.ts'
import { glassTile } from './storefrontAtlas.ts'
import { grid, mainland, terrainHeight, type Point } from './world.ts'

type XYZ = Point & { y: number }
const slate = 0x33444c,
  dark = 0x1e2c33,
  navy = 0x194153,
  cedar = 0xad815d,
  mist = 0xe6e6db,
  apple = 0xb6c791,
  line = 0x597076,
  amber = 0xffcf89

// The two partial OSM shells repeat most of Pier 60 and the west end
// of Pier 59. Join the three habitat roofs on existing survey vertices,
// retaining all five source IDs and one independently repairable shed.
export function aquariumRing(row: number, ring: Point[]): Point[] {
  const corner = (i: number, j: number) => grid(footprints[i][1][j][0], footprints[i][1][j][1])
  if (row === 235 && ring.length === 38)
    return [ring[37], corner(2127, 13), corner(2127, 12), ...ring.slice(18, 30)]
  if (row === 2126 && ring.length === 13)
    return [...ring.slice(0, 4), corner(235, 37), ...ring.slice(9)]
  return ring
}

export function aquariumDeck(row: number, h: number) {
  return row === 234 ? h - 5.25 : row === 235 ? h - 1.35 : h
}

const mix = (a: Point, b: Point, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  z: a.z + (b.z - a.z) * t,
})
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)

export function aquarium(
  g: RoofBatch,
  row: number,
  ring: Point[],
  base: number,
  h: number,
  bottom: number,
  opening: Passage | undefined,
  fixtures: RoofFixture[],
) {
  const deck = aquariumDeck(row, h)
  const low = (opening?.underside ?? bottom) - base
  const at = (q: Point, y: number): XYZ => ({ ...q, y: base + y })
  const ink = new Color()
  function vertex(p: XYZ, color: number, mat: number, u: number, v: number) {
    ink.setHex(color)
    // Keep the shell visible in distant and reflected views after trim
    // culling. Compensate for the gray value of the roof texture.
    if (mat === 4) ink.multiplyScalar(3.65)
    g.positions.push(p.x, p.y, p.z)
    g.colors.push(ink.r, ink.g, ink.b)
    g.uv.push(u, v)
  }
  function quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: number, mat = 5, uv?: number[]) {
    const j = g.positions.length / 3
    const [l, lo, r, hi] = uv ?? [0, 0, distance(a, b), distance(a, d) || Math.abs(a.y - d.y)]
    vertex(a, color, mat, l, lo)
    vertex(b, color, mat, r, lo)
    vertex(c, color, mat, r, hi)
    vertex(d, color, mat, l, hi)
    g.faces[mat].push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  function roof(path: Point[], top: number, color: number, mat = 4) {
    const j = g.positions.length / 3
    for (const p of path) vertex(at(p, top), color, mat, p.x, p.z)
    for (const [a, b, c] of ShapeUtils.triangulateShape(
      path.map((p) => new Vector2(p.x, p.z)),
      [],
    ))
      g.faces[mat].push(j + a, j + c, j + b)
  }
  function contact(path: Point[], lo: number, hi: number) {
    fixtures.push({ base: base + lo, h: hi - lo, ring: path })
  }
  // Clockwise edges in XZ give a right-handed facade frame.
  function wall(a: Point, b: Point) {
    const w = distance(a, b)
    const u = { x: (b.x - a.x) / w, z: (b.z - a.z) / w }
    const n = { x: -u.z, z: u.x }
    const loc = (x: number, z: number) => ({
      x: a.x + u.x * x + n.x * z,
      z: a.z + u.z * x + n.z * z,
    })
    const p = (x: number, y: number, z = 0) => at(loc(x, z), y)
    function face(
      l: number,
      r: number,
      lo: number,
      hi: number,
      z: number,
      color: number,
      mat = 5,
      uv?: number[],
    ) {
      quad(p(l, lo, z), p(r, lo, z), p(r, hi, z), p(l, hi, z), color, mat, uv)
    }
    function box(
      l: number,
      r: number,
      lo: number,
      hi: number,
      back: number,
      front: number,
      color: number,
      solid = false,
    ) {
      face(l, r, lo, hi, front, color)
      face(r, l, lo, hi, back, color)
      for (const [x, s, t] of [
        [l, back, front],
        [r, front, back],
      ])
        quad(p(x, lo, s), p(x, lo, t), p(x, hi, t), p(x, hi, s), color)
      for (const [y, s, t] of [
        [hi, front, back],
        [lo, back, front],
      ])
        quad(p(l, y, s), p(r, y, s), p(r, y, t), p(l, y, t), color)
      if (solid) contact([loc(l, front), loc(r, front), loc(r, back), loc(l, back)], lo, hi)
    }
    function label(
      text: string,
      y: number,
      z: number,
      width: number,
      height: number,
      color = mist,
      x = w / 2,
    ) {
      lettering(g, text, p(x, y, z), n, width, height, color)
    }
    function window(
      l: number,
      r: number,
      lo: number,
      hi: number,
      count: number,
      z: number,
      lit = false,
    ) {
      face(l - 0.095, r + 0.095, lo - 0.093, hi + 0.093, z, mist)
      face(l, r, lo, hi, z + 0.02, dark)
      for (let i = 0; i < count; i++) {
        const x = l + ((r - l) * i) / count,
          right = l + ((r - l) * (i + 1)) / count
        if (lit) {
          // Keep the interior continuous across the mullions of one bay.
          const [s, t, dx, dy] = glassTile([0, 2, 6, 7][Math.floor(l / 7) % 4])
          face(x + 0.045, right - 0.045, lo + 0.04, hi - 0.04, z + 0.048, 0xb0ccd1, 7, [
            (s + 4 + (i * (dx - 8)) / count) / 2048,
            1 - (t + dy - 4) / 1024,
            (s + 4 + ((i + 1) * (dx - 8)) / count) / 2048,
            1 - (t + 4) / 1024,
          ])
        } else
          face(
            x + 0.035,
            right - 0.035,
            lo + 0.025,
            hi - 0.025,
            z + 0.04,
            0x91b2ba,
            0,
            [0.14, 0.99, 1.46, 3.24],
          )
        face(x - 0.035, x + 0.035, lo, hi, z + 0.062, mist)
      }
      face(l, r, hi - 0.32 * (hi - lo), hi - 0.32 * (hi - lo) + 0.065, z + 0.075, mist)
    }
    function railing(start: number, end: number, y: number, z: number) {
      const count = Math.ceil((end - start) / 2.3)
      for (let i = 0; i <= count; i++) {
        const x = start + ((end - start) * i) / count
        face(x - 0.032, x + 0.032, y, y + 1.07, z, line)
        face(x + 0.032, x - 0.032, y, y + 1.07, z, line)
      }
      box(start, end, y + 0.99, y + 1.07, z - 0.06, z + 0.06, dark, true)
      for (const height of [0.27, 0.61]) {
        face(start, end, y + height, y + height + 0.032, z, line)
        face(end, start, y + height, y + height + 0.032, z, line)
      }
    }
    return { w, p, loc, face, box, window, label, railing }
  }
  function eachEdge(path: Point[], fn: (f: ReturnType<typeof wall>, index: number) => void) {
    const forward = ShapeUtils.isClockWise(path.map((p) => new Vector2(p.x, p.z)))
    for (let i = 0; i < path.length; i++) {
      const a = path[i],
        b = path[(i + 1) % path.length]
      fn(forward ? wall(a, b) : wall(b, a), i)
    }
  }
  function drum(
    x: number,
    z: number,
    radius: number,
    lo: number,
    hi: number,
    color: number,
    count = 16,
  ) {
    const path = Array.from({ length: count }, (_, i) => {
      const a = (i * 2 * Math.PI) / count
      return { x: x + Math.cos(a) * radius, z: z + Math.sin(a) * radius }
    })
    eachEdge(path, (f) => f.face(0, f.w, lo, hi, 0, color))
    roof(path, hi, color, 5)
    contact(path, lo, hi)
  }
  function pier59() {
    const [ne, se, sw, nw] = ring
    const west = (t: number) => mix(nw, sw, t),
      east = (t: number) => mix(ne, se, t)
    // 2021 3DEP cut across the transit shed. The monitor starts about
    // four meters inboard of each eave. Match the roof contact bands to
    // the actual pitches, keeping vertical glazing separate from the roof.
    const profile = [
      [0, deck],
      [0.164, deck + 0.82],
      [0.164, h - 2.13],
      [0.48, h],
      [0.52, h],
      [0.836, h - 2.13],
      [0.836, deck + 0.82],
      [1, deck],
    ]
    for (let i = 1; i < profile.length; i++) {
      const [s, y] = profile[i - 1],
        [t, v] = profile[i]
      const a = west(s),
        b = west(t),
        c = east(t),
        d = east(s)
      if (s === t) {
        const f = s < 0.5 ? wall(c, b) : wall(b, c)
        f.face(0, f.w, Math.min(y, v), Math.max(y, v), 0, navy, 4)
        for (let j = 0; j < 38; j++) {
          const l = (f.w * j) / 38,
            r = (f.w * (j + 1)) / 38
          f.window(l + 0.21, r - 0.21, deck + 1.08, h - 2.42, 3, 0.043)
        }
        continue
      }
      quad(at(a, y), at(b, v), at(c, v), at(d, y), i === 4 ? slate : 0x716f6a, 4, [
        s * 22,
        0,
        t * 22,
        122,
      ])
      const divisions = Math.max(1, Math.ceil(Math.abs(v - y) / 0.27))
      for (let j = 0; j < divisions; j++) {
        const l = s + ((t - s) * j) / divisions,
          r = s + ((t - s) * (j + 1)) / divisions
        contact([west(l), west(r), east(r), east(l)], deck, y + ((v - y) * (j + 0.5)) / divisions)
      }
      // Photovoltaic arrays on the south slope at the landward end.
      if (i === 5)
        for (let j = 0; j < 14; j++)
          for (let k = 0; k < 3; k++) {
            function panel(u: number, q: number) {
              return at(
                mix(west(s + (t - s) * q), east(s + (t - s) * q), u),
                y + (v - y) * q + 0.044,
              )
            }
            const u = 0.652 + j * 0.021,
              q = 0.03 + k * 0.29
            quad(
              panel(u, q),
              panel(u, q + 0.275),
              panel(u + 0.0205, q + 0.275),
              panel(u + 0.0205, q),
              j % 3 === 1 ? 0x263d53 : 0x33455c,
            )
          }
    }
    for (const [f, street] of [
      [wall(se, ne), true],
      [wall(nw, sw), false],
    ] as const) {
      const { w, p, face, label, box } = f
      face(0, w, low, deck, 0, navy, 4)
      box(0, w, deck - 0.23, deck + 0.09, -0.06, 0.32, apple)
      for (const x of [0, w - 0.15]) box(x, x + 0.15, -0.3, deck, 0.01, 0.16, mist)
      // Curved false front and a raised circular 59 medallion at both ends.
      const arch = (q: number) => deck + 1.92 + 3.82 * Math.max(0, 1 - ((q - 0.5) / 0.31) ** 2)
      // Keep twenty segments on the curved crown. Each flat shoulder
      // needs only one span and meets the arch at the exact tangent break.
      const station = (j: number) => (j === 0 ? 0 : j === 22 ? 1 : 0.19 + (j - 1) * 0.031)
      for (let j = 0; j < 22; j++) {
        const a = w * station(j),
          b = w * station(j + 1),
          y = arch(station(j)),
          v = arch(station(j + 1))
        quad(p(a, deck, 0.12), p(b, deck, 0.12), p(b, v, 0.12), p(a, y, 0.12), navy, 4)
        quad(p(a, y - 0.14, 0.14), p(b, v - 0.14, 0.14), p(b, v, 0.14), p(a, y, 0.14), apple)
        quad(p(b, deck, -0.06), p(a, deck, -0.06), p(a, y, -0.06), p(b, v, -0.06), slate, 4)
        quad(p(a, y, 0.14), p(b, v, 0.14), p(b, v, -0.06), p(a, y, -0.06), apple)
      }
      label('S E A T T L E   A Q U A R I U M', deck + 0.97, 0.22, w * 0.82, 1.08)
      const circle = (angle: number, r: number) =>
        p(w * 0.5 + r * Math.cos(angle), deck + 3.58 + r * Math.sin(angle), 0.24)
      for (let j = 0; j < 32; j++) {
        const a = (j * Math.PI) / 16,
          b = a + Math.PI / 16
        quad(circle(a, 1.17), circle(b, 1.17), circle(b, 1.045), circle(a, 1.045), mist, 6)
      }
      label('59', deck + 3.58, 0.255, 1.48, 1.28)
      if (street) {
        box(0, w, 4.26, 4.53, 0.04, 0.24, apple)
        for (let i = 0; i < 6; i++) {
          const x = (w * (i + 0.5)) / 6
          f.window(x - 1.21, x + 1.21, 5.38, 7.19, 3, 0.053)
        }
        for (let i = 0; i < 4; i++) f.window(2.4 + i * 7.1, 8.57 + i * 7.1, 0.27, 4, 4, 0.13, true)
        // Covered ticket entry, transom and paired door hardware.
        box(8.65, 23.45, 3.65, 3.88, 0.03, 1.78, slate)
        face(8.64, 23.46, 3.64, 3.71, 1.79, amber, 6)
        for (const center of [12.58, 19.69]) {
          face(center - 1.56, center + 1.56, 2.61, 3.34, 0.22, navy)
          label(center < 16 ? 'ENTRANCE' : 'TICKETS', 2.99, 0.245, 2.12, 0.28)
          for (const sign of [-1, 1]) {
            const x = center + 0.15 * sign
            box(x - 0.03, x + 0.03, 0.81, 1.67, 0.18, 0.31, mist)
          }
        }
      } else {
        box(w * 0.17, w * 0.83, 6.7, 7.01, 0.05, 1.39, slate)
        for (let j = 0; j <= 4; j++) {
          const x = w * (0.17 + 0.165 * j)
          box(x - 0.085, x + 0.085, -0.2, 6.77, 0.02, 0.27, dark)
          if (j < 4) face(x + 0.13, x + w * 0.165 - 0.13, 0.08, 6.63, 0.052, 0x244551)
        }
      }
    }
    for (const [f, south] of [
      [wall(sw, se), true],
      [wall(ne, nw), false],
    ] as const) {
      const { w, face, box } = f
      face(0, w, low, deck, 0, navy, 4)
      box(0, w, deck - 0.17, deck, -0.06, 0.34, dark)
      for (let i = 0; i < 22; i++) {
        const l = (i * w) / 22,
          r = ((i + 1) * w) / 22
        f.window(l + 0.71, r - 0.71, 5.13, 7.08, 4, 0.036)
        face(l, l + 0.12, -0.21, deck - 0.12, 0.025, slate)
        if ((south && i >= 16) || (!south && i < 7)) {
          f.window(l + 0.18, r - 0.18, 0.29, 4.05, 3, 0.09, true)
          box(l, r, 4.13, 4.34, 0.05, 1.88, south ? 0xb85c37 : dark)
        } else if (i % 4 === 1) {
          face(l + 0.42, r - 0.42, 0.12, 4.23, 0.06, 0x3e5c61)
          for (let k = 0; k < 2; k++) {
            const x = l + 0.51 + (k * (r - l - 0.96)) / 2,
              t = x + (r - l - 0.96) / 2 - 0.045
            for (const [y, v] of [
              [0.29, 4.04],
              [4.04, 0.29],
            ])
              quad(
                f.p(x, y, 0.09),
                f.p(t, v, 0.09),
                f.p(t, v + 0.16, 0.09),
                f.p(x, y + 0.16, 0.09),
                mist,
              )
          }
        }
      }
    }
    berth([-3, -1, 0, 1, 2])
  }

  // Dress the mapped shoreline. Inboard decking follows grade so that
  // feet still land on the existing terrain. All timbers face seaward.
  function berth(edges: number[]) {
    const index = mainland.findIndex((p) => Math.hypot(p.x + 393.78, p.z - 1434.96) < 0.12)
    if (index < 24) return
    const water = -base
    for (const edge of edges) {
      const start = mainland[index + edge],
        end = mainland[index + edge + 1]
      // The habitat wall touches the first jog on the north face.
      const f = wall(edge === -3 ? mix(start, end, 0.036) : start, end)
      const { p, face, box, w } = f
      const bays = Math.ceil(w / 4.1)
      const width = edge === -4 ? -0.035 : edge === -3 || edge === -21 ? 0.91 : 1.64
      function grade(x: number, d = 0) {
        const q = f.loc(x, d)
        return terrainHeight(q.x, q.z) - base + 0.09
      }
      for (let i = 0; i < bays; i++) {
        const a = (w * i) / bays,
          b = (w * (i + 1)) / bays
        const y = grade(a),
          z = grade(b)
        const wood = [0x65503f, 0x554536, 0x70574a, 0x594536][i % 4]
        function strip(lo: number, hi: number, r: number, color: number, mat = 5) {
          quad(p(a, y + lo, r), p(b, z + lo, r), p(b, z + hi, r), p(a, y + hi, r), color, mat)
        }
        // A recessed dark skirt masks the solid terrain cutoff between
        // piles. The diagonal braces and fenders stand proud of that face.
        quad(
          p(a, water - 0.65, 0.055),
          p(b, water - 0.65, 0.055),
          p(b, z - 0.28, 0.055),
          p(a, y - 0.28, 0.055),
          0x0c1317,
          4,
        )
        face(a, b, water - 0.3, water + 0.48, 0.092, 0x1c2827)
        quad(
          p(a, water + 0.72, 0.24),
          p(b, z - 0.96, 0.24),
          p(b, z - 0.66, 0.24),
          p(a, water + 1.02, 0.24),
          wood,
        )
        quad(
          p(a, water + 1.02, 0.24),
          p(b, z - 0.66, 0.24),
          p(b, z - 0.66, 0.119),
          p(a, water + 1.02, 0.119),
          0x896957,
        )
        strip(-0.76, -0.43, 0.32, 0x453128)
        strip(-0.43, -0.08, 0.345, wood, 4)
        strip(-0.08, 0, 0.36, 0x93816a)
        const post = (x: number, lo: number, hi: number, l: number, r: number, color: number) => {
          face(x - l, x + l, lo, hi, r, color)
          for (const [u, s, t] of [
            [x - l, 0.06, r],
            [x + l, r, 0.06],
          ])
            quad(p(u, lo, s), p(u, lo, t), p(u, hi, t), p(u, hi, s), color)
          quad(p(x - l, hi, r), p(x + l, hi, r), p(x + l, hi, 0.06), p(x - l, hi, 0.06), color)
        }
        post(a, water - 0.72, y + 0.12, 0.235, 0.64, wood)
        face(a - 0.249, a + 0.249, y + 0.11, y + 0.2, 0.655, 0x849094)
        quad(
          p(a - 0.249, y + 0.2, 0.655),
          p(a + 0.249, y + 0.2, 0.655),
          p(a + 0.249, y + 0.2, 0.058),
          p(a - 0.249, y + 0.2, 0.058),
          0x849094,
        )
        face(a - 0.24, a + 0.24, y - 0.68, y - 0.54, 0.652, dark)
        face(a - 0.24, a + 0.24, water - 0.3, water + 0.58, 0.655, 0x2d342f)
        if (i % 3 === 1) post(a, water + 0.31, y - 0.1, 0.147, 0.83, 0x242529)
        // Deck boards meet the back of the coping, clear of the shed.
        const n = 4
        for (let k = 0; k < n; k++) {
          const d = 0.36 - ((width + 0.36) * k) / n,
            r = 0.36 - ((width + 0.36) * (k + 1)) / n
          const board = (x: number, t: number) => p(x, grade(x, Math.min(0, t)), t)
          quad(
            board(a, d),
            board(b, d),
            board(b, r),
            board(a, r),
            [0x997655, 0x805f49, 0x94775d, 0x8b7057][k],
            4,
          )
        }
        if (edge === -4) continue
        for (const dy of [0.48, 1.07]) {
          strip(dy, dy + 0.044, 0.075, line)
          quad(
            p(b, z + dy, 0.075),
            p(a, y + dy, 0.075),
            p(a, y + dy + 0.044, 0.075),
            p(b, z + dy + 0.044, 0.075),
            line,
          )
        }
        const lamp = i % 5 === 2
        if (lamp) box(a - 0.049, a + 0.049, y - 0.04, y + 2.75, 0.026, 0.124, dark)
        else {
          face(a - 0.049, a + 0.049, y - 0.04, y + 1.12, 0.076, dark)
          face(a + 0.049, a - 0.049, y - 0.04, y + 1.12, 0.076, dark)
        }
        if (lamp) {
          face(a - 0.14, a + 0.14, y + 2.61, y + 2.71, 0.204, line)
          for (let k = 0; k < 6; k++) {
            const globe = (q: number, h: number) =>
              p(
                a + 0.141 * Math.cos((q * Math.PI) / 3),
                y + h,
                0.075 + 0.141 * Math.sin((q * Math.PI) / 3),
              )
            quad(
              globe(k + 1, 2.71),
              globe(k, 2.71),
              globe(k, 2.99),
              globe(k + 1, 2.99),
              0xffdc9f,
              6,
            )
          }
          box(a - 0.18, a + 0.18, y + 2.99, y + 3.05, -0.105, 0.255, dark)
        }
      }
    }
  }

  function pavilion() {
    // The public promenade crosses under the western cantilever. The
    // shared passage builder provides its soffit and structural walls.
    const sill = low + 0.11
    roof(ring, h, 0xafa9a0)
    eachEdge(ring, (f, i) => {
      const { face, w, p, box } = f
      face(0, w, low, h, 0, i === 7 || i === 4 || i === 5 ? dark : cedar, 4)
      box(0, w, h - 0.26, h, -0.13, 0.14, 0x9d9b92)
      f.railing(0.06, w - 0.06, h, -0.12)
      if (i === 7 || i === 4 || i === 5) {
        const n = Math.ceil(w / 2.12)
        for (let j = 0; j < n; j++) {
          const x = (j * w) / n,
            r = ((j + 1) * w) / n
          face(x + 0.033, r - 0.033, sill, h - 0.3, 0.055, 0x7da3ab, 0, [0.17, 0.97, 1.4, 3.22])
        }
        for (let y = sill + 2.3; y < h - 0.3; y += 2.3) face(0, w, y, y + 0.055, 0.085, line)
        if (i === 7) f.label('S E A T T L E   A Q U A R I U M', sill + 0.91, 0.151, w * 0.88, 0.48)
        return
      }
      // Horizontal Alaska yellow cedar screen with an almond-shaped
      // viewing window wrapping the north end of the waterfront facade.
      const rows = Math.ceil((h - 0.25 - sill) / 0.14)
      for (let j = 0; j < rows; j++) {
        const y = sill + ((h - 0.25 - sill) * j) / rows,
          v = y + (h - 0.25 - sill) / rows - 0.018
        const color = [0xbc9168, 0xb68d6a, 0xcb9e72, 0xc39974, 0xb48560][(j * 3 + i) % 5]
        const arc = (level: number) => Math.max(-1, Math.min(1, (level - sill - 3.7) / 2.1))
        if (i === 8 && arc(y) < 1 && arc(v) > -1) {
          const cut = (level: number, s: number) =>
            w * 0.215 + arc(level) * 2.1 + s * 7.65 * Math.sqrt(1 - arc(level) ** 2)
          const a = cut(y, -1),
            b = cut(v, -1),
            c = cut(y, 1),
            d = cut(v, 1)
          quad(p(0, y, 0.112), p(a, y, 0.112), p(b, v, 0.112), p(0, v, 0.112), color)
          quad(p(c, y, 0.112), p(w, y, 0.112), p(w, v, 0.112), p(d, v, 0.112), color)
        } else face(0, w, y, v, 0.112, color)
      }
      if (i === 8) {
        for (let j = 0; j < 9; j++)
          face(
            1.04 + j * 1.84,
            2.79 + j * 1.84,
            sill + 1.4,
            sill + 6,
            0.05,
            0x8cbac2,
            0,
            [0.2, 1, 1.38, 3.21],
          )
      }
      const count = Math.ceil(w / 2.19)
      for (let j = 1; j < count; j++) {
        const x = (w * j) / count
        if (i === 8 && x < 17) continue
        face(x - 0.022, x + 0.022, sill, h - 0.24, 0.135, 0x765546)
      }
    })
    if (opening)
      eachEdge(opening.supports[0], (f) => {
        if (f.w < 5) return
        const n = Math.floor(f.w / 2.18)
        for (let j = 0; j < n; j++)
          f.face(
            0.14 + (j * f.w) / n,
            ((j + 1) * f.w) / n - 0.14,
            0.12,
            low - 0.23,
            0.058,
            0x6997a2,
            0,
            [0.18, 1, 1.39, 3.19],
          )
        f.face(0.13, f.w - 0.13, low - 0.19, low - 0.145, 0.072, amber, 6)
      })
    const terrace = wall(ring[9], ring[8])
    for (let i = 0; i < 5; i++) {
      const u = 6 + i * 6.55
      terrace.box(u, u + 5.6, h, h + 0.48, -5.1, -3.1, 0x936846, true)
      terrace.box(u + 0.11, u + 5.49, h + 0.48, h + 0.62, -4.99, -3.21, 0x6c804c, true)
      terrace.box(u, u + 5.6, h, h + 0.42, -5.74, -5.16, cedar, true)
      for (let k = 0; k < 5; k++) {
        const q = terrace.loc(u + 0.61 + k * 1.06, -4.08 + 0.29 * Math.sin(i + k))
        drum(
          q.x,
          q.z,
          0.49,
          h + 0.62,
          h + 0.83 + (k % 3) * 0.12,
          [0x6b7b48, 0x8c904f, 0x446442][(i + k) % 3],
          7,
        )
      }
    }
    // Public oculus under the corner of the wood-screened overhang.
    const q = terrace.loc(31, -4.45)
    for (let i = 0; i < 32; i++) {
      const disc = (k: number, r: number): XYZ =>
        at(
          { x: q.x + r * Math.cos((k * Math.PI) / 16), z: q.z + r * Math.sin((k * Math.PI) / 16) },
          low - 0.057,
        )
      quad(disc(i, 3.13), disc(i + 1, 3.13), disc(i + 1, 2.78), disc(i, 2.78), line)
      quad(disc(i, 2.76), disc(i + 1, 2.76), disc(i + 1, 0.02), disc(i, 0.02), 0x51bfd1, 6)
    }
  }
  function habitat() {
    if (row === 2126) berth([-4])
    if (row === 2127) berth([-24, -23, -22, -21])
    const hall = row === 235
    roof(ring, deck, hall ? 0x859093 : 0x8e8472)
    eachEdge(ring, (f) => {
      f.face(0, f.w, low, deck, 0, hall ? 0x42484b : 0x7c776a, 4)
      f.face(0, f.w, deck - 0.26, deck, 0.08, line)
      if (f.w < 5) return
      const count = Math.floor(f.w / 2.58)
      for (let j = 0; j < count; j++) {
        const a = (f.w * j) / count,
          b = (f.w * (j + 1)) / count
        f.face(
          a + 0.11,
          b - 0.11,
          deck - 2.8,
          deck - 0.51,
          0.052,
          0x77949e,
          0,
          [0.21, 1.08, 1.33, 3.14],
        )
        f.face(a, a + 0.064, deck - 3, deck - 0.25, 0.11, line)
      }
    })
    if (hall) {
      // Pier 60 wraps around the octagonal exhibit drum and the roof pools.
      const east = wall(ring[5], ring[4])
      east.box(0.2, east.w - 1.9, deck, h, -10.4, -0.19, slate, true)
      const q = grid(47.60769, -122.34322)
      drum(q.x, q.z, 7.65, deck, h - 0.24, dark, 8)
      drum(q.x, q.z, 5.53, h - 0.24, h, 0x9daca9, 24)
    } else {
      const q = row === 2126 ? mix(ring[4], ring[7], 0.5) : grid(47.607867, -122.343514)
      drum(q.x, q.z, 3.85, h, h + 0.28, 0x5c554b)
      drum(q.x, q.z, 3.44, h + 0.28, h + 0.31, 0x478592)
    }
  }
  if (row === 234) pier59()
  else if (row === 2435) pavilion()
  else habitat()
}
