import * as T from 'three'

type Kind = 'open' | 'tied' | 'parcel'
type Point = T.Vector3
type Grid = Point[][]
type Surface = (u: number, v: number) => Point
const p = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const kraft = 0xbe8854,
  liner = 0xc59562,
  cut = 0x87552d,
  ink = 0x26302c
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const grid = (nx: number, ny: number, at: Surface) =>
  Array.from({ length: ny + 1 }, (_, j) =>
    Array.from({ length: nx + 1 }, (_, i) => at(i / nx, j / ny)),
  )

// Each panel gets its own vertices along a fold. The slightly different
// fibre colour, wet lower margins and shadows are baked once, in linear RGB.
class Stock {
  xyz: number[] = []
  colors: number[] = []
  uv: number[] = []
  faces: number[] = []
  color = new T.Color()

  patch(rows: Grid, rgb: number, rough = 0.89, light = (u: number, v: number) => 1, slot = 0) {
    const width = rows[0].length
    for (const [j, row] of rows.entries())
      for (const [i, v] of row.entries()) {
        const k = this.xyz.length / 3
        this.xyz.push(v.x, v.y, v.z)
        const grain = 0.976 + 0.024 * Math.sin(v.x * 81 + v.y * 133 - v.z * 56)
        this.color
          .setHex(rgb)
          .multiplyScalar(grain * light(i / (width - 1), j / (rows.length - 1)))
          .toArray(this.colors, this.colors.length)
        this.uv.push(rough, 0)
        if (i && j && !(j === slot && (i === 4 || i === 5)))
          this.faces.push(k - width - 1, k - width, k - 1, k - 1, k - width, k)
      }
  }

  // Two paper skins and the exposed cut ends of a corrugated core. On
  // selected edges alternate the dark openings and pale flutes every 6 mm.
  board(
    rows: Grid,
    depth: Point,
    rgb: number,
    flute = -1,
    back = liner,
    shade = (u: number, v: number) => 1,
    handhold = false,
  ) {
    const inner = rows.map((row) => row.map((q) => q.clone().add(depth)))
    this.patch(rows, rgb, 0.89, shade, handhold ? 3 : 0)
    this.patch(inner.reverse(), back, 0.94, (_u, v) => 0.91 - 0.27 * v, handhold ? 2 : 0)
    if (handhold) {
      // The handhold goes through both skins, with cut edges inside.
      const rim = [
        rows[2][3],
        rows[3][3],
        rows[3][4],
        rows[3][5],
        rows[2][5],
        rows[2][4],
        rows[2][3],
      ]
      this.patch([rim.map((q) => q.clone().add(depth)), rim], cut)
    }
    const edges = [
      rows[0],
      rows.map((r) => r.at(-1)!),
      rows.at(-1)!.slice().reverse(),
      rows.map((r) => r[0]).reverse(),
    ]
    edges.forEach((edge, side) => {
      const points: Point[] = [edge[0]]
      for (let i = 1; i < edge.length; i++) {
        const a = edge[i - 1],
          b = edge[i]
        const n = side === flute ? Math.max(1, Math.round(a.distanceTo(b) / 0.006)) : 1
        for (let k = 1; k <= n; k++) points.push(a.clone().lerp(b, k / n))
      }
      this.patch([points.map((q) => q.clone().add(depth)), points], cut, 0.96, (u, v) => {
        const channel = side === flute ? Math.round(u * (points.length - 1)) % 2 : 0.45
        return 0.39 + 1.25 * channel + 0.34 * v
      })
    })
  }

  finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.faces)
    g.computeVertexNormals()
    g.computeBoundingBox()
    const bounds = g.boundingBox!
    const center = bounds.getCenter(new T.Vector3())
    g.translate(-center.x, -bounds.min.y, -center.z)
    g.computeBoundingSphere()
    return g
  }
}

// Interpolate the actual triangles so tape and ink follow a bowed panel.
function surface(rows: Grid, offset: Point): Surface {
  return (u, v) => {
    const x = u * (rows[0].length - 1),
      y = v * (rows.length - 1)
    const i = Math.min(Math.floor(x), rows[0].length - 2),
      j = Math.min(Math.floor(y), rows.length - 2)
    const a = x - i,
      b = y - j,
      second = a + b > 1
    return offset
      .clone()
      .addScaledVector(second ? rows[j + 1][i + 1] : rows[j][i], Math.abs(1 - a - b))
      .addScaledVector(rows[j][i + 1], second ? 1 - b : a)
      .addScaledVector(rows[j + 1][i], second ? 1 - a : b)
  }
}
function print(
  m: Stock,
  at: Surface,
  x: number,
  y: number,
  w: number,
  h: number,
  color = ink,
  rough = 0.81,
  slices = 1,
) {
  m.patch(
    grid(slices, 1, (u, v) => at(x + u * w, y + v * h)),
    color,
    rough,
  )
}

const wet = (u: number, v: number) =>
  0.97 - 0.51 * Math.exp(-v * 8) * (0.81 + 0.19 * Math.cos(u * 23)) - 0.16 * Math.cos(6.28 * u) ** 8

function openBox(m: Stock) {
  // Start at the left front and walk around the crate. Crush the near
  // right corner inward, with a buckle just below the torn upper edge.
  const base = [
    p(-0.239, 0.005, 0.165),
    p(0.239, 0.005, 0.165),
    p(0.239, 0.005, -0.165),
    p(-0.239, 0.005, -0.165),
  ]
  const high = [
    p(-0.248, 0.227, 0.168),
    p(0.208, 0.134, 0.129),
    p(0.247, 0.234, -0.157),
    p(-0.24, 0.258, -0.17),
  ]
  const normals = [p(0, 0, 1), p(1, 0, 0), p(0, 0, -1), p(-1, 0, 0)]
  m.board(
    [
      [base[0], base[1]],
      [base[3], base[2]],
    ],
    p(0, -0.005, 0),
    0x98643c,
  )
  // Damp inner bottom flaps meet along a narrow seam. One loose corner
  // curls up off the base where the crushed side has buckled inward.
  for (const half of [0, 1]) {
    const flap = grid(5, 2, (u, v) => {
      const rise = half ? 0.004 * v : 0.064 * u ** 4 * v ** 2
      return p(0.449 * (u - 0.5) - 0.005, 0.009 + rise, 0.153 - 0.156 * half - 0.15 * v)
    })
    m.board(
      flap,
      p(0, -0.004, 0),
      0xb88d60,
      -1,
      cut,
      (u, v) => 0.82 - 0.3 * Math.abs(2 * u - 1) - 0.13 * Math.cos(v * 4),
    )
  }
  for (let side = 0; side < 4; side++) {
    const n = normals[side],
      next = (side + 1) % 4
    const wall = grid(8, 4, (u, v) => {
      const q = base[side].clone().lerp(base[next], u)
      const top = high[side].clone().lerp(high[next], u)
      const arch = Math.sin(u * Math.PI)
      q.lerp(top, v)
      q.y += arch * v * (side === 0 ? 0.026 : -0.019)
      if (side === 0 && u > 0.6)
        q.y -=
          0.026 * v ** 4 * Math.sin(u * Math.PI * 4) ** 2 +
          0.02 * v ** 3 * Math.max(0, 1 - 8 * Math.abs(u - 0.75))
      if (side % 2 === 1 && (u === 0.375 || u === 0.625) && (v === 0.5 || v === 0.75))
        q.y += v === 0.5 ? 0.008 : -0.008
      const dent = side === 0 ? 0.022 * Math.exp(-((u - 0.78) ** 2) * 29) : 0.009
      return q.addScaledVector(n, arch * (0.006 * v - dent * Math.sin(v * Math.PI)))
    })
    m.board(
      wall,
      n.clone().multiplyScalar(-0.005),
      kraft,
      side === 0 ? 2 : -1,
      0xb3804f,
      wet,
      side % 2 === 1,
    )
    const at = surface(wall, n.clone().multiplyScalar(0.0011))
    // Produce case print, stacked border lines and an original leaf stamp.
    const green = 0x2e563c
    print(m, at, 0.025, 0.155, 0.95, 0.095, green, 0.83, 8)
    print(m, at, 0.025, 0.28, 0.95, 0.024, green, 0.83, 8)
    if (side % 2 === 0) {
      for (const s of [-1, 1]) {
        m.patch(
          grid(2, 5, (u, v) => {
            const spread = 0.004 + 0.06 * Math.sin(v * Math.PI)
            return at(
              0.216 + s * (0.01 + v * 0.124) + (u - 0.5) * spread,
              0.39 + v * (s > 0 ? 0.4 : 0.32),
            )
          }),
          green,
          0.84,
          (u, v) => 0.74 + 0.36 * u,
        )
      }
      print(m, at, 0.209, 0.357, 0.013, 0.117, green)
      for (const u of [0.42, 0.55]) {
        print(m, at, u, 0.4, 0.035, 0.23, green)
        m.patch(
          [
            [at(u - 0.035, 0.62), at(u + 0.07, 0.62)],
            [at(u + 0.012, 0.74), at(u + 0.023, 0.74)],
          ],
          green,
        )
      }
    }
    if (side === 0) continue
    const lip = wall.at(-1)!
    const flap = grid(8, 3, (u, v) => {
      const q = lip[Math.round(u * 8)].clone()
      const twist = (u - 0.5) * 0.034
      if (side === 1) {
        q.x -= 0.126 * v
        q.y += v * (0.017 + twist + 0.03 * u) - 0.024 * v * v
      } else if (side === 2) {
        q.z -= v * (0.064 + 0.049 * v + twist)
        q.y += v * (0.101 - 0.029 * v + twist) + 0.011 * Math.sin(4 * u) * v
      } else {
        q.x -= v * (0.061 + 0.049 * v)
        q.y += v * (0.112 - 0.071 * v + twist)
      }
      return q
    })
    const normal = flap[0][1]
      .clone()
      .sub(flap[0][0])
      .cross(flap[1][0].clone().sub(flap[0][0]))
      .normalize()
    m.board(
      flap,
      normal.multiplyScalar(-0.005),
      side === 1 ? liner : kraft,
      2,
      0xc79766,
      (u, v) => 0.64 + 0.35 * v + 0.075 * Math.sin(u * 21),
    )
  }
}

// Follow a cord around the compressible edges of the stack, carrying the
// same cross-section through the turns. Alternating fibres catch the sun.
function twine(m: Stock, path: Point[], across: Point, r = 0.0038) {
  const rows = path.map((q, i) => {
    const tangent = path[Math.min(path.length - 1, i + 1)]
      .clone()
      .sub(path[Math.max(0, i - 1)])
      .normalize()
    const normal = tangent.cross(across).normalize()
    return Array.from({ length: 7 }, (_, j) => {
      const a = (j * Math.PI) / 3 + i * 0.19
      return q
        .clone()
        .addScaledVector(across, r * Math.cos(a))
        .addScaledVector(normal, r * Math.sin(a))
    })
  })
  m.patch(rows, 0xf0d6a0, 0.85, (u, v) => 0.8 + 0.18 * Math.cos(u * 6 * Math.PI + v * 23))
}

function tied(m: Stock) {
  // Thin sheets are flattened in pairs. Warp them together so that the
  // free edges flare but the bundle is compressed directly under the ties.
  const tones = [
    0x96633b, 0xb08660, 0xd1a570, 0xae6e3e, 0x94603d, 0xc38c50, 0xd1ab79, 0x965831, 0xc58e57,
  ]
  let upper: Grid = []
  for (const [i, c] of tones.entries()) {
    const half = 0.292 + 0.014 * Math.sin(i * 5.1)
    const depth = 0.181 + 0.012 * Math.cos(i * 3.2)
    const angle = 0.045 * Math.sin(i * 7.58)
    const row = grid(8, 3, (u, v) => {
      const x = half * (2 * u - 1),
        z = depth * (1 - 2 * v)
      const press = 0.008 * Math.cos(4 * Math.PI * u)
      const rise = i / 8
      const bend =
        rise *
        (press + 0.026 * (2 * u - 1) ** 6 * (1 - v) + 0.014 * v ** 3 + 0.004 * Math.sin(v * 5 + i))
      return p(x + angle * z + 0.011 * Math.sin(i * 2), 0.009 + 0.01 * i + bend, z - angle * x)
    })
    m.board(
      row,
      p(0, -0.009, 0),
      c,
      i === 1 || i === 7 ? 0 : -1,
      cut,
      (u, v) => 0.92 + 0.06 * Math.sin(u * 48 + i) - 0.13 * Math.cos(v * 7),
    )
    upper = row
  }
  const over = surface(upper, p(0, 0.0015, 0))
  print(m, over, 0.08, 0.105, 0.84, 0.088, 0x863d29, 0.85, 8)
  print(m, over, 0.083, 0.208, 0.834, 0.017, 0x863d29, 0.85, 8)
  for (const u of [0.38, 0.62]) print(m, over, u, 0, 0.007, 1, cut, 0.85, 1)
  // A torn remnant of masking tape and two cuts in the flattened flaps.
  m.patch(
    grid(4, 3, (u, v) =>
      over(0.375 + 0.125 * u, 0.43 + 0.29 * v + 0.048 * Math.sin(u * 18) * (v === 0 ? 1 : 0.2)),
    ),
    0xe1c59a,
    0.51,
  )
  for (const side of [-1, 1]) {
    const x = side * 0.148
    const y = over(side < 0 ? 0.25 : 0.75, 0.4).y + 0.004
    twine(
      m,
      [
        p(x, 0.004, -0.184),
        p(x, 0.004, 0.184),
        p(x, 0.012, 0.202),
        p(x, y - 0.012, 0.202),
        p(x, y + 0.003, 0.182),
        p(x, y, 0.05),
        p(x, y + 0.006, -0.065),
        p(x, y + 0.017, -0.183),
        p(x, y + 0.003, -0.202),
        p(x, 0.012, -0.202),
        p(x, 0.004, -0.184),
      ],
      p(1, 0, 0),
    )
  }
  const z = 0.04
  const cord = [p(-0.296, 0.004, z), p(0.296, 0.004, z), p(0.315, 0.016, z), p(0.315, 0.095, z)]
  for (let i = 8; i >= 0; i--) cord.push(over(i / 8, 0.39).add(p(0, 0.003, 0)))
  cord.push(p(-0.319, 0.09, z), p(-0.318, 0.014, z), p(-0.296, 0.004, z))
  twine(m, cord, p(0, 0, 1))
  for (const s of [-1, 1]) {
    const q = over(0.25, 0.39)
    twine(
      m,
      [
        [0, 0],
        [0.012, 0.014],
        [0.035, 0.025],
        [0.05, 0.019],
        [0.032, 0.01],
        [0.001, 0.011],
        [-0.014, 0.017],
        [-0.048, 0.013],
      ].map(([x, y], i) => q.clone().add(p(s * x, y + 0.004, s * (i - 2) * 0.005))),
      p(0, 0, 1),
      0.003,
    )
  }
}

// A monochrome shipping slip. The marks suggest routing blocks and a
// barcode without using addresses, a trademark or any external texture.
function waybill(m: Stock, wall: Grid, n: Point, x: number, y: number, w: number, h: number) {
  const label = surface(wall, n.clone().multiplyScalar(0.0016))
  const slip = grid(4, 5, (u, v) => label(x + u * w, y + v * h))
  m.patch(slip, 0xf3ecd9, 0.74)
  const at = surface(slip, n.clone().multiplyScalar(0.00065))
  function bar(u: number, v: number, width: number, height: number) {
    print(m, at, u, v, width, height, ink, 0.81, width > 0.3 ? 4 : 1)
  }
  bar(0.06, 0.89, 0.87, 0.042)
  bar(0.06, 0.44, 0.87, 0.016)
  bar(0.06, 0.73, 0.38, 0.083)
  bar(0.06, 0.63, 0.5, 0.028)
  bar(0.06, 0.54, 0.33, 0.029)
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++)
      if ((i + j * 3) % 5 !== 1) bar(0.69 + i * 0.061, 0.525 + j * 0.073, 0.052, 0.067)
  for (let i = 0; i < 25; i++) {
    const width = [0.011, 0.022, 0.009, 0.026, 0.016, 0.011, 0.025][i % 7]
    bar(0.071 + i * 0.034, 0.095, width, i % 4 === 0 ? 0.28 : 0.251)
  }
}

function parcel(m: Stock) {
  const w = 0.235,
    d = 0.161
  const top = grid(8, 6, (u, v) => {
    const crush = Math.max(0, (u - 0.55) / 0.45) ** 2 * (1 - v) ** 3
    const bend =
      -0.012 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI) + 0.003 * Math.sin(4 * u + v)
    return p(
      (2 * u - 1) * w - 0.027 * crush,
      0.251 + bend - 0.074 * crush,
      (1 - 2 * v) * d - 0.027 * crush,
    )
  })
  m.board(top, p(0, -0.005, 0), 0xc79763, 0)
  const floor = grid(1, 1, (u, v) => p((2 * u - 1) * w, 0.005, (1 - 2 * v) * d))
  m.board(floor, p(0, -0.005, 0), cut)
  const edges = [
    top[0],
    top.map((row) => row.at(-1)!),
    top.at(-1)!.slice().reverse(),
    top.map((row) => row[0]).reverse(),
  ]
  const normals = [p(0, 0, 1), p(1, 0, 0), p(0, 0, -1), p(-1, 0, 0)]
  function tape(rows: Grid, n: Point, y: number, end: number) {
    const skin = surface(rows, n.clone().multiplyScalar(0.001))
    const score = surface(rows, n.clone().multiplyScalar(0.00145))
    const lines = [0.432, 0.44, 0.464, 0.495, 0.501, 0.523, 0.55, 0.563]
    const patch = grid(7, rows.length - 1, (u, v) =>
      skin(lines[Math.round(u * 7)], lerp(y, end, v)),
    )
    m.patch(patch, 0xd4a76e, 0.37, (u, v) => 0.88 + 0.1 * Math.sin(u * 29 + v * 8))
    m.patch(
      grid(1, rows.length - 1, (u, v) => score(0.496 + u * 0.006, lerp(y, end, v))),
      0x765127,
      0.44,
    )
  }
  tape(top, p(0, 1, 0), 0, 1)
  waybill(m, top, p(0, 1, 0), 0.065, 0.26, 0.313, 0.565)
  for (const [side, edge] of edges.entries()) {
    const n = normals[side]
    const rows = grid(edge.length - 1, 5, (u, v) => {
      const q = edge[Math.round(u * (edge.length - 1))].clone().add(p(0, -0.005, 0))
      const a = side % 2 === 0 ? p((u * 2 - 1) * w, 0.005, d) : p(w, 0.005, (1 - u * 2) * d)
      if (side > 1) {
        a.x = -a.x
        a.z = -a.z
      }
      const buckle = 0.015 * Math.sin(v * 8) * Math.max(0, (side === 0 ? u : 1 - u) - 0.55)
      return a
        .lerp(q, v)
        .addScaledVector(n, Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * (0.002 + buckle))
    })
    m.board(rows, n.clone().multiplyScalar(-0.005), kraft, -1, cut, wet)
    if (side % 2 === 0) tape(rows, n, side === 0 ? 0.54 : 0.66, 1)
    if (side === 0) waybill(m, rows, n, 0.081, 0.29, 0.263, 0.41)
    if (side < 2) {
      const crease = surface(rows, n.clone().multiplyScalar(0.0016))
      for (const [width, c] of [
        [0.008, 0x865730],
        [0.014, 0xe3b175],
      ]) {
        m.patch(
          grid(12, 1, (u, v) => {
            const d = side === 0 ? 0.61 + 0.39 * u : 0.35 * (1 - u)
            return crease(d, 0.975 - u * 0.34 - width - v * 0.006)
          }),
          c,
        )
      }
    }
    if (side < 2) {
      const stamp = surface(rows, n.clone().multiplyScalar(0.0015))
      for (const x of [0.678, 0.78]) {
        print(m, stamp, x, 0.233, 0.021, 0.19, 0x553423)
        m.patch(
          [
            [stamp(x - 0.034, 0.42), stamp(x + 0.055, 0.42)],
            [stamp(x + 0.009, 0.525), stamp(x + 0.012, 0.525)],
          ],
          0x553423,
        )
      }
      print(m, stamp, 0.646, 0.193, 0.186, 0.023, 0x553423)
    }
  }
}

export function cardboardGeometry(kind: Kind): T.BufferGeometry {
  const m = new Stock()
  if (kind === 'open') openBox(m)
  else if (kind === 'tied') tied(m)
  else parcel(m)
  return m.finish()
}
