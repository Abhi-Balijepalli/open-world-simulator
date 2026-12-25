import * as T from 'three'

export type LitterKind = 'bag' | 'cup' | 'can' | 'carton'
type Point = [number, number, number]
type Band = [height: number, radius: number, color: number]
const tau = Math.PI * 2

// Coordinates in metres. Each part can share smooth normals along its own
// folds without smoothing away a pressed edge on the next part.
class Prop {
  private xyz: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private tint = new T.Color()

  vertex([x, y, z]: Point, rgb: number, gain = 1) {
    this.xyz.push(x, y, z)
    this.tint.setHex(rgb).multiplyScalar(gain).toArray(this.colors, this.colors.length)
    return this.xyz.length / 3 - 1
  }
  strip(a: number[], b: number[], closed = true) {
    for (let i = 0; i < a.length - (closed ? 0 : 1); i++) {
      const j = (i + 1) % a.length
      this.indices.push(a[i], a[j], b[i], b[i], a[j], b[j])
    }
  }
  fill(ring: number[], center: number, reverse = false) {
    for (let i = 0; i < ring.length; i++) {
      const next = ring[(i + 1) % ring.length]
      if (reverse) this.indices.push(center, next, ring[i])
      else this.indices.push(center, ring[i], next)
    }
  }
  // Positive winding faces up. Tilt the finished drinks after assembly.
  ring(n: number, at: (angle: number) => number) {
    return Array.from({ length: n }, (_, i) => at((tau * i) / n))
  }
  turn(bands: Band[], n = 24, shape?: (a: number, y: number, r: number, c: number) => number) {
    let last: number[] | undefined
    for (const [y, r, color] of bands) {
      const row = this.ring(n, (a) =>
        shape ? shape(a, y, r, color) : this.vertex([Math.cos(a) * r, y, -Math.sin(a) * r], color),
      )
      if (last) this.strip(last, row)
      last = row
    }
  }
  oval(
    x: number,
    y: number,
    z: number,
    rx: number,
    rz: number,
    color: number,
    down = false,
    n = 16,
  ) {
    const row = this.ring(n, (a) =>
      this.vertex([x + rx * Math.cos(a), y, z - rz * Math.sin(a)], color),
    )
    this.fill(row, this.vertex([x, y, z], color), down)
  }
  finish(rotation: number) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    if (rotation) g.rotateZ(rotation)
    g.computeBoundingBox()
    const box = g.boundingBox!
    const center = box.getCenter(new T.Vector3())
    g.translate(-center.x, -box.min.y, -center.z)
    g.computeBoundingSphere()
    return g
  }
}

function bag(m: Prop) {
  const film = 0x303b47
  // Heavy contents spread at the pavement. Irregular tension ridges
  // converge on the gathered neck and turn into pleats above the tie.
  const body = [
    [0, 0.152, 0.02],
    [0.014, 0.199, 0.03],
    [0.053, 0.244, 0.055],
    [0.079, 0.247, 0.074],
    [0.123, 0.254, 0.068],
    [0.211, 0.247, 0.094],
    [0.243, 0.241, 0.11],
    [0.285, 0.221, 0.11],
    [0.336, 0.202, 0.158],
    [0.391, 0.16, 0.23],
    [0.446, 0.096, 0.29],
    [0.474, 0.052, 0.32],
    [0.493, 0.032, 0.15],
    [0.511, 0.041, 0.16],
  ]
  let previous: number[] | undefined
  for (const [y, r, fold] of body) {
    const t = y / 0.511
    const row = m.ring(40, (a) => {
      const phase = a + 0.23 * Math.sin(a * 3 + t) + 0.14 * Math.sin(t * 5 + a)
      const crease = Math.sin(9 * phase + 2 * t) + 0.56 * Math.cos(13 * a - t * 4)
      const swell = 0.054 * Math.cos(3 * a + t * 6) + 0.046 * Math.sin(5 * a - t * 4)
      const compression = Math.min(1, y * 20) * Math.max(0, 1 - y / 0.375)
      const wrinkle = compression * (Math.sin(7 * a + 44 * y) + 0.56 * Math.cos(11 * a - 36 * y))
      const radius = r * (1 + swell + fold * 0.63 * crease + 0.065 * wrinkle)
      const bulge = 0.018 * Math.sin(4 * a + t * 5) * Math.sin(t * Math.PI)
      const light =
        Math.max(0.19, 0.72 + 0.25 * crease + 0.19 * wrinkle + 0.1 * Math.sin(2 * a)) *
        (0.45 + 0.55 * Math.min(1, y * 10))
      return m.vertex(
        [0.044 * t * t + radius * Math.cos(a), y + bulge, -radius * 0.91 * Math.sin(a) - 0.014 * t],
        film,
        light,
      )
    })
    if (previous) m.strip(previous, row)
    else m.fill(row, m.vertex([0, 0, 0], 0x13181b), true)
    previous = row
  }
  m.fill(previous!, m.vertex([0.044, 0.518, -0.014], film))
  // Tied film fans out into two flattened, twisted ends with dark folds.
  for (const side of [-1, 1]) {
    previous = undefined
    for (const [t, w, d] of [
      [0, 0.023, 0.015],
      [0.25, 0.042, 0.02],
      [0.64, 0.055, 0.029],
      [1, 0.062, 0.027],
    ]) {
      const row = m.ring(12, (a) => {
        const fold = Math.cos(a * 5 + t)
        const u = w * Math.cos(a)
        const v = d * (Math.sin(a) + 0.32 * fold)
        return m.vertex(
          [
            0.044 + side * (0.012 + t * 0.058) + u,
            0.495 + t * (side < 0 ? 0.12 : 0.086) + t * (u * 0.42 + 0.007 * fold),
            -0.014 + v + side * (0.02 * t + u * 0.42),
          ],
          film,
          0.76 + 0.29 * fold,
        )
      })
      if (previous) m.strip(previous, row)
      previous = row
    }
    m.fill(
      previous!,
      m.vertex([0.044 + side * 0.07, side < 0 ? 0.58 : 0.55, -0.014 + side * 0.02], 0x0a0d11),
    )
  }
  const tie = 0xef7138
  m.turn(
    [
      [0.479, 0.045, 0x7b2814],
      [0.485, 0.05, tie],
      [0.497, 0.048, 0xff9756],
      [0.502, 0.036, tie],
    ],
    16,
    (a, y, r, c) =>
      m.vertex([0.044 + r * Math.cos(a), y + 0.003 * Math.cos(a * 3), -0.014 - r * Math.sin(a)], c),
  )
  // Two ends of the drawstring lie against the front of the bag.
  for (const s of [-1, 1]) {
    let last: number[] | undefined
    const path = [
      [0.498, 0.023],
      [0.508, 0.052],
      [0.47, 0.06],
      [0.432, 0.103],
      [0.395, 0.137],
    ]
    for (const [i, [dy, z]] of path.entries()) {
      const [u, v] = path[Math.max(0, i - 1)]
      const [w, r] = path[Math.min(path.length - 1, i + 1)]
      const angle = Math.atan2(r - v, w - u)
      const offset = 0.05 + s * (0.011 + (0.5 - dy) * 0.21)
      const row = m.ring(6, (a) =>
        m.vertex(
          [
            offset + 0.009 * Math.cos(a),
            dy + 0.003 * Math.sin(a) * Math.sin(angle),
            z - 0.003 * Math.sin(a) * Math.cos(angle),
          ],
          tie,
        ),
      )
      if (last) m.strip(last, row)
      last = row
    }
  }
}

const paper = 0xf6eedb
function cup(m: Prop) {
  const dark = 0x292426
  const shell = 0x148687
  const base = 0.0325
  const rim = 0.05
  // Recessed paper base, rolled foot and a stock print below the sleeve.
  m.oval(0, 0.004, 0, 0.028, 0.028, 0xb99978, true, 24)
  m.turn([
    [0.004, 0.028, 0x7a5139],
    [0, 0.029, 0xcdbfa4],
    [0, base, paper],
    [0.003, base, 0xe4d4b8],
  ])
  m.turn([
    [0.003, base, paper],
    [0.01, 0.0329, paper],
    [0.012, 0.0331, shell],
    [0.041, 0.0354, 0x095e66],
  ])
  // A tapered kraft sleeve, folded cut edges and a broad diagonal band.
  const slope = (a: number, y: number, r: number, c: number) => {
    const wave = y === 0.044 || y === 0.108 ? 0 : 0.009 * Math.sin(a + 0.4)
    return m.vertex(
      [(r + 0.102 * wave) * Math.cos(a), y + wave, -(r + 0.102 * wave) * Math.sin(a)],
      c,
    )
  }
  m.turn([
    [0.041, 0.0354, 0x754423],
    [0.041, 0.037, 0xa46d39],
    [0.044, 0.0373, 0xd39856],
  ])
  m.turn(
    [
      [0.044, 0.0373, 0xc79151],
      [0.057, 0.0386, 0xd3a56d],
      [0.064, 0.0393, 0xdeae71],
    ],
    24,
    slope,
  )
  m.turn(
    [
      [0.064, 0.0393, shell],
      [0.087, 0.0416, 0x095963],
    ],
    24,
    slope,
  )
  m.turn(
    [
      [0.087, 0.0416, paper],
      [0.09, 0.0419, paper],
      [0.093, 0.0422, 0xe28d36],
    ],
    24,
    slope,
  )
  m.turn(
    [
      [0.093, 0.0422, 0xd1924e],
      [0.105, 0.0434, 0xc48543],
      [0.108, 0.0437, 0x956034],
    ],
    24,
    slope,
  )
  m.turn([
    [0.108, 0.0437, 0x947155],
    [0.108, 0.0426, 0xe2ceac],
    [0.145, 0.0462, paper],
    [0.148, 0.0474, 0xfffaed],
    [0.15, 0.0477, 0xdacdba],
  ])
  // Snap rim, recessed spill channel and raised molded lid.
  m.turn([
    [0.148, 0.047, dark],
    [0.148, 0.0495, 0x423b39],
    [0.15, rim, 0x494549],
    [0.155, rim, dark],
    [0.156, 0.045, 0x17161a],
    [0.163, 0.043, 0x342e31],
    [0.165, 0.041, 0x514a49],
    [0.165, 0.033, 0x302c2e],
    [0.16, 0.031, 0x181719],
    [0.16, 0.027, 0x221e1f],
    [0.163, 0.025, 0x474042],
  ])
  m.oval(0, 0.163, 0, 0.025, 0.025, 0x343033, false, 24)
  m.oval(-0.036, 0.1653, 0, 0.003, 0.0082, 0x070606)
  m.oval(0.013, 0.1633, 0, 0.0014, 0.0014, 0x0a0909, false, 8)
  // The lower paper rim and widest annulus of the lid share one tangent.
  return Math.atan((rim - base) / 0.15) - Math.PI / 2
}

function can(m: Prop) {
  const alloy = 0xb6bec4
  const polished = 0xf4f8f9
  const red = 0xe4372b
  const blue = 0x153953
  const n = 26
  // Aluminum heel, dished underside and the first shoulder of the label.
  m.oval(0, 0.006, 0, 0.019, 0.019, 0x949ea8, true, n)
  m.turn(
    [
      [0.006, 0.019, 0x8f9ba2],
      [0.004, 0.023, 0x62727d],
      [0, 0.025, alloy],
      [0, 0.0265, polished],
      [0.004, 0.028, 0x727e8a],
      [0.008, 0.032, alloy],
      [0.012, 0.033, red],
    ],
    n,
  )
  // Pinch the exposed side around a diagonal crush line. The heel and
  // uncreased underside remain in contact with the pavement.
  function tin(a: number, h: number, r: number, c: number) {
    const rise = Math.sin(((h - 0.012) / 0.107) * Math.PI)
    const up = Math.max(0, -Math.cos(a - 0.73))
    const y = h + 0.012 * Math.sin(a + 0.6) * rise
    const fold = Math.max(0, 1 - Math.abs((h - 0.065) / 0.035))
    const d = fold * up * up
    const pinch = Math.max(0, -Math.cos(a + 1.12)) * Math.max(0, 1 - Math.abs((h - 0.089) / 0.024))
    const radius = r - 0.018 * d - 0.011 * pinch ** 4 + 0.002 * Math.cos(6 * a) * rise * up
    return m.vertex(
      [radius * Math.cos(a), y, -radius * Math.sin(a)],
      c,
      1 - 0.61 * d - 0.29 * pinch,
    )
  }
  m.turn(
    [
      [0.012, 0.033, red],
      [0.034, 0.033, 0xf55432],
      [0.042, 0.033, red],
    ],
    n,
    tin,
  )
  m.turn(
    [
      [0.042, 0.033, paper],
      [0.049, 0.033, 0xffdd99],
    ],
    n,
    tin,
  )
  m.turn(
    [
      [0.049, 0.033, blue],
      [0.065, 0.033, 0x214d68],
      [0.071, 0.033, blue],
    ],
    n,
    tin,
  )
  m.turn(
    [
      [0.071, 0.033, paper],
      [0.075, 0.033, paper],
    ],
    n,
    tin,
  )
  m.turn(
    [
      [0.075, 0.033, red],
      [0.089, 0.033, 0xff5733],
      [0.11, 0.033, red],
      [0.119, 0.033, 0xb52016],
    ],
    n,
    tin,
  )
  m.turn(
    [
      [0.119, 0.033, red],
      [0.125, 0.031, 0xce2316],
      [0.129, 0.027, 0x7d888d],
      [0.131, 0.027, alloy],
      [0.132, 0.028, polished],
      [0.135, 0.028, polished],
      [0.135, 0.026, alloy],
      [0.131, 0.025, 0x4b5d67],
      [0.131, 0.022, 0xa8b0b1],
    ],
    n,
  )
  m.oval(0, 0.131, 0, 0.022, 0.022, alloy, false, n)
  // Scored drinking aperture, stamped ring pull and rivet.
  m.oval(-0.013, 0.1312, 0, 0.008, 0.009, 0x66747b)
  m.oval(-0.013, 0.13135, 0, 0.0068, 0.0081, 0x1e252c)
  function pull(y: number, rx: number, rz: number, color: number) {
    return m.ring(14, (a) => m.vertex([0.009 + rx * Math.cos(a), y, -rz * Math.sin(a)], color))
  }
  const outer = pull(0.133, 0.012, 0.007, polished)
  m.strip(pull(0.1314, 0.012, 0.007, 0x4f5a62), outer)
  const inner = pull(0.133, 0.0065, 0.0038, 0xc4ced5)
  m.strip(outer, inner)
  m.strip(inner, pull(0.1312, 0.0065, 0.0038, 0x495863))
  m.oval(-0.001, 0.1331, 0, 0.0024, 0.0024, 0x84909b, false, 10)
}

// A folded piece of paperboard has a lined inner face, exterior print
// and a hard crease between adjacent folds.
function panel(m: Prop, p: Point[], outside: number, inside: number) {
  const mean: Point = [0, 0, 0]
  for (const q of p) for (let i = 0; i < 3; i++) mean[i] += q[i] / p.length
  m.fill(
    p.map((q) => m.vertex(q, outside)),
    m.vertex(mean, outside),
  )
  m.fill(
    p.map((q) => m.vertex(q, inside)),
    m.vertex(mean, inside),
    true,
  )
}

function carton(m: Prop) {
  const kraft = 0xbf874c
  const rust = 0xb34826
  const cream = 0xf5e6c8
  // Tapered tray with clipped corners and a small crushed front corner.
  function rim(w: number, d: number, y: number, c: number) {
    const points = [
      [w, -d + 0.018],
      [w - 0.018, -d],
      [-w + 0.018, -d],
      [-w, -d + 0.018],
      [-w, d - 0.018],
      [-w + 0.018, d],
      [w - 0.025, d],
      [w, d - 0.023],
    ]
    return points.map(([x, z], i) =>
      m.vertex([x, y * (i === 7 ? 0.78 : 1), z], c, i % 2 ? 0.91 : 1),
    )
  }
  const foot = rim(0.115, 0.076, 0, 0x96653b)
  m.fill(foot, m.vertex([0, 0, 0], 0x9e7245), true)
  const lower = rim(0.128, 0.087, 0.05, kraft)
  m.strip(foot, lower)
  m.strip(rim(0.128, 0.087, 0.05, rust), rim(0.13, 0.089, 0.058, rust))
  m.strip(rim(0.13, 0.089, 0.058, kraft), rim(0.137, 0.095, 0.086, 0xe7bd83))
  m.strip(rim(0.137, 0.095, 0.086, cream), rim(0.132, 0.09, 0.086, cream))
  const bottom = rim(0.113, 0.074, 0.006, 0x9c7447)
  m.strip(rim(0.132, 0.09, 0.086, cream), bottom)
  m.fill(bottom, m.vertex([0, 0.006, 0], 0xd7ae70))
  for (const s of [-1, 1]) {
    panel(
      m,
      [
        [s * 0.089, 0.002, 0.0768],
        [s * 0.04, 0.086, 0.0957],
        [s * 0.112, 0.086, 0.0957],
      ],
      0x986039,
      0xce9656,
    )
    panel(
      m,
      [
        [s * 0.116, 0.003, -0.056],
        [s * 0.1377, 0.086, -0.073],
        [s * 0.1377, s > 0 ? 0.075 : 0.086, 0.012],
      ],
      0xc99455,
      0xae7844,
    )
  }
  // The lid has buckled through its middle. Its white lining remains
  // visible from above, with the locking tab bent over the top edge.
  const corners = [
    [-0.119, 0.086, -0.095],
    [0.119, 0.086, -0.095],
    [-0.115, 0.164, -0.132],
    [0.12, 0.17, -0.123],
    [-0.114, 0.231, -0.19],
    [0.109, 0.236, -0.194],
  ] as Point[]
  const [a, b, c, d, e, f] = corners
  panel(m, [a, b, d, c], cream, kraft)
  panel(m, [c, d, f, e], 0xe7d3b3, 0xbf8a50)
  panel(m, [a, c, e, [-0.119, 0.223, -0.157], [-0.124, 0.157, -0.105]], 0xe0bf90, kraft)
  panel(m, [b, [0.124, 0.166, -0.094], [0.116, 0.231, -0.165], f, d], 0xe8d0ac, kraft)
  panel(m, [e, f, [0.105, 0.249, -0.174], [-0.11, 0.245, -0.166]], 0xc29463, cream)
  panel(
    m,
    [
      [-0.035, 0.246, -0.169],
      [0.035, 0.247, -0.171],
      [0.029, 0.255, -0.145],
      [-0.03, 0.254, -0.143],
    ],
    rust,
    kraft,
  )
  panel(
    m,
    [
      [-0.036, 0.071, 0.0925],
      [0.036, 0.071, 0.0925],
      [0.036, 0.076, 0.094],
      [-0.036, 0.076, 0.094],
    ],
    0x4a3422,
    0x4a3422,
  )
  // Crumpled napkin still caught inside the tray.
  let prior: number[] | undefined
  for (let i = 0; i < 6; i++) {
    const row: number[] = []
    for (let j = 0; j < 7; j++) {
      const f = Math.sin(0.9 * i + 2.4 * j)
      row.push(
        m.vertex(
          [
            -0.105 + 0.027 * j + 0.009 * i,
            i ? 0.021 + 0.01 * i + 0.017 * f : 0.006,
            0.061 - 0.021 * i - 0.004 * j,
          ],
          paper,
          0.63 + 0.21 * f,
        ),
      )
    }
    if (prior) m.strip(prior, row, false)
    prior = row
  }
}

export function litterGeometry(kind: LitterKind): T.BufferGeometry {
  const mesh = new Prop()
  if (kind === 'cup') return mesh.finish(cup(mesh))
  if (kind === 'can') {
    can(mesh)
    return mesh.finish(-Math.PI / 2)
  }
  if (kind === 'bag') bag(mesh)
  else carton(mesh)
  return mesh.finish(0)
}
