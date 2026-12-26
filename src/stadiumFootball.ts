import type * as T from 'three'
import {
  Venue,
  turfGrain,
  type Plan,
  type XYZ,
  up,
  stone,
  white,
  iron,
  steel,
  brick,
  mix,
} from './stadiumKit.ts'

const pitch = 5.76
const navy = 0x385882,
  light = 0xcce7ff

function drawField(c: CanvasRenderingContext2D) {
  // Full 120-yard playing area. The outer sidelines and apron are separate
  // from the two 10-yard end zones.
  c.scale(1024 / 78, 1024 / 128)
  c.translate(39, 64)
  c.fillStyle = '#225039'
  c.fillRect(-39, -64, 78, 128)
  c.scale(0.9144, 0.9144)
  const half = 80 / 3
  c.fillStyle = '#e1e7df'
  c.fillRect(-half - 1.8, -61.8, 2 * half + 3.6, 123.6)
  for (let y = -50; y < 50; y += 5) {
    c.fillStyle = y % 10 ? '#427d49' : '#376c45'
    c.fillRect(-half, y, half * 2, 5.08)
  }
  for (let end = 0; end < 2; end++) {
    c.rotate(Math.PI)
    c.fillStyle = '#132d46'
    c.fillRect(-half, -60, 2 * half, 10)
    c.fillStyle = '#f1f7f2'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold 7.5px sans-serif'
    c.fillText('S E A T T L E', 0, -54.4)
    c.fillStyle = '#f5f7f2'
    for (let y = -50; y < 50; y++) {
      if (y % 5 === 0) c.fillRect(-half, y - 0.1, 2 * half, 0.2)
      else for (const x of [-half, -3.42]) c.fillRect(x, y - 0.085, 0.68, 0.17)
    }
    c.save()
    c.rotate(Math.PI / 2)
    c.font = 'bold 2.5px sans-serif'
    for (let i = -40; i <= 40; i += 10) c.fillText(String(50 - Math.abs(i)), i, half - 8)
    c.restore()
  }
  c.fillStyle = '#faf9ef'
  c.fillRect(-half, 49.88, 2 * half, 0.24)
  turfGrain(c)
}

function turf(g: Venue) {
  g.field.quad(0xffffff, [-39, pitch, -64], [39, pitch, -64], [39, pitch, 64], [-39, pitch, 64])
  for (const s of [-1, 1]) {
    g.solid.beam(0xeed142, [0, pitch, s * 56.9], [0, pitch + 3.05, s * 54.87], 0.24)
    g.trim.beam(0xf8da32, [-2.82, 8.81, s * 54.87], [2.82, 8.81, s * 54.87], 0.17)
    for (const k of [-1, 1]) g.trim.box(0xffdc3a, k * 2.82, 14.14, s * 54.87, 0.16, 10.66, 0.16)
    g.trim.box(navy, 0, pitch + 0.9, s * 56.72, 0.56, 1.8, 0.72)
    for (let z = -16; z <= 16; z += 8) {
      g.trim.box(0xc0cbce, s * 32, pitch + 0.3, z, 0.68, 0.62, 6)
      g.trim.box(navy, s * 33.4, pitch + 0.67, z, 0.42, 1.4, 6.8)
    }
  }
}

const sideline = [
  -110, -100, -90, -80, -70, -60, -45, -30, -15, 0, 15, 30, 45, 60, 70, 80, 90, 100, 110,
]
// LiDAR section through the east and west roof membranes. The arch springs
// at the four brick pylons. Each membrane pitches down toward the facade.
function canopy(g: Venue, s: number) {
  const inner = (z: number) => 52.7 + 4.6 * (z / 110) ** 2
  const outer = (z: number) => 114.5 - 29.4 * (z / 110) ** 2 - 24.6 * (z / 110) ** 6
  const level = (z: number, x: number) => 67.35 - 15.63 * (z / 110) ** 2 - 0.168 * (x - inner(z))
  const rim = (z: number, x: number, rise = 0): XYZ => [s * x, level(z, x) + rise, z]
  const arch = (z: number): XYZ => [
    s * (60.5 - 2.7 * (z / 110) ** 2),
    84.7 - 32.5 * (z / 110) ** 2,
    z,
  ]
  const lower = (z: number) => rim(z, inner(z) + 1)
  for (let n = 0; n < 40; n++) {
    const z = -110 + n * 5.5,
      b = z + 5.5
    const p = lower(z),
      q = lower(b),
      u = rim(z, outer(z)),
      v = rim(b, outer(b))
    g.solid.quad([0x243d63, 0x263e64, 0x223b63, 0x293f65][n % 4], p, q, v, u)
    g.solid.beam(white, arch(z), arch(b), 1.15, 1.5)
    g.solid.beam(white, p, q, 1.4)
    g.paint.beam(0xafb9c2, u, v, 0.55, 0.6)
    g.lamps.beam(0xb4ceff, [u[0], u[1] - 0.34, z], [v[0], v[1] - 0.34, b], 0.2, 0.17)
    if (!(n % 2)) {
      g.solid.beam(white, arch(z), lower(b + 5.5), 0.67)
      g.solid.beam(white, arch(b + 5.5), p, 0.67)
      g.trim.beam(0x83919d, rim(z, inner(z) + 2, -1), rim(z, outer(z), -1), 1.05, 1.18)
      for (let j = 0; j < 9; j++) {
        const v = inner(z) + 3.2 + j * 1.17
        if (v + 0.99 > outer(z)) break
        const x = s * v,
          y = level(z, v) - 1.78
        g.lamps.quad(
          0xffeed2,
          [x - 0.5, y, z - 0.31],
          [x + 0.5, y, z - 0.31],
          [x + 0.5, y, z + 0.31],
          [x - 0.5, y, z + 0.31],
        )
      }
    }
    g.trim.beam(0x43536f, rim(z, inner(z) + 1, 0.09), rim(z, outer(z), 0.09), 0.09)
    if (n >= 12 && n < 28) {
      const l = (n - 12) / 16,
        r = l + 1 / 16
      const a = s > 0 ? -z : z,
        end = s > 0 ? -b : b
      for (const label of ['LUMEN', 'FIELD'] as const) {
        const x = label === 'LUMEN' ? 68 : 85
        g.sign(
          label,
          rim(a, x, 0.19),
          rim(end, x, 0.19),
          rim(end, x + 14, 0.19),
          rim(a, x + 14, 0.19),
          l,
          r,
        )
      }
    }
  }
  for (const k of [-1, 1]) {
    const x = s * 58,
      z = k * 109.8
    g.solid.box(brick, x, 28.8, z, 8.7, 45.4, 8)
    g.paint.box(0xd9bc9d, x, 46.2, z, 9.3, 1.05, 8.5)
    g.solid.box(0x7f4a3f, x, 50.6, z, 4.8, 3.6, 5.6)
    g.trim.box(white, x, 52.4, z, 3.7, 0.42, 5)
    for (const dx of [-3.1, 3.1]) g.trim.box(0xc77f60, x + dx, 29, z + 4.14 * k, 0.63, 41, 0.57)
  }
}

function sidelines(g: Venue, s: number) {
  // The three terraces overlap in plan. The upper tier tapers at the
  // corners, exposing the north entrance and the end-zone screens.
  const foot = (z: number): Plan => [39 * s, z]
  const aisle = (z: number): Plan => [s * (64 - 10 * (z / 87) ** 4), z]
  const facade = (z: number): Plan => [s * (109 - 23 * (z / 110) ** 2 - 16 * (z / 110) ** 6), z]
  const seat = (z: number): Plan => [s * (70 - 13 * (z / 107) ** 4), z]
  const slot = (z: number): Plan => [s * (57 - 8 * (z / 81) ** 4), z]
  const top = (z: number) => 53.9 - 8.1 * (z / 110) ** 2
  for (let i = 0; i < sideline.length - 1; i++) {
    const j = sideline[i],
      k = sideline[i + 1]
    const a = facade(j),
      b = facade(k)
    const under = (p: Plan) => mix(p, [0, 0], 0.045)
    const c = under(a),
      d = under(b)
    const f = (z: number) => slot(z * 0.74),
      r = (z: number) => seat(z * 0.91)
    g.bank(navy, foot(j * 0.584), foot(k * 0.584), aisle(j * 0.79), aisle(k * 0.79), 7.26, 20.2)
    g.bank(0x496685, f(j), f(k), r(j), r(k), 22.9, 29.4)
    g.bank(0x2b507c, r(j), r(k), c, d, 32.1, (top(j) + top(k)) / 2)
    g.solid.wall(steel, aisle(j * 0.79), aisle(k * 0.79), 16, 23)
    g.glass.wall(0x86aaba, r(j), r(k), 27, 32)
    g.solid.quad(0x313e46, up(c, top(j)), up(d, top(k)), up(d, 27), up(c, 27))
    g.solid.wall(brick, a, b, 3, 31)
    g.solid.quad(0x9b9890, up(a, 31), up(b, 31), up(d, 31), up(c, 31))
    const front = (t: number, depth: number): Plan => {
      const [x, z] = mix(a, b, t)
      return [x + s * depth, z]
    }
    for (let y = 7; y <= 26; y += 4.4) {
      g.glass.wall(y < 10 ? 0x598290 : 0x394351, front(0.1, 0.08), front(0.9, 0.08), y, y + 3.55)
      g.trim.beam(stone, up(front(0.04, 0.2), y), up(front(0.96, 0.2), y), 0.56, 0.38)
      g.trim.beam(brick, up(front(0.5, 0.2), y), up(front(0.5, 0.2), y + 3.55), 0.58)
      if ((i + Math.round(y)) % 4 === 1)
        g.lamps.wall(0xffd196, front(0.15, 0.14), front(0.43, 0.14), y + 2.94, y + 3.04)
    }
    g.trim.beam(0xc18b72, up(a, 4), up(a, 31.2), 1.05)
    g.paint.beam(stone, up(a, 31), up(b, 31), 0.84, 0.58)
    g.trim.beam(iron, up(a, 31), up(c, top(j)), 0.86)
    g.trim.beam(steel, up(c, 31), up(d, top(k)), 0.72)
    g.trim.beam(steel, up(c, top(j)), up(d, 31), 0.72)
    const edge = (z: number) => [facade(z)[0] + s * 3, top(z) + 3, z] as XYZ
    g.trim.beam(brick, up(a, 31), edge(j), 1.15)
    g.trim.beam(steel, up(a, 31), edge(k), 0.61)
    g.trim.beam(steel, up(b, 31), edge(j), 0.61)
    if (i > 1 && i < 16)
      g.trim.beam(0x838e98, edge(j), [edge(j)[0], 57.7 - 12 * (j / 110) ** 2, j], 0.72)
  }
  for (let z = -8; z <= 8; z += 4) g.solid.box(steel, s * 108, 21, z, 4.5, 32, 2.2)
  for (const k of [-1, 1]) {
    const a: Plan = [s * 39, k * 64.24],
      b: Plan = [s * 54, k * 86.9]
    const end: Plan = [s * 23, k * 64.24],
      corner: Plan = [s * 27, k * 86.9]
    g.bank(navy, end, a, corner, b, 7.26, 20.2)
    g.solid.wall(0x3c4756, b, corner, 5, 20)
    const x = s * 48,
      z = k * 105
    g.solid.box(brick, x, 17, z, 15, 24, 8)
    g.glass.box(0x6998a8, x, 19, z + k * 4.18, 12, 18, 0.46)
    for (let y = 11; y < 29; y += 4) g.trim.box(stone, x, y, z + k * 4.46, 13, 0.54, 0.56)
    g.trim.beam(steel, [s * 22, 26, k * 102], [s * 58, 48, k * 109], 0.75)
  }
}

function tower(g: Venue) {
  // Hawk's Nest, separate from the two upper decks. The long face of the
  // tapered clock tower is visible from Pioneer Square to the north.
  g.bank(navy, [-23, -64.24], [23, -64.24], [-27, -86.9], [27, -86.9], 7.26, 20.2)
  g.bank(0x536d86, [-26, -75], [26, -75], [-8.5, -107], [8.5, -107], 16.5, 36)
  for (const s of [-1, 1]) {
    g.solid.quad(
      0x3d4345,
      [s * 26, 16.5, -75],
      [s * 8.5, 36, -107],
      [s * 8.5, 5, -107],
      [s * 26, 5, -75],
    )
    g.solid.quad(0x514843, [s * 9, 5, -107], [s * 9, 69, -107], [s * 5, 69, -113], [s * 5, 5, -113])
    g.trim.box(brick, 5.05 * s, 36, -113, 1.1, 65, 1.3)
    g.solid.box(0x753f35, s * 33, 19, -115.2, 8, 27, 8)
    for (let x = 4; x < 32; x += 4) g.trim.box(steel, x * s, 20, -117, 0.35, 25, 0.31)
    const p = (x: number, y: number): XYZ => [s * x, y, -116]
    for (let j = 0; j < 4; j++) {
      const x = 27 + j * 7.5
      g.trim.beam(0x9babad, p(x, 32), p(x + 7.5, 40), 0.43)
      g.trim.beam(0x9babad, p(x + 7.5, 32), p(x, 40), 0.43)
    }
    g.solid.box(steel, s * 42, 36, -114.7, 29, 7.9, 2.2)
    g.glass.box(0x4d667c, s * 42, 36, -113.5, 28, 6.9, 0.33)
    g.lamps.box(light, s * 42, 39.1, -113.25, 27, 0.32, 0.25)
  }
  g.solid.box(0x283141, 0, 36, -110, 10, 66, 6)
  g.solid.box(0x192838, 0, 53, -107, 18, 29, 2)
  g.lamps.box(0x1c5a7a, 0, 52, -105.95, 16, 25, 0.1)
  g.sign('SEAHAWKS', [-7.8, 46, -105.8], [7.8, 46, -105.8], [7.8, 43, -105.8], [-7.8, 43, -105.8])
  for (const y of [54, 58, 62])
    g.lamps.box(y === 58 ? 0x7fa829 : 0xa6bbc1, 0, y, -105.85, 12, 0.4, 0.14)
  g.sign('SEATTLE', [-7.8, 52, -105.8], [7.8, 52, -105.8], [7.8, 48, -105.8], [-7.8, 48, -105.8])
  g.sign('LUMEN', [4.5, 68, -113.3], [-4.5, 68, -113.3], [-4.5, 65.5, -113.3], [4.5, 65.5, -113.3])
  for (let j = 0; j < 4; j++) {
    const y = 16 + j * 12
    for (let i = 0; i < 24; i++) {
      const edge = (n: number, r: number): XYZ => [
        Math.sin((n * Math.PI) / 12) * r,
        y + r * Math.cos((n * Math.PI) / 12),
        -113.12,
      ]
      g.lamps.quad(
        [0x889ba0, 0x91b832, 0xefbe32, 0xe7ece5][j],
        edge(i, 4.42),
        edge(i + 1, 4.42),
        edge(i + 1, 0.04),
        edge(i, 0.04),
      )
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    const mark = (r: number): XYZ => [Math.sin(a) * r, 52 + Math.cos(a) * r, -113.3]
    g.trim.beam(iron, mark(3.5), mark(4.2), 0.21)
  }
  for (let i = 0; i < 9; i++) {
    const y = 7 + i * 6.7
    for (const s of [-1, 1]) {
      const a: XYZ = [s * 5.41, y, -113.4],
        b: XYZ = [s * 9.21, y, -107]
      g.trim.beam(steel, a, b, 0.38)
      g.trim.beam(steel, a, [b[0], y + 6.7, b[2]], 0.37)
      g.trim.beam(steel, b, [a[0], y + 6.7, a[2]], 0.37)
    }
  }
  g.trim.box(iron, 0, 52, -113.23, 0.21, 7.6, 0.12)
  g.trim.box(iron, 1.4, 52, -113.18, 2.91, 0.21, 0.12)
  g.bank(navy, [-23, 64.24], [23, 64.24], [-27, 86.9], [27, 86.9], 7.26, 20.2)
  g.bank(0x335888, [-49, 82], [49, 82], [-54, 101], [54, 101], 22.9, 31.2)
  g.bank(navy, [-54, 100], [54, 100], [-51, 119], [51, 119], 33, 46.2)
  g.solid.box(brick, 0, 20, 116, 102, 34, 18)
  g.solid.box(iron, 0, 44, 112, 29, 12, 6)
  g.lamps.box(0x24709f, 0, 44, 108.8, 27, 10.6, 0.25)
  g.sign(
    'SEATTLE    7      0    04:32',
    [12.6, 45.8, 108.6],
    [-12.6, 45.8, 108.6],
    [-12.6, 42.2, 108.6],
    [12.6, 42.2, 108.6],
  )
  g.sign('LUMEN FIELD', [-32, 36, 125.3], [32, 36, 125.3], [32, 29, 125.3], [-32, 29, 125.3])
}

function events(g: Venue) {
  const a: Plan = [-101.8, 121.5],
    b: Plan = [19.8, 144.9],
    c: Plan = [-7, 290.8],
    d: Plan = [-99.9, 289.5]
  const shell = (points: Plan[], y: number, color: number) => {
    g.solid.quad(color, up(points[0], y), up(points[1], y), up(points[2], y), up(points[3], y))
    for (let i = 0; i < 4; i++) g.solid.wall(brick, points[i], points[(i + 1) % 4], 3, y)
  }
  shell([a, b, c, d], 20.85, 0xd6d4c9)
  const e: Plan = [84, 157],
    f: Plan = [63, 288]
  shell([b, e, f, c], 26.1, 0x828588)
  for (let i = 0; i < 9; i++) {
    const x = i * 0.108 + 0.02
    for (let j = 0; j < 8; j++) {
      const z = 0.03 + j * 0.12
      const panel = (q: number, t: number) => up(mix(mix(a, d, t), mix(b, c, t), q), 21.01)
      g.paint.quad(
        i % 3 === 1 ? 0x4d5b6d : 0x374658,
        panel(x, z),
        panel(x + 0.098, z),
        panel(x + 0.098, z + 0.111),
        panel(x, z + 0.111),
      )
    }
    const h = up(mix(a, d, i / 9), 20.75)
    g.trim.box(stone, h[0] - 0.3, 12, h[2], 1.2, 17.5, 1.6)
  }
  for (let i = 0; i < 4; i++) {
    const x = -92 + i * 22
    g.glass.box(0x64868f, x, 11.5, 290.8, 19, 8, 0.7)
    for (let j = -9; j <= 9; j += 3) g.trim.box(iron, x + j, 11.5, 291.2, 0.3, 8, 0.3)
  }
  g.sign('EVENT CENTER', [-86, 20, 291.2], [-22, 20, 291.2], [-22, 16, 291.2], [-86, 16, 291.2])
  for (let i = 0; i < 12; i++) {
    const u = i / 12,
      v = (i + 1) / 12
    const left = mix(a, d, u),
      right = mix(a, d, v)
    const facade = (p: Plan, dx: number): Plan => [p[0] - dx, p[1]]
    g.glass.wall(0x5c7983, facade(left, 0.08), facade(right, 0.08), 9, 16)
    g.trim.beam(stone, up(facade(left, 0.41), 9), up(facade(right, 0.41), 9), 0.5)
    g.trim.beam(stone, up(facade(left, 0.41), 16), up(facade(right, 0.41), 16), 0.5)
    for (let k = 1; k <= 4; k++) {
      const x = facade(mix(left, right, k / 4), 0.15)
      g.trim.beam(steel, up(x, 9), up(x, 16), 0.2)
    }
  }
  g.solid.box(iron, -103.2, 18.3, 205, 1.14, 4.5, 58)
  g.sign(
    'EVENT CENTER',
    [-103.9, 20.4, 179],
    [-103.9, 20.4, 231],
    [-103.9, 16.4, 231],
    [-103.9, 16.4, 179],
  )
  for (let i = 0; i < 4; i++) {
    const z = 164 + 30 * i
    g.solid.box(stone, -86, 22, z, 8, 2.15, 5.7)
    for (let j = 0; j < 4; j++) g.trim.box(iron, -86, 23.13, z - 1.8 + j * 1.1, 6, 0.2, 0.58)
  }
  for (let j = 0; j < 7; j++) {
    const y = 6 + j * 3.01
    g.glass.wall(0x313c45, [84.35, 157], [63.35, 288], y, y + 2.1)
    g.glass.wall(0x313c45, [63, 288.15], [-7, 290.95], y, y + 2.1)
  }
  for (let i = 0; i < 12; i++) {
    const p = mix(e, f, i / 12)
    g.trim.box(stone, p[0] + 0.4, 16, p[1], 0.86, 21, 1.3)
    g.trim.box(stone, 62 - i * 5.65, 16, 288.8 + i * 0.22, 1, 21, 1.1)
    for (let j = 0; j < 4; j++) {
      const p = (v: number) => up(mix(mix(b, c, i / 12), mix(e, f, i / 12), v), 26.25)
      g.trim.beam(0xe9e9d8, p(j / 4 + 0.06), p(j / 4 + 0.16), 0.13, 0.06)
    }
  }
}

// North Plaza climbs from the parking apron to the field entrance. A
// solid sloped plane supports the shallow ornamental stair treads.
function northPlaza(g: Venue) {
  const concrete = 0xbeb6a8
  const north = (x: number, z: number): XYZ => [x, 6.52 + (z + 176) * 0.017, z]
  const edge = (t: number, z: number) => north((-87 + 174 * t) * (1 - (z + 176) / 203), z)
  for (let i = 0; i < 10; i++) {
    const a = i / 10,
      b = (i + 1) / 10
    g.solid.quad(
      i % 2 === 0 ? concrete : 0xb7afa2,
      edge(a, -176),
      edge(b, -176),
      edge(b, -95),
      edge(a, -95),
    )
    if (i > 0) g.trim.beam(0x7a7167, edge(a, -176), edge(a, -95), 0.13, 0.09)
  }
  for (const s of [-1, 1]) {
    g.solid.quad(
      concrete,
      edge(s < 0 ? 0 : 1, -176),
      north(s * 114, -142),
      north(s * 103, -58),
      edge(s < 0 ? 0 : 1, -95),
    )
    g.solid.quad(
      concrete,
      north(s * 103, -58),
      north(s * 77, -58),
      north(s * 50, -95),
      edge(s < 0 ? 0 : 1, -95),
    )
    g.solid.wall(concrete, [s * 87, -176], [s * 114, -142], 4, 6.5)
    for (const x of [39, 66]) {
      const z = x === 39 ? -146 : -130
      g.trim.box(steel, s * x, 12, z, 0.31, 10, 0.31)
      g.lamps.box(0xffd8a3, s * x, 17, z, 1.4, 0.49, 1.4)
    }
    for (let j = 0; j <= 7; j++) {
      const x = s * (12 + j * 5)
      g.trim.box(steel, x, 15.5, -120, 0.57, 16, 0.44)
      g.glass.box(0x547788, x, 11, -120, 4.6, 4.7, 0.28)
      g.trim.box(steel, x, 14, -120, 5.1, 0.38, 0.29)
      g.lamps.box(0xffcd88, x, 13.62, -120.27, 3.6, 0.13, 0.12)
    }
    g.solid.box(0x26363d, s * 29.5, 14.4, -121, 41, 1.52, 4.2)
    g.solid.box(iron, s * 28, 10.3, -118, 39, 6, 3)
    g.sign(
      'TICKETS',
      [s * 29.5 + 6.7, 15.15, -123.21],
      [s * 29.5 - 6.7, 15.15, -123.21],
      [s * 29.5 - 6.7, 13.69, -123.21],
      [s * 29.5 + 6.7, 13.69, -123.21],
    )
    g.solid.box(steel, s * 48, 22, -110, 12, 14, 3)
    g.glass.box(0x7397b0, s * 48, 22, -111.8, 10, 13, 0.5)
    for (let y = 17; y < 29; y += 3) g.trim.box(iron, s * 48, y, -112.19, 11, 0.35, 0.4)
  }
  for (let i = 0; i <= 10; i++) {
    const z = -173 + i * 4.2
    g.trim.beam(0xa89a89, edge(0.07, z), edge(0.93, z), 0.15, 0.12)
  }
  const x = 18
  g.solid.quad(0xb5ab9d, [-x, 7.2, -137], [x, 7.2, -137], [x, 12.96, -117], [-x, 12.96, -117])
  for (let j = 0; j < 32; j++)
    g.trim.box(0xdcd9cb, 0, 7.2 + 0.18 * j, -136.69 + 0.625 * j, 36, 0.12, 0.56)
  for (let i = -2; i <= 2; i++) {
    const x = i * 8.8
    g.trim.beam(steel, [x, 8.21, -137], [x, 14, -117], 0.1)
    for (let j = 0; j <= 4; j++)
      g.trim.box(steel, x, 7.6 + j * 1.45, -137 + j * 5, 0.11, 1.22, 0.11)
  }
  g.solid.box(steel, 0, 14.8, -117, 21, 2.15, 3.9)
  g.sign(
    'NORTH GATE',
    [9.5, 15.86, -119.1],
    [-9.5, 15.86, -119.1],
    [-9.5, 13.78, -119.1],
    [9.5, 13.78, -119.1],
  )
  // The lettering follows the two chamfered street facades.
  for (const s of [-1, 1]) {
    const a: Plan = [s * 75, -111],
      b: Plan = [s * 100, -87]
    const left = s > 0 ? b : a,
      right = s > 0 ? a : b
    g.solid.beam(0x683f37, up(a, 28), up(b, 28), 1.6, 5)
    const point = (p: Plan, y: number): XYZ => [p[0] + s * 0.65, y, p[1] - 0.8]
    g.sign(
      'LUMEN FIELD',
      point(left, 29.79),
      point(right, 29.79),
      point(right, 26.23),
      point(left, 26.23),
    )
  }
}

export function football(root: T.Group) {
  const g = new Venue()
  g.solid.box(0x8d8b83, 0, 4.15, 0, 159, 3.02, 196)
  turf(g)
  for (const s of [-1, 1]) {
    canopy(g, s)
    sidelines(g, s)
  }
  tower(g)
  events(g)
  northPlaza(g)
  g.finish(root, drawField)
}
