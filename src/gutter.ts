import * as T from 'three'

type Point = [number, number, number]
export type GutterKind = 'leaf' | 'receipt' | 'wrapper' | 'bottle'
const tau = 2 * Math.PI

// Work in millimetres, including the thin printed and embossed details.
class Model {
  private position: number[] = []
  private color: number[] = []
  private uv: number[] = []
  private tint = new T.Color()
  faces: number[] = []

  point([x, y, z]: Point, rgb: number, rough: number, gain = 1, shiny = false) {
    this.position.push(x * 0.001, y * 0.001, z * 0.001)
    this.tint.setHex(rgb).multiplyScalar(gain).toArray(this.color, this.color.length)
    this.uv.push(rough, shiny ? -1 : 0)
    return this.position.length / 3 - 1
  }
  patch(p: Point[], rgb: number, rough = 0.84) {
    const ids = p.map((v) => this.point(v, rgb, rough))
    for (let i = 2; i < ids.length; i++) this.faces.push(ids[0], ids[i - 1], ids[i])
  }
  // Rings advance along +X, with angle measured from +Y toward +Z.
  strip(a: number[], b: number[], reverse = false) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      // Keep the same diagonal on both faces of a folded sheet.
      if (reverse) this.faces.push(a[i], b[i], a[j], b[i], b[j], a[j])
      else this.faces.push(a[i], a[j], b[i], b[i], a[j], b[j])
    }
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.faces)
    g.computeVertexNormals()
    g.computeBoundingBox()
    const b = g.boundingBox!
    g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
    g.computeBoundingSphere()
    return g
  }
}

function leaf(m: Model) {
  // Each of the five main veins is a fold in the blade. The raised edges
  // and lower sinuses give the lobes a curl in different directions.
  const half = [
    [92, 0],
    [54, 7],
    [61, 14],
    [42, 16],
    [45, 23],
    [24, 16],
    [43, 36],
    [38, 38],
    [53, 60],
    [29, 52],
    [23, 64],
    [15, 45],
    [7, 32],
    [-4, 49],
    [-10, 43],
    [-25, 57],
    [-24, 36],
    [-36, 35],
    [-31, 23],
    [-20, 5],
    [-26, 0],
  ]
  const edge: Point[] = [
    ...half,
    ...half
      .slice(1, -1)
      .reverse()
      .map(([x, z]) => [x * 0.95, -z * 0.97]),
  ].map(([x, z], i) => [x, 1.8 + 0.0021 * z * z + 0.00086 * x * x + 1.6 * Math.sin(i * 3.8), z])
  const base: Point = [0, 0, 0]
  const veins = [0, 8, 15, 25, 32]
  const joints = new Map<number, Point>()
  for (const i of veins) {
    const [x, y, z] = edge[i]
    joints.set(i, [x * 0.53, i === 0 ? 0 : y * 0.14, z * 0.53])
  }
  for (const under of [false, true]) {
    const face = (a: number, b: number, c: number) =>
      under ? m.faces.push(a, b, c) : m.faces.push(a, c, b)
    const hub = m.point(base, under ? 0x916138 : 0x9f541e, 0.93)
    const outline = edge.map((p, i) =>
      m.point(
        p,
        under ? 0x966339 : i % 3 ? 0xc78032 : 0xb06221,
        0.9,
        0.73 + 0.24 * Math.sin(i * 1.8),
      ),
    )
    const mid = edge.map((_, i) =>
      joints.has(i) ? m.point(joints.get(i)!, under ? 0xbd8648 : 0xd89a44, 0.88) : undefined,
    )
    for (let i = 0; i < edge.length; i++) {
      const j = (i + 1) % edge.length,
        a = outline[i],
        b = outline[j]
      const rib = mid[i] ?? mid[j]
      if (rib === undefined) face(hub, a, b)
      else {
        if (mid[i] !== undefined) face(hub, rib, b)
        else face(hub, a, rib)
        face(rib, a, b)
      }
    }
  }
  for (const [i, [x, y, z]] of joints) {
    const d = Math.hypot(x, z),
      u = z / d,
      v = -x / d
    const l: Point = [x - u * 0.54, y + 0.42, z - v * 0.54],
      r: Point = [x + u * 0.54, y + 0.42, z + v * 0.54]
    m.patch([[-u, 0.55, -v], l, r, [u, 0.55, v]], 0xe1ae5c)
    const tip = edge[i]
    m.patch([l, [tip[0], tip[1] + 0.14, tip[2]], r], 0xd8993f)
  }
  // Slender, bent petiole with a darker underside.
  let old: number[] | undefined
  for (const [x, y, z, r] of [
    [-64, 4, 7, 1.18],
    [-39, 1.22, 1, 1.22],
    [-20, 3.4, 0, 1.4],
    [0, 1.6, 0, 1.6],
  ]) {
    const ring = [0, 1, 2, 3].map((i) =>
      m.point(
        [x, y + r * Math.cos((i * tau) / 4), z + r * Math.sin((i * tau) / 4)],
        i === 0 ? 0xcc8b37 : 0x825025,
        0.86,
      ),
    )
    if (old) m.strip(old, ring)
    else m.faces.push(ring[0], ring[2], ring[1], ring[0], ring[3], ring[2])
    old = ring
  }
}

function receipt(m: Model) {
  // Thermal roll lifted by two diagonal creases. Ink shares the exact
  // folded surface, with a small depth bias to prevent interference.
  const profile = [
    [-95, 17],
    [-90, 6],
    [-79, 1],
    [-62, 0],
    [-40, 2],
    [-30, 7],
    [-27, 5],
    [-8, 0],
    [18, 0],
    [34, 4],
    [38, 3],
    [49, 1],
    [56, 0],
    [82, 1],
    [90, 5],
    [95, 12],
  ]
  const ink = 0x534f49
  function panel(x: number, end: number, z: number, last: number, rgb: number, print = true) {
    for (let i = 1; i < profile.length; i++) {
      const [a, h] = profile[i - 1],
        [b, k] = profile[i]
      const u = Math.max(x, a),
        v = Math.min(end, b)
      if (v <= u) continue
      const p = (s: number, t: number): Point => [
        s + 0.055 * t,
        h + ((s - a) * (k - h)) / (b - a) + (print ? 0.23 : 0),
        t,
      ]
      const corners = [p(u, z), p(u, last), p(v, last), p(v, z)]
      m.patch(corners, rgb)
      if (!print) m.patch(corners.reverse(), 0xc4bdb2)
    }
  }
  panel(-95, 95, -37, 37, 0xe9e4d7, false)
  // Store masthead, two address lines and perforated separators.
  for (const z of [-22, -14, -7, 4, 13]) panel(-82, -75, z, z + (z === -7 ? 9 : 6), 0x47413b)
  panel(-71, -69, -19, 19, ink)
  panel(-67, -66, -15, 15, ink)
  for (const x of [-58, 26, 49]) for (let i = -31; i < 31; i += 6) panel(x, x + 0.9, i, i + 4, ink)
  for (let i = 0; i < 10; i++) {
    const x = -52 + 7.5 * i
    panel(x, x + 1.6, -30, -25, ink)
    panel(x, x + 1.6, -22, -11 + ((i * 11) % 21), ink)
    panel(x, x + 1.6, 19 + (i % 3), 30, ink)
  }
  panel(32, 35, -30, -8, ink)
  panel(32, 35, 12, 30, ink)
  panel(41, 42.4, 0, 30, ink)
  let z = -26
  for (const w of [1, 1, 2, 1, 3, 1, 2, 1, 1, 1, 3, 2, 2, 1, 1, 2, 2, 1, 3, 1, 1, 1]) {
    panel(59, 72, z, z + w, 0x373330)
    z += w + 1
  }
  panel(76, 77, -18, 18, ink)
  panel(85, 86, -15, 15, ink)
}

function wrapper(m: Model) {
  // Crimped tail, folded gussets, collapsed pouch and a torn lip. Cut
  // the top side shorter to expose the aluminium lining from above.
  const n = 12
  const seams = [
    [-79, 2, 37],
    [-71, 2, 38],
    [-57, 8, 37],
    [-47, 13, 39],
    [-32, 12, 43],
    [-21, 16, 39],
    [0, 15, 39],
    [17, 12, 38],
    [24, 13, 38],
    [44, 16, 36],
    [58, 15, 36],
    [74, 18, 37],
  ]
  const shell = seams.map(([x, r, w], i) =>
    Array.from({ length: n }, (_, j): Point => {
      const a = (tau * j) / n,
        c = Math.cos(a),
        s = Math.sin(a)
      const fold = Math.cos(5 * a + i * 2.4)
      const skew =
        i === 11
          ? -12 * c + 3.2 * fold + 3 * s
          : i <= 1
            ? 1.7 * (j % 2)
            : 8 * s + 3 * Math.sin(a * 3 + i)
      const y = r + Math.max(0, c) * (i % 3 === 0 ? 4 : 0) + r * c * (1 + 0.32 * fold)
      return [x + skew, Math.max(0, y), s * (w + 2 * fold) + 4 * Math.sin(i * 1.1) - 5]
    }),
  )
  const red = 0xb94430,
    gold = 0xd8a148,
    cream = 0xf0ddaa,
    navy = 0x385064
  const print = [gold, red, red, cream, navy, navy, cream, red, gold, red, red]
  for (let i = 0; i < print.length; i++) {
    const ring = (k: number, inside: boolean) =>
      shell[k].map((p, j) => {
        const gain = 0.83 + 0.16 * Math.sin(2.1 * k + j * 3.6)
        const edge = k >= 9 ? 0.8 : 0.34
        return inside
          ? m.point(p, 0xb4bbc0, 0.36, gain * edge, true)
          : m.point(p, print[i], 0.44, gain, i < 3 || i >= 7)
      })
    m.strip(ring(i, false), ring(i + 1, false))
    m.strip(ring(i, true), ring(i + 1, true), true)
  }
  const seam = shell[0].map((p) => m.point(p, 0x9e7133, 0.59))
  const tail = m.point([-79, 2, -5], 0xc99849, 0.49)
  for (let i = 0; i < n; i++) m.faces.push(tail, seam[(i + 1) % n], seam[i])

  // Print "POP" across three facets of the navy band. Split each glyph
  // on the foil's diagonal so the ink follows even the steeper dents.
  for (const j of [11, 0, 1]) {
    const k = (j + 1) % n
    const a = shell[5][k],
      b = shell[5][j],
      c = shell[6][j],
      d = shell[6][k]
    function letter(...points: number[][]) {
      m.patch(
        points.map(([u, v]): Point => {
          const value = (i: number) =>
            a[i] * (1 - Math.max(u, v)) +
            b[i] * Math.max(0, u - v) +
            c[i] * Math.min(u, v) +
            d[i] * Math.max(0, v - u)
          return [value(0), value(1) + 0.26, value(2)]
        }),
        cream,
        0.56,
      )
    }
    letter([0.1, 0.1], [0.29, 0.29], [0.71, 0.29], [0.9, 0.1])
    if (j === 0) {
      letter([0.1, 0.1], [0.1, 0.9], [0.29, 0.71], [0.29, 0.29])
      letter([0.9, 0.1], [0.71, 0.29], [0.71, 0.71], [0.9, 0.9])
      letter([0.9, 0.9], [0.71, 0.71], [0.29, 0.71], [0.1, 0.9])
    } else {
      letter([0.1, 0.1], [0.1, 0.9], [0.29, 0.9], [0.29, 0.29])
      letter([0.9, 0.1], [0.71, 0.29], [0.71, 0.48], [0.9, 0.66])
      letter([0.29, 0.48], [0.29, 0.66], [0.66, 0.66], [0.48, 0.48])
      letter([0.48, 0.48], [0.66, 0.66], [0.9, 0.66], [0.71, 0.48])
    }
  }
}

function bottle(m: Model) {
  const n = 16
  const pet = 0x93afbb,
    glint = 0xc6d2d3,
    smoke = 0x607f8b
  const blue = 0x216490,
    sky = 0x639db2,
    white = 0xe5ebe1
  // The base, grip ribs, label, tapered shoulder and neck share the
  // same deformation so there are no gaps between the printed bands.
  const rings = [
    [-108, 10, smoke],
    [-113, 21, pet],
    [-115, 27, glint],
    [-110, 31, pet],
    [-101, 33, pet],
    [-95, 33, smoke],
    [-91, 30, glint],
    [-87, 33, pet],
    [-75, 33, smoke],
    [-72, 30, glint],
    [-68, 33, pet],
    [-55, 33, blue],
    [-50, 33, white],
    [-40, 33, sky],
    [-22, 33, white],
    [-10, 33, blue],
    [1, 33, blue],
    [13, 33, sky],
    [19, 33, pet],
    [24, 33, smoke],
    [28, 30, glint],
    [32, 33, pet],
    [47, 33, glint],
    [55, 32, pet],
    [68, 27, pet],
    [79, 17, smoke],
    [83, 14, pet],
    [87, 14, glint],
    [87, 18, pet],
    [90, 18, smoke],
    [90, 14, blue],
    [95, 14, blue],
    [95, 16],
  ]
  const rows = rings.map(([x, r], i) =>
    Array.from({ length: n }, (_, j): Point => {
      const a = (tau * j) / n,
        up = Math.cos(a),
        side = Math.sin(a)
      const bend = Math.max(0, 1 - Math.abs((x + 14) / 96))
      const crush = Math.max(0, Math.cos(a + 0.27)) ** 2 * bend
      const pinch = Math.max(0, 1 - Math.abs(x + 25 - 16 * side) / 36)
      const dent = crush * (11 + 16 * pinch + 4 * Math.sin(a * 5 + i))
      const radius = r - dent + 2 * side ** 2 * bend * Math.cos(a * 6 + i)
      const foot = i < 4 ? Math.sin(6 * a) : 0
      const label = i === 14 || i === 15
      const offset = label ? 4 * Math.cos(a * 5) + 2 * side : 0
      return [
        x + offset + 2 * foot + 4 * crush * side,
        33 + radius * up,
        side * (radius + 4 * bend) - 3 * crush,
      ]
    }),
  )
  function rim(i: number, rgb: number, label: boolean) {
    return rows[i].map(([x, y, z], j) => {
      const dent = Math.max(0, Math.cos((j * tau) / n)) * (1 - Math.min(1, (y - 33) / 33))
      return m.point(
        [x, y, z],
        rgb,
        label ? 0.52 : 0.34,
        0.92 - 0.34 * dent + 0.08 * Math.sin(j * 3 + i),
        !label,
      )
    })
  }
  for (let i = 0; i < rings.length - 1; i++) {
    const rgb = rings[i][2]
    const label = (i >= 11 && i <= 17) || i >= 30
    m.strip(rim(i, rgb, label), rim(i + 1, rgb, label))
  }
  const base = rim(0, smoke, false)
  const hub = m.point([-105, 33, 0], pet, 0.37, 0.83, true)
  for (let i = 0; i < n; i++) m.faces.push(hub, base[(i + 1) % n], base[i])
  // The tamper ring sits just behind a fluted screw cap.
  const cap = (x: number, r: number, rgb: number) =>
    Array.from({ length: 32 }, (_, j) => {
      const a = (j * tau) / 32
      // Meet the 16-sided neck exactly before the ridges fan out.
      const flute = j % 2 === 0 ? 0 : x === 95 ? r * (1 - Math.cos(tau / 32)) : 0.72
      return m.point(
        [x, 33 + (r - flute) * Math.cos(a), (r - flute) * Math.sin(a)],
        rgb,
        0.49,
        1 - 0.28 * flute,
      )
    })
  const capSide = cap(112, 16, blue),
    top = cap(114, 14, 0x3077a0)
  m.strip(cap(95, 16, 0x154872), capSide)
  m.strip(capSide, top)
  const center = m.point([114, 33, 0], blue, 0.53)
  for (let i = 0; i < top.length; i++) m.faces.push(center, top[i], top[(i + 1) % top.length])
}

export function gutterGeometry(kind: GutterKind): T.BufferGeometry {
  const m = new Model()
  const build = { leaf, receipt, wrapper, bottle }[kind]
  build(m)
  return m.geometry()
}
