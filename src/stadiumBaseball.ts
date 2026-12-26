import type * as T from 'three'
import {
  Venue,
  turfGrain,
  type Plan,
  type XYZ,
  up,
  stone,
  steel,
  iron,
  brick,
  white,
  mix,
} from './stadiumKit.ts'

const green = 0x21655f,
  shade = 0x1e3f43,
  girder = 0x37605a,
  silver = 0xb8c3c6
const pitch = 5.97,
  ft = 0.3048,
  home: Plan = [-34.3, 31.5],
  angle = 0.074
// Azimuth is measured from the first-base line towards left field.
function baseline(degrees: number, feet: number): Plan {
  const a = angle - (degrees * Math.PI) / 180
  return [home[0] + feet * ft * Math.cos(a), home[1] + feet * ft * Math.sin(a)]
}
const fence = [
  baseline(90, 331),
  baseline(76, 349),
  baseline(62, 378),
  baseline(45, 401),
  baseline(27, 381),
  baseline(14, 355),
  baseline(0, 326),
]

function drawField(c: CanvasRenderingContext2D) {
  c.scale(1024 / 132, 1024 / 132)
  c.translate(55, 75)
  c.fillStyle = '#394241'
  c.fillRect(-55, -75, 132, 132)
  const outline = new Path2D()
  outline.moveTo(...fence[0])
  for (const p of fence.slice(1)) outline.lineTo(...p)
  outline.lineTo(42, 40)
  outline.lineTo(12, 48)
  outline.lineTo(-31, 48)
  outline.arc(-32, 31, 17, Math.PI / 2, Math.PI)
  outline.lineTo(-43, -13)
  outline.lineTo(-31, -43)
  outline.closePath()
  c.clip(outline)
  c.lineWidth = 10
  c.strokeStyle = '#925739'
  c.save()
  for (let i = -20; i <= 20; i++) {
    c.fillStyle = i % 2 ? '#518834' : '#3d762d'
    c.beginPath()
    c.moveTo(-64, i * 5)
    c.lineTo(-64, i * 5 + 5.1)
    c.lineTo(10, i * 5 + 5.1)
    c.lineTo(91, i * 5 - 76)
    c.lineTo(91, i * 5 - 81.1)
    c.lineTo(10, i * 5)
    c.closePath()
    c.fill()
  }
  c.restore()
  c.stroke(outline)
  c.translate(...home)
  c.rotate(angle)
  const r = (60.5 * ft) / Math.sqrt(2)
  c.fillStyle = '#bf8456'
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(0, -37)
  c.arc(r, -r, 28.96, -Math.PI * 0.65, 0.15 * Math.PI)
  c.lineTo(37, 0)
  c.closePath()
  c.fill()
  c.fillStyle = '#386e30'
  const side = 90 * ft
  c.fillRect(1, -side + 2, side - 3, side - 3)
  const circle = (x: number, z: number, radius: number) => {
    c.beginPath()
    c.arc(x, z, radius, 0, Math.PI * 2)
    c.fill()
  }
  c.fillStyle = '#be895d'
  circle(0, 0, 5.4)
  circle(r, -r, 2.75)
  c.fillStyle = '#fffbed'
  c.fillRect(-0.13, -102, 0.26, 102)
  c.fillRect(0, -0.13, 102, 0.26)
  c.fillRect(r - 0.47, -r - 0.13, 0.94, 0.26)
  for (const x of [0, side]) for (const z of [0, -side]) c.fillRect(x - 0.38, z - 0.38, 0.76, 0.76)
  c.lineWidth = 0.12
  c.strokeStyle = '#fffbed'
  for (const side of [-1, 1]) c.strokeRect(0.55 * side, -1.25, 1.2 * side, 2.5)
  turfGrain(c)
}

// Corresponding edges of the raked banks in plan. The two long sides run
// around the home plate corner, ending just before the right-field suites.
const inner: Plan[] = [
  [-28, -61],
  [-31, -44],
  [-38, -29],
  [-44, -14],
  [-50, 12],
  [-53, 26],
  [-49, 36],
  [-43, 44],
  [-34, 51],
  [-14, 51],
  [10, 50],
  [41, 42],
  [55, 44],
  [65, 45],
]
const lower: Plan[] = [
  [-52, -74],
  [-61, -62],
  [-68, -46],
  [-76, -25],
  [-83, 1],
  [-86, 24],
  [-85, 45],
  [-75, 64],
  [-62, 77],
  [-34, 86],
  [15, 84],
  [40, 78],
  [58, 73],
  [66, 65],
]
const rim: Plan[] = [
  [-60, -82],
  [-76, -77],
  [-87, -51],
  [-94, -33],
  [-101, -4],
  [-103.5, 28],
  [-101, 51],
  [-91, 71],
  [-71, 88],
  [-36, 100],
  [16, 100],
  [45, 92],
  [60, 87],
  [73, 83],
]
function stands(g: Venue) {
  for (let i = 0; i < inner.length - 1; i++) {
    const a = inner[i],
      b = inner[i + 1],
      c = lower[i],
      d = lower[i + 1],
      e = rim[i],
      f = rim[i + 1]
    const l = mix(a, c, 0.7),
      r = mix(b, d, 0.7)
    g.bank(green, a, b, c, d, 7.9, 17)
    g.bank(0x28635b, l, r, c, d, 19.3, 23.4)
    g.glass.wall(0x547b84, c, d, 15, 27.2)
    g.paint.beam(iron, up(c, 24.4), up(d, 24.4), 0.68)
    g.lamps.beam(0xd1aa7e, up(c, 25.36), up(d, 25.36), 0.23)
    g.bank(0x316359, mix(c, a, 0.13), mix(d, b, 0.13), e, f, 27.5, 40.6)
    g.solid.wall(girder, e, f, 3, 39.7)
    g.solid.quad(stone, up(c, 17), up(d, 17), up(f, 17), up(e, 17))
    for (const y of [18, 26, 34]) g.trim.beam(steel, up(e, y), up(f, y), 0.67)
    const u = mix(c, a, 0.15),
      v = mix(d, b, 0.15)
    g.solid.quad(0xcbccc8, up(u, 44.7), up(v, 44.7), up(f, 42.9), up(e, 42.9))
    g.solid.beam(shade, up(u, 44.3), up(v, 44.3), 0.62, 0.8)
    g.trim.beam(white, up(e, 43.1), up(u, 44.92), 0.29)
    for (let j = 0; j < 4; j++) {
      const k = mix(e, f, j / 4),
        m = mix(e, f, (j + 1) / 4)
      const top = mix(u, v, j / 4)
      g.trim.beam(girder, up(k, 18), up(k, 42.75), 0.57)
      g.trim.beam(girder, up(k, 34), up(top, 44.2), 0.41)
      g.trim.beam(girder, up(k, 40.25), up(m, 42.83), 0.33)
      g.trim.beam(girder, up(k, 42.83), up(m, 40.25), 0.33)
      g.lamps.beam(
        0xfff2d1,
        up(mix(u, v, j / 4 + 0.02), 43.72),
        up(mix(u, v, j / 4 + 0.19), 43.72),
        0.54,
        0.36,
      )
    }
  }
  // Dugouts set back from the two foul lines.
  g.glass.box(0x10191b, -12, 7.95, 50.38, 27, 3, 1.5)
  g.solid.box(shade, -12, 9.56, 50.38, 27.4, 0.31, 2.1)
  g.solid.beam(shade, [-51.2, 9.6, 16], [-44.8, 9.6, -15], 2.1, 0.42)
  g.glass.beam(iron, [-51.2, 7.95, 16], [-44.8, 7.95, -15], 1.5, 2.73)
}

function exterior(g: Venue) {
  // First Avenue brick-and-glass wall and rounded home plate entrance.
  const arc = (a: number): Plan => [-94 + 12.3 * Math.cos(a), 86 + 12.3 * Math.sin(a)]
  for (let i = 0; i < 16; i++) {
    const a = arc((i * Math.PI) / 8),
      b = arc(((i + 1) * Math.PI) / 8)
    g.solid.wall(0x375051, a, b, 3, 27.73)
    g.trim.beam(0xb3735d, up(a, 5), up(a, 27.6), 1.1)
    g.trim.beam(stone, up(a, 27.4), up(b, 27.4), 0.88)
    g.solid.quad(
      0xc1b9a7,
      up(a, 27.8),
      up(b, 27.8),
      up(mix(b, [-94, 86], 0.999), 27.8),
      up(mix(a, [-94, 86], 0.999), 27.8),
    )
    for (const y of [11, 17, 23]) g.trim.beam(iron, up(a, y), up(b, y), 0.56)
  }
  const front = (s: number, t: number, z: number, x: number, west: boolean) => {
    const edge = (q: number, r: number): Plan => (west ? [x - r, q] : [q, z + r])
    const a = edge(s, 0),
      b = edge(t, 0)
    g.solid.wall(brick, a, b, 3, 27.55)
    g.solid.quad(
      0x929597,
      up(a, 27.55),
      up(b, 27.55),
      up(edge(t, -15), 27.55),
      up(edge(s, -15), 27.55),
    )
    const n = Math.round((t - s) / 8)
    for (let i = 0; i < n; i++) {
      const p = s + (i * (t - s)) / n,
        r = p + (t - s) / n
      g.trim.beam(0xc18367, up(edge(p, 0.37), 5), up(edge(p, 0.37), 27.2), 0.87)
      g.glass.wall(0x3c5c6b, edge(p + 0.76, 0.1), edge(r - 0.76, 0.1), 6, 25.9)
      g.trim.beam(girder, up(edge((p + r) / 2, 0.23), 6), up(edge((p + r) / 2, 0.23), 25.9), 0.25)
      for (let j = 0; j < 4; j++) {
        const y = 10 + j * 4.2
        g.trim.beam(iron, up(edge(p + 0.71, 0.21), y), up(edge(r - 0.71, 0.21), y), 0.36, 0.54)
        if ((i + 2 * j) % 4 === 0)
          g.lamps.wall(0xfac17a, edge(p + 1.24, 0.26), edge(r - 1.24, 0.26), y + 0.42, y + 0.59)
      }
      g.trim.beam(stone, up(edge(p, 0.46), 27), up(edge(r, 0.46), 27), 0.37, 1.06)
    }
  }
  front(-75, 81, 0, -106, true)
  front(-90, 62, 103, 0, false)
  g.solid.box(steel, -98, 16, -73, 16, 22, 9)
  g.solid.box(iron, -88, 15.7, 98, 22, 18, 9)
  for (let i = 0; i < 3; i++) {
    const z = [-66, 8, 67][i],
      label = (['LEFT FIELD GATE', 'TICKETS', 'HOME PLATE GATE'] as const)[i]
    g.solid.box(shade, -108.9, 10.82, z, 6, 1.21, 19)
    g.glass.box(0x5d8191, -106.74, 8.05, z, 1.1, 4.4, 18)
    for (let k = -8; k <= 8; k += 2) {
      g.trim.box(iron, -107.46, 8.03, z + k, 0.26, 4.25, 0.14)
      g.lamps.box(0xffd682, -111, 10.12, z + k, 0.58, 0.15, 0.28)
    }
    g.lamps.box(0xc53969, -111.99, 11.38, z, 0.14, 0.19, 19)
    g.sign(
      label,
      [-112.07, 11.26, z - 7.5],
      [-112.07, 11.26, z + 7.5],
      [-112.07, 10.25, z + 7.5],
      [-112.07, 10.25, z - 7.5],
    )
  }
  g.solid.box(0x9e9e91, -112.2, 5.43, 6, 12, 0.72, 186)
  for (let z = -83; z <= 91; z += 8) {
    g.trim.box(stone, -116, 6.2, z, 0.51, 1.12, 0.51)
    g.lamps.box(0xffdf9e, -116, 6.81, z, 0.53, 0.12, 0.53)
  }
  g.solid.box(iron, -109, 14.6, -66, 1, 4.5, 30)
  g.sign(
    'T-MOBILE PARK',
    [-109.68, 16.69, -80.8],
    [-109.68, 16.69, -51.2],
    [-109.68, 12.56, -51.2],
    [-109.68, 12.56, -80.8],
  )
  g.sign('MARINERS', [-76, 23, 103.4], [-38, 23, 103.4], [-38, 18, 103.4], [-76, 18, 103.4])
  g.solid.box(shade, -95, 16, 72, 20, 22, 23)
  g.solid.box(iron, -106.9, 29, 25, 1.1, 5.4, 56)
  g.sign(
    'T-MOBILE PARK',
    [-107.6, 31.6, -1],
    [-107.6, 31.6, 51],
    [-107.6, 26.7, 51],
    [-107.6, 26.7, -1],
  )
  g.solid.box(iron, -93, 30, 96, 36, 5.1, 1.05)
  g.sign(
    'T-MOBILE PARK',
    [-110, 32.4, 96.6],
    [-76, 32.4, 96.6],
    [-76, 27.6, 96.6],
    [-110, 27.6, 96.6],
  )
}

function outfield(g: Venue) {
  for (let i = 0; i < fence.length - 1; i++) {
    const a = fence[i],
      b = fence[i + 1]
    g.solid.wall(i === 2 ? 0x173930 : 0x175148, a, b, pitch, 8.6)
    g.trim.beam(0xfcd336, up(a, 8.62), up(b, 8.62), 0.21)
  }
  for (const p of [fence[0], fence.at(-1)!]) g.solid.beam(0xffcc28, up(p, 8.62), up(p, 31.4), 0.41)
  g.bank(green, [-31, -73], [33, -72], [-37, -98], [42, -98], 10, 23.4)
  g.bank(shade, [-28, -65], [-30, -44], [-55, -80], [-61, -62], 8.9, 19.1)
  g.solid.box(shade, 5, 13, -94, 89, 20, 12)
  g.solid.box(0x18323b, -4, 22.55, -94, 47, 3.65, 1.2)
  g.sign(
    'MARINERS',
    [-22, 24.28, -93.28],
    [14, 24.28, -93.28],
    [14, 21.05, -93.28],
    [-22, 21.05, -93.28],
  )
  g.solid.box(iron, 1, 10.4, -73.45, 31, 4, 0.9)
  g.sign('THE PEN', [-11, 12, -72.85], [13, 12, -72.85], [13, 9, -72.85], [-11, 9, -72.85])
  for (let i = 0; i < 6; i++) {
    const x = i * 11 - 32
    g.solid.box(steel, x, 33, -88, 0.7, 24, 0.8)
    g.trim.beam(steel, [x, 23, -88], [x + 11, 43, -88], 0.39)
    g.trim.beam(steel, [x + 11, 23, -88], [x, 43, -88], 0.39)
    for (let k = 0; k < 7; k++) g.lamps.box(0xffefcf, x + k * 1.5, 44.5, -87.3, 1.18, 1.12, 0.56)
  }
  g.solid.box(steel, 0, 43.6, -88, 66, 0.89, 1.3)
  g.solid.box(steel, 0, 45.3, -88, 66, 0.54, 1.3)
  g.bank(0x225a51, [71, -16], [65, 46], [90, -17], [78, 55], 9.7, 23)
  g.solid.wall(shade, [90, -17], [78, 55], 4, 23)
  g.bank(green, [33, -70], [71, -16], [50, -88], [92, -18], 10.1, 24)
  g.solid.box(steel, 34, 33, -88, 0.7, 24, 0.8)
  // The video board spans 209 feet across the center field seating bank.
  const a: Plan = [37, -81],
    b: Plan = [87, -41.4]
  g.solid.beam(iron, up(a, 34.45), up(b, 34.45), 1.6, 17.8)
  for (let j = 0; j <= 4; j++) {
    const p = mix(a, b, j / 4)
    g.solid.beam(iron, up(p, 6), up(p, 43), 1)
    if (j === 4) break
    const q = mix(a, b, (j + 1) / 4)
    g.trim.beam(steel, up(p, 23), up(q, 42), 0.62)
    g.trim.beam(steel, up(p, 42), up(q, 23), 0.62)
  }
  const panel = (t: number, y: number, depth = 0.15): XYZ => [
    36.32 + 50 * t - depth,
    y,
    -80.09 + 39.6 * t + depth,
  ]
  g.lamps.quad(0x124f63, panel(0, 42.5, 0), panel(1, 42.5, 0), panel(1, 26.5, 0), panel(0, 26.5, 0))
  g.sign(
    'SEATTLE   •   3     1    •    8TH',
    panel(0.04, 40.9),
    panel(0.96, 40.9),
    panel(0.96, 36.1),
    panel(0.04, 36.1),
  )
  g.sign(
    '1   2   3   4   5   6   7   8   9    R H E',
    panel(0.04, 34.6),
    panel(0.96, 34.6),
    panel(0.96, 31.9),
    panel(0.04, 31.9),
  )
  for (let i = 0; i < 10; i++) {
    const x = i * 0.096 + 0.025
    g.lamps.quad(
      i % 2 ? 0x235771 : 0x249889,
      panel(x, 30.6),
      panel(x + 0.088, 30.6),
      panel(x + 0.088, 27.35),
      panel(x, 27.35),
    )
  }
}

function slidingRoof(g: Venue) {
  // Panels 1 and 3 park below the taller middle member. Steel runways pass
  // above the outfield plazas, extending east past the railroad tracks.
  for (const [z, west, east] of [
    [-94, -77, 173],
    [107, -83, 145],
  ]) {
    const a: XYZ = [west, 48, z],
      b: XYZ = [east, 48, z]
    g.solid.beam(steel, a, b, 4.2, 3.8)
    g.paint.beam(0xd3beb0, [west, 50.1, z], [east, 50.1, z], 1.8, 0.6)
    const steps = Math.round((east - west) / 15)
    for (let i = 0; i <= steps; i++) {
      const x = west + ((east - west) * i) / steps
      if (i % 2 === 0 || i === steps) g.solid.box(girder, x, 25, z, 1.55, 44, 2.6)
      if (i === steps) break
      const next = x + (east - west) / steps
      g.trim.beam(girder, [x, 32, z], [next, 46, z], 0.79)
      g.trim.beam(girder, [x, 46, z], [next, 32, z], 0.79)
      g.paint.beam(shade, [x, 32, z], [next, 32, z], 2.4, 1.12)
      g.trim.beam(shade, [x, 43, z], [next, 43, z], 2.3, 1)
    }
    g.solid.box(0x1e3037, -5, 45.5, z, 68, 6.5, 2.95)
    g.sign(
      'T-MOBILE PARK',
      [-36, 48.8, z + 2.27],
      [26, 48.8, z + 2.27],
      [26, 42.5, z + 2.27],
      [-36, 42.5, z + 2.27],
    )
    g.sign(
      'T-MOBILE PARK',
      [26, 48.8, z - 2.27],
      [-36, 48.8, z - 2.27],
      [-36, 42.5, z - 2.27],
      [26, 42.5, z - 2.27],
    )
  }
  const radius = 100.5
  const truss = (t: number, i: number, height = 0): XYZ => [
    86 - 12.2 * t + 82 * i,
    71.1 - 19.1 * t * t + height,
    6.5 + radius * t,
  ]
  const ridge = (t: number, i: number) => truss(t, i, 1 + 9.4 * (1 - t * t))
  for (let j = 0; j < 24; j++) {
    const t = -1 + j / 12,
      d = t + 1 / 12
    g.solid.quad(j % 2 ? 0xadb5b9 : 0xb1b9bd, truss(t, 0), truss(t, 1), truss(d, 1), truss(d, 0))
    for (let i = 0; i <= 4; i++) {
      const k = i / 4
      g.solid.beam(steel, ridge(t, k), ridge(d, k), 0.85)
      g.paint.beam(0x656c74, truss(t, k, 0.17), truss(d, k, 0.17), 0.68)
      g.trim.beam(silver, truss(t, k), ridge(d, k), 0.47)
      g.trim.beam(silver, truss(d, k), ridge(t, k), 0.47)
      if (i === 4) continue
      if (j % 2 === 0) g.trim.beam(steel, ridge(t, k), ridge(t, k + 0.25), 0.36)
      g.trim.beam(0x818c98, ridge(t, k), truss(t, k + 0.15), 0.32)
      g.trim.beam(0x818c98, ridge(t, k + 0.25), truss(t, k + 0.1), 0.32)
    }
    // Lower decks seen under the open end of the main arch.
    for (const s of [-1, 1]) {
      const a = s > 0 ? t : -t,
        b = s > 0 ? d : -d
      if (a < -0.04 || b < -0.04) continue
      const sheet = (u: number, v: number): XYZ => [
        70 + 80 * v,
        51.5 + 9.6 * (1 - u * u),
        6.5 + s * radius * u,
      ]
      g.solid.quad(0x919da4, sheet(a, 0), sheet(a, 1), sheet(b, 1), sheet(b, 0))
      for (let m = 0; m <= 1; m += 0.25) {
        g.paint.beam(iron, sheet(a, m), sheet(b, m), 0.81)
        g.trim.beam(steel, sheet(a, m), truss(s * b, m), 0.51)
      }
    }
    g.trim.beam(0xdde0df, truss(t, 0, 0.14), truss(t, 1, 0.14), 0.25)
  }
}

// BNSF approach and turnout alignments visible between the two road
// bridges. Keep the rails below the open roof and clear of 3rd Avenue.
function railYard(g: Venue) {
  const runs: Plan[][] = [
    [
      [138.5, -97],
      [99, 110],
    ],
    [
      [145, -97],
      [144, -85.5],
      [104, 110],
    ],
    [
      [144, -85.5],
      [140.4, -43.8],
      [127.3, 29.1],
      [110.4, 110],
    ],
    [
      [140.4, -43.8],
      [138.2, -14.4],
      [125.7, 110],
    ],
    [
      [138.2, -14.4],
      [140.8, 25.1],
      [147.3, 69.7],
      [149.2, 110],
    ],
    [
      [154.7, -97],
      [155.3, 110],
    ],
    [
      [160.5, -97],
      [159.6, 110],
    ],
    [
      [165.4, -97],
      [163.9, 110],
    ],
    [
      [165.4, -97],
      [168.9, -56.1],
      [168.1, 110],
    ],
  ]
  const level = (z: number) => 5.86 + 0.37 * Math.exp(-(((z + 75) / 29) ** 2))
  const track = (p: Plan, dx: number, y: number): XYZ => [p[0] + dx, level(p[1]) + y, p[1]]
  for (let i = 0; i < 12; i++) {
    const a = -97 + i * 17.25,
      b = a + 17.25
    const slab = (z: number, l: boolean): XYZ => [l ? 110 - 0.15 * z : 174, level(z) - 0.1, z]
    g.solid.quad(
      i % 2 ? 0x64615e : 0x676562,
      slab(a, true),
      slab(a, false),
      slab(b, false),
      slab(b, true),
    )
  }
  for (const run of runs)
    for (let i = 1; i < run.length; i++) {
      const a = run[i - 1],
        b = run[i]
      const n = Math.ceil((b[1] - a[1]) / 8)
      for (let j = 0; j < n; j++) {
        const u = mix(a, b, j / n),
          v = mix(a, b, (j + 1) / n)
        for (const dx of [-0.72, 0.72])
          g.paint.beam(0xb8aca1, track(u, dx, 0.12), track(v, dx, 0.12), 0.107, 0.16)
        for (let k = 0; k < 8; k++) {
          const l = mix(u, v, k / 8),
            r = mix(u, v, (k + 0.28) / 8)
          g.trim.quad(
            0x4c3c34,
            track(l, -1.29, 0.015),
            track(l, 1.29, 0.015),
            track(r, 1.29, 0.015),
            track(r, -1.29, 0.015),
          )
        }
      }
    }
}

export function baseball(root: T.Group) {
  const g = new Venue()
  g.solid.box(0x475157, 0, 4.58, 0, 190, 2.62, 190)
  g.field.quad(0xffffff, [-55, pitch, -75], [77, pitch, -75], [77, pitch, 57], [-55, pitch, 57])
  stands(g)
  exterior(g)
  outfield(g)
  slidingRoof(g)
  railYard(g)
  g.finish(root, drawField)
}
