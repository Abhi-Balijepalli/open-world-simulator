import { ShapeUtils, Vector2 } from 'three'
import { frontage, type Front } from './ballardHistoricFront.ts'
import type { RoofBatch } from './roofBrick.ts'
import type { RoofFixture } from './roofscape.ts'
import { random, type Point } from './world.ts'

const frame = 0x435156,
  mast = 0xe0e2dd,
  copper = 0xba763c,
  soffit = 0x945c32
const blue = 0x334953,
  zinc = 0xb7c1bf

// U runs south along 22nd Avenue NW from the northwest corner. Positive
// depth is west, towards the street. The longer north end curls upwards.
const curve = (u: number) => 0.006 + 0.00253 * (u - 38) ** 2

function plantedRoof(g: RoofBatch, f: Front, base: number, h: number, fixtures: RoofFixture[]) {
  const rng = random(5614)
  const end = f.w
  const roof = (u: number) => h + curve(u)
  const west = 3.07
  const { box, quad } = f
  // The two wings on the alley side step back independently of the
  // planted deck. The first strip also covers the glazed entrance porch.
  function strip(l: number, r: number, east: number, n: number) {
    const m = Math.round((east + west) / 1.27)
    const start = g.positions.length / 3
    for (let i = 0; i <= n; i++) {
      const u = l + (i * (r - l)) / n,
        y = roof(u)
      for (let j = 0; j <= m; j++) {
        const d = west - (j * (east + west)) / m
        const border = j === 0 || j === m || (u === l && l === 0) || u === end
        // Both strips share a clean transverse seam at the dogleg.
        const p = f.pos(u, y + (border || u === 44 ? 0 : rng() * 0.103), d)
        g.positions.push(p.x, p.y, p.z)
        g.uv.push(u, d)
        // Sedum and drier areas follow broad patches rather than a
        // repeating shingle texture. Add a narrow gravel perimeter.
        const dry =
          Math.sin(u * 0.51 + Math.sin(d * 0.45)) * 0.17 +
          Math.cos(d * 0.82 - u * 0.33) * 0.14 +
          rng() * 0.59
        const light = 0.76 + rng() * 0.64
        if (border) g.colors.push(0.25, 0.2, 0.133)
        else
          g.colors.push(
            (0.167 + 0.37 * dry) * light,
            (0.287 + 0.126 * dry) * light,
            (0.07 + 0.061 * dry) * light,
          )
        if (i < n && j < m) {
          const a = start + i * (m + 1) + j,
            b = a + m + 1
          g.faces[5].push(a, b, b + 1, a, b + 1, a + 1)
        }
      }
    }
    // Copper fascia, dark drip edge and exposed fir soffit.
    for (let i = 0; i < n; i++) {
      const a = l + (i * (r - l)) / n,
        b = l + ((i + 1) * (r - l)) / n,
        ya = roof(a),
        yb = roof(b)
      for (const side of [west, -east]) {
        const forward = side === west
        const u = forward ? a : b,
          v = forward ? b : a,
          y = forward ? ya : yb,
          z = forward ? yb : ya
        for (const [lo, hi, ink] of [
          [-0.45, -0.093, copper],
          [-0.093, 0.06, frame],
        ]) {
          quad(
            [
              [u, y + lo, side],
              [v, z + lo, side],
              [v, z + hi, side],
              [u, y + hi, side],
            ],
            ink,
          )
        }
      }
      quad(
        [
          [a, ya - 0.45, -east],
          [b, yb - 0.45, -east],
          [b, yb - 0.45, west],
          [a, ya - 0.45, west],
        ],
        soffit,
      )
    }
    for (const u of [l, r]) {
      if (u === 44 && l === u) continue
      const a = u === l ? -east : u === 44 ? -23.16 : west,
        b = u === l ? west : -east
      const y = roof(u)
      quad(
        [
          [u, y - 0.45, a],
          [u, y - 0.45, b],
          [u, y + 0.04, b],
          [u, y + 0.04, a],
        ],
        copper,
      )
    }
    // Contact strips approximate the slope within the host footprint.
    // They belong to the building and disappear with its first fracture.
    const cut = (i: number) => Math.max(0.06, Math.min(end - 0.12, l + ((r - l) * i) / n))
    for (let i = 0; i < n; i++) {
      const u = cut(i),
        v = cut(i + 1)
      const back = east - 0.25
      fixtures.push({
        base: base + h,
        h: curve((u + v) / 2) + 0.046,
        ring: [f.pos(u, 0, -0.07), f.pos(v, 0, -0.07), f.pos(v, 0, -back), f.pos(u, 0, -back)],
      })
    }
  }
  strip(0, 44, 34.47, 44)
  strip(44, end, 23.16, 9)

  // Deep transverse beams and the ends of the thin cantilevered rafters.
  for (let i = 0; i < 41; i++) {
    const u = ((i + 0.5) * end) / 41,
      y = roof(u)
    box(u, y - 0.671, 0.125, 0.247, -1.08, 3.27, copper)
  }
  for (const u of [1.6, 9.8, 17.9, 32.2, 38.7, 44.4, 51.2]) {
    const y = roof(u) - 0.9
    box(u, y, 0.23, 0.48, -0.5, 3.19, 0xd29a60)
    box(u, y - 0.055, 0.34, 0.12, 2.25, 2.68, mast)
    // Eight-sided steel mast, widening from its toe to the bearing.
    const at = (i: number, high: boolean): [number, number, number] => {
      const angle = (i * Math.PI) / 4,
        r = high ? 0.122 : 0.066
      return [u + Math.sin(angle) * r, high ? y : -1.4, 2.48 + Math.cos(angle) * r]
    }
    for (let i = 0; i < 8; i++)
      quad([at(i, false), at(i + 1, false), at(i + 1, true), at(i, true)], mast)
    box(u, y - 0.065, 0.13, 0.018, 0.31, 2, 0xffc881, 6)
  }
  for (const u of [0, end]) {
    const y = roof(u)
    for (let j = 0; j < (u ? 26 : 38); j++)
      box(u + (u ? 0.52 : -0.52), y - 0.38, 1.77, 0.28, 2.5 - j, 2.62 - j, 0xcb8747)
  }
  // Photovoltaics face south above the north edge. Clerestory and
  // small paired drain covers break up the wide planted roof.
  for (let i = 0; i < 16; i++) {
    const d = -1 - i * 1.98,
      y = roof(1)
    quad(
      [
        [1.98, y - 0.14, d],
        [1.98, y - 0.14, d - 1.93],
        [0.23, y + 0.39, d - 1.93],
        [0.23, y + 0.39, d],
      ],
      0x39536a,
    )
    box(0.28, y + 0.29, 0.13, 0.114, d - 1.96, d, frame)
    box(1.98, y - 0.182, 0.077, 0.084, d - 1.96, d, zinc)
  }
  const y = roof(24.5)
  box(24.5, y - 0.27, 2.65, 0.97, -10, -3.8, frame)
  box(24.5, y + 0.69, 2.77, 0.09, -10.1, -3.7, zinc)
  for (let i = 0; i < 5; i++)
    box(24.5, y + 0.77, 2.56, 0.036, -9.91 + i * 1.21, -8.78 + i * 1.21, blue)
  fixtures.push({
    base: base + h,
    h: y - h + 0.81,
    ring: [
      f.pos(23.17, 0, -3.8),
      f.pos(25.83, 0, -3.8),
      f.pos(25.83, 0, -10),
      f.pos(23.17, 0, -10),
    ],
  })
  for (let j = 0; j < 3; j++)
    for (const dir of [-1, 1])
      box(
        37.5,
        h + 0.01,
        0.57,
        0.11,
        -5 - j * 11 + dir * 0.47,
        -4.5 - j * 11 + dir * 0.47,
        0xa29e8b,
      )
}

// Ballard Branch Library and Neighborhood Service Center. The 16-point
// footprint and its 7.5 m reference roof stay in the district damage range.
export function ballardLibrary(
  g: RoofBatch,
  ring: Point[],
  base: number,
  h: number,
  bottom: number,
  fixtures: RoofFixture[],
) {
  const front = frontage(g, ring, 4, base)
  const { box, face, quad, sign, w } = front
  const radius = 3.55,
    straight = w - radius
  const start = g.positions.length / 3
  const points = ring.map(({ x, z }) => new Vector2(x, z))
  for (const p of points) {
    g.positions.push(p.x, base + h - 0.032, p.y)
    g.uv.push(p.x, p.y)
    g.colors.push(0.48, 0.633, 0.252)
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(points, []))
    g.faces[4].push(start + a, start + c, start + b)
  for (let i = 0; i < ring.length; i++) {
    if (i === 4) continue
    const f = frontage(g, ring, i, base)
    const inset = i === 3 ? radius : 0
    const width = f.w - inset
    const middle = inset + width / 2
    const low = bottom - base
    f.face(middle, low, width, h - low - 0.033, 0, [0.61, 0.65, 0.66], 2, [0, 3.82, width, 4.25])
    if (width < 3) continue
    const panels = Math.max(1, Math.round((width - 0.9) / 1.66))
    if (i === 10 || i === 11 || i === 12 || i === 8 || i === 14 || i === 2) {
      f.face(middle, 2.25, width - 0.76, 3.74, 0.025, 0xbbdadd, 0, [
        0.06,
        0.96,
        1.6 * panels - 0.06,
        3.36,
      ])
      continue
    }
    f.window(middle, 1.34, width - 0.77, 4.95, 0.08, panels, frame)
    if (i === 1 || i === 7 || i === 13) {
      for (let k = 0; k < 11; k++)
        f.box(width / 2, 3.74 + k * 0.215, width - 0.42, 0.051, 0.18, 0.42, zinc)
      f.box(width / 2, 3.5, width + 0.05, 0.18, 0.05, 1.6, copper)
      for (let k = 0; k < panels * 2; k++)
        f.box((width * (k + 0.5)) / (panels * 2), 3.34, 0.1, 0.235, 0.2, 1.78, soffit)
    }
  }
  // Glazed street wall. The clerestory changes height with every bay
  // and the children's reading room wraps around the south corner.
  const glass = (u: number, d: number, v: number, e: number) => {
    const y = 3.47
    const a = h + curve(u) - 0.42,
      b = h + curve(v) - 0.42
    const s = 1.6 * Math.round(u / 1.6)
    quad(
      [
        [u, y, d],
        [v, y, e],
        [v, b, e],
        [u, a, d],
      ],
      0x8fb7bf,
      0,
      [s + 0.07, 4.94, s + 1.53, 7.43],
    )
    box(u, y, 0.074, a - y, d - 0.029, d + 0.084, frame)
  }
  face(straight / 2, bottom - base, straight, 3.75 - bottom + base, -0.056, 0x506063, 2, [
    0,
    3.82,
    straight,
    4.25,
  ])
  for (let i = 0; i < 30; i++) {
    const u = (straight * i) / 30,
      v = (straight * (i + 1)) / 30
    glass(u, 0, v, 0)
  }
  for (const y of [4.53, 5.83]) box(straight / 2, y, straight, 0.06, 0, 0.098, frame)
  for (const [l, r, tile, door] of [
    [0, 5.4, 5, 0],
    [5.4, 16, 2, 0],
    [16, 24, 7, 1],
    [24, 33, 2, 1],
    [33, 43, 0, 0],
    [43, straight, 5, 0],
  ]) {
    front.display(l, r, front.at((l + r) / 2), 3.54, tile, frame, !!door)
  }
  for (let i = 0; i < 7; i++) {
    const angle = (i * Math.PI) / 14,
      next = angle + Math.PI / 14
    const u = straight + radius * Math.sin(angle),
      v = straight + radius * Math.sin(next)
    const d = radius * (Math.cos(angle) - 1),
      e = radius * (Math.cos(next) - 1)
    glass(u, d, v, e)
    quad(
      [
        [u, -1.36, d],
        [v, -1.36, e],
        [v, 3.49, e],
        [u, 3.49, d],
      ],
      0x96babb,
      0,
      [1.67, 0.94, 3.13, 3.43],
    )
    box(u, -1.36, 0.075, 4.86, d - 0.042, d + 0.058, frame)
  }
  for (const u of [0, w]) {
    const a = u === 0 ? -9.27 : 0,
      b = u === 0 ? 0 : -9.27
    const y = h + curve(u)
    quad(
      [
        [u, h - 0.13, a],
        [u, h - 0.13, b],
        [u, y - 0.4, b],
        [u, y - 0.4, a],
      ],
      blue,
    )
  }
  // Rolled metal-clad meeting room projects in front of the entrance.
  // Return the projecting face into the glazed corners with narrow seams.
  const depth = (x: number) =>
    0.18 + 1.39 * Math.max(0, Math.sin(((x - 5.3) * Math.PI) / 10.8)) ** 0.55
  const top = (x: number) => 5.23 + 0.136 * (x - 5.3)
  for (let i = 0; i < 27; i++) {
    const u = 5.3 + i * 0.4,
      v = u + 0.4
    const a = depth(u),
      b = depth(v)
    quad(
      [
        [u, -1, a],
        [v, -1, b],
        [v, 5.15, b],
        [u, 5.15, a],
      ],
      i % 3 ? 0xb2baba : 0xaab4b3,
    )
    quad(
      [
        [u, 5.15, a],
        [v, 5.15, b],
        [v, top(v), b],
        [u, top(u), a],
      ],
      zinc,
    )
    quad(
      [
        [u, top(u), a],
        [v, top(v), b],
        [v, top(v), 0],
        [u, top(u), 0],
      ],
      frame,
    )
    for (let j = 0; j < 10; j++) {
      const y = 1.05 + j * 0.42
      quad(
        [
          [u, y, a + 0.005],
          [v, y, b + 0.005],
          [v, y + 0.021, b + 0.005],
          [u, y + 0.021, a + 0.005],
        ],
        0x7f8b90,
      )
    }
  }
  front.window(10.75, 1.31, 5.98, 2.15, 1.6, 7, 0xc6caca)
  box(24.5, 3.57, 17, 0.78, 0, 0.315, 0x303d41)
  sign('BALLARD LIBRARY', 24.5, 3.99, 0.322, 9.3, 0.547)
  box(24.5, 3.44, 17.4, 0.129, 0, 2.08, 0xc6603f)
  box(24.5, 3.402, 16.95, 0.04, 1.77, 1.93, 0xffe8bb, 6)
  plantedRoof(g, front, base, h, fixtures)
}
