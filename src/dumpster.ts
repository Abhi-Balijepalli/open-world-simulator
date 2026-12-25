import * as T from 'three'

type Point = [number, number]
type Projection = (p: T.Vector3) => number | void
const sides = [-1, 1]
const zinc = 0x9ba09b,
  iron = 0x495055,
  rubber = 0x24262a,
  cavity = 0x121919
const rust = 0x944728,
  oxide = 0x673620,
  yellow = 0xe6ac41,
  paper = 0xe7e9dc

// Bake the pressings, wear and printed markings into one indexed mesh.
// UV channels are the roughness and finish consumed by streetMaterial.
class Steelwork {
  xyz: number[] = []
  rgb: number[] = []
  uv: number[] = []
  faces: number[] = []
  seed: number
  paint: number
  trim: number
  recycling: boolean
  constructor(recycling: boolean) {
    this.recycling = recycling
    this.seed = recycling ? 1913 : 7045
    this.paint = recycling ? 0x2b79ab : 0x286759
    this.trim = recycling ? 0x235c89 : 0x1c5144
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  add(g: T.BufferGeometry, paint: number, rough: number, metal = true, project?: Projection) {
    const p = g.attributes.position,
      v = new T.Vector3(),
      c = new T.Color(paint)
    const base = this.xyz.length / 3
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const gain = project?.(v) ?? 1
      this.xyz.push(v.x, v.y, v.z)
      this.rgb.push(c.r * gain, c.g * gain, c.b * gain)
      // Powder coat is a dielectric. Keep exposed zinc and bare steel on
      // the reflective finish and let the enamel take diffuse light.
      this.uv.push(rough, metal && paint !== this.paint && paint !== this.trim ? -1 : 0)
    }
    for (const i of g.index!.array) this.faces.push(i + base)
  }
  box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rough = 0.54,
    metal = true,
    project?: Projection,
  ) {
    this.add(new T.BoxGeometry(w, h, d).translate(x, y, z), color, rough, metal, project)
  }
  // Small cut vinyl graphics and areas of missing paint. They conform to
  // the underlying shell and share its instance matrix, including on hills.
  patch(c: number, points: Point[], project: Projection, rough = 0.76) {
    const path = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
    this.add(new T.ShapeGeometry(path), c, rough, false, project)
  }
  finish() {
    const g = new T.BufferGeometry()
    g.setIndex(this.faces)
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.computeVertexNormals()
    g.computeBoundingBox()
    const center = g.boundingBox!.getCenter(new T.Vector3())
    g.translate(-center.x, -g.boundingBox!.min.y, -center.z)
    g.computeBoundingSphere()
    return g
  }
}

// A swivel bearing carries a trailing fork. Rotate the whole fork around
// its pivot so the rubber contact stays below each corner of the skip.
function caster(m: Steelwork, x: number, z: number, turn: number) {
  const cos = Math.cos(turn),
    sin = Math.sin(turn)
  const local: Projection = (p) => {
    p.set(x + p.x * cos + p.z * sin, p.y, z + p.z * cos - p.x * sin)
    return 0.64 + 0.28 * Math.min(1, p.y / 0.12)
  }
  const axle = (c: number, d: number, w: number, off: number, n: number, metal = true) => {
    const ring = new T.CylinderGeometry(d / 2, d / 2, w, n)
      .rotateZ(Math.PI / 2)
      .translate(off, 0.084, 0.038)
    m.add(ring, c, metal ? 0.46 : 0.83, metal, local)
  }
  m.box(iron, x, 0.198, z, 0.152, 0.024, 0.147)
  m.add(new T.CylinderGeometry(0.052, 0.048, 0.025, 10).translate(x, 0.175, z), zinc, 0.48)
  axle(rubber, 0.168, 0.056, 0, 16, false)
  for (const s of sides) {
    axle(iron, 0.104, 0.01, s * 0.03, 10)
    axle(zinc, 0.071, 0.012, s * 0.036, 10)
    m.add(
      new T.BoxGeometry(0.012, 0.105, 0.052).rotateX(-0.405).translate(s * 0.046, 0.116, 0.022),
      zinc,
      0.46,
      true,
      local,
    )
    axle(iron, 0.024, 0.018, s * 0.055, 6)
  }
  m.box(zinc, 0, 0.158, 0, 0.103, 0.014, 0.072, 0.53, true, local)
  if (z > 0)
    m.add(
      new T.BoxGeometry(0.078, 0.012, 0.071).rotateX(0.38).translate(0, 0.144, -0.053),
      iron,
      0.57,
      true,
      local,
    )
}

const front = 0.498
const base = 0.236
const lip = (z: number) => 1.19 - 0.125 * z
const depth = (y: number) => 0.407 + (y - base) * 0.103

function panels(m: Steelwork) {
  // Front and back splay towards the lip. A darker return under the
  // rim, weld lines and a dirty sole are independent of the sun angle.
  for (const s of sides) {
    const high = lip(s * front)
    const at = (p: T.Vector3, offset = 0) => {
      p.set(s * p.x, p.y, s * (depth(p.y) + offset))
    }
    const wall = new T.PlaneGeometry(1.57, high - base, 24, 10).translate(0, (base + high) / 2, 0)
    m.add(wall, m.paint, 0.59, true, (p) => {
      const shadow = Math.max(0, 1 - (high - p.y) * 7)
      const dirt = Math.max(0, 1 - (p.y - base) * 5)
      const rib = Math.abs(Math.abs(p.x) - 0.488)
      const stain = Math.sin(p.x * 49 + s) * 0.064 + Math.cos(p.x * 22) * 0.083
      at(p)
      return Math.max(
        0.17,
        0.94 +
          stain +
          0.27 * m.random() -
          0.57 * shadow -
          0.54 * dirt -
          0.21 * Math.max(0, 1 - rib * 13),
      )
    })
    // Form two tapered hat channels, with rolled toes above the base rail.
    for (const r of sides) {
      const post = new T.BoxGeometry(0.114, high - base - 0.072, 0.045, 1, 4, 1)
      m.add(post, m.trim, 0.5, true, (p) => {
        const y = p.y + (high + base) * 0.5
        const proud = p.z > 0
        const taper = Math.min(1, (y - base) * 10, (high - y) * 10)
        p.set(
          s * (r * 0.488 + p.x * (proud ? 0.53 : 1)),
          y,
          s * (depth(y) + (proud ? 0.042 * taper : -0.002)),
        )
        return proud ? 0.92 + 0.23 * m.random() : 0.69
      })
    }
    m.box(m.trim, 0, high - 0.019, s * front, 1.641, 0.076, 0.061)
    m.box(m.trim, 0, base + 0.012, s * 0.406, 1.594, 0.068, 0.051)
    m.box(iron, 0, base - 0.017, s * 0.423, 1.53, 0.012, 0.022)
    // The raised rim scrapes against trucks, the foot against curbs.
    // Let ragged edges expose a darker halo around bright bare metal.
    for (const top of [false, true]) {
      for (let i = 0; i < 17; i++) {
        const x = (m.random() - 0.5) * 1.481
        const y = top ? high - 0.043 + 0.045 * m.random() : base - 0.014 + 0.042 * m.random()
        const radius = 0.008 + 0.049 * m.random()
        const height = 0.004 + 0.01 * m.random()
        const outline: Point[] = [
          [-1, 0.19],
          [-0.66, 0.59],
          [-0.31, 0.41],
          [0.14, 0.71],
          [1, -0.14],
          [0.27, -0.09],
          [0.08, -0.46],
          [-0.44, -0.25],
        ]
        for (const k of [1, 0.66]) {
          m.patch(
            k === 1 ? oxide : m.random() < 0.72 ? rust : zinc,
            outline.map(([a, b]) => [x + radius * a * k, y + height * b * k]),
            (p) => {
              p.set(s * p.x, p.y, s * ((top ? 0.5285 : 0.4315) + 0.0032 - 0.002 * k))
            },
          )
        }
      }
    }
    // Rust collects in the welds, with thin runoff from the upper rim.
    for (let i = 0; i < 49; i++) {
      const rim = i % 3 === 0,
        low = i % 3 === 1
      const x = (m.random() - 0.5) * 1.465
      const y = rim
        ? high - 0.052
        : low
          ? base + 0.048
          : base + 0.13 + m.random() * (high - base - 0.24)
      const w = 0.008 + 0.099 * m.random() ** 2
      const d = 0.002 + m.random() ** 2 * (rim ? 0.019 : 0.012)
      const h = rim ? -0.19 * m.random() : d * 0.55
      const c = rim || low ? (m.random() > 0.62 ? rust : oxide) : m.random() > 0.5 ? zinc : m.trim
      m.patch(
        c,
        [
          [x - w * 0.47, y],
          [x - w * 0.14, y + d * 0.8],
          [x, y + d * 0.5],
          [x + w * 0.55, y + d],
          [x + w * 0.23, y - 0.002],
          [x + w * 0.16, y + h - 0.005],
          [x + w * 0.1, y - 0.001],
          [x - w * 0.18, y - d],
        ],
        (p) => at(p, 0.0016),
      )
    }
  }
  // Folded base and corner stiles, then the door-height side panels.
  m.box(m.trim, 0, 0.239, 0, 1.593, 0.057, 0.837)
  m.box(cavity, 0, -0.016, 0, 1.559, 0.069, 0.995, 0.85, false, (p) => {
    p.y += lip(p.z)
  })
  for (const s of sides) {
    m.add(new T.PlaneGeometry(1, 1, 9, 8), m.paint, 0.64, true, (p) => {
      const z = -s * p.x * 1.04
      const y = base + (p.y + 0.5) * (lip(z) - base)
      p.set(s * 0.784, y, (z * depth(y)) / 0.52)
      return 0.79 + 0.22 * m.random() - 0.46 * Math.max(0, 1 - Math.abs(y - 0.673) * 4)
    })
    for (const end of sides) {
      const h = lip(end * front) - base
      m.box(m.trim, s * 0.776, 0, 0, 0.049, h, 0.056, 0.52, true, (p) => {
        p.y += base + h * 0.5
        p.z += end * (depth(p.y) - 0.019)
        return 0.73 + 0.31 * m.random()
      })
    }
    m.add(
      new T.BoxGeometry(0.083, 0.077, 1.047).translate(s * 0.777, 0, 0),
      m.trim,
      0.53,
      true,
      (p) => {
        p.y += lip(p.z) - 0.021
      },
    )
    m.box(iron, s * 0.639, 0.211, 0, 0.148, 0.037, 0.806)
    for (const end of sides) caster(m, s * 0.638, end * 0.301, (m.random() - 0.5) * 2.49)
  }
}

// Open steel fork sleeves run front to rear. Leave the sockets hollow and
// reinforce the welded edges with gussets and worn safety-yellow mouths.
function sleeve(m: Steelwork, s: number) {
  const y = 0.763
  m.box(cavity, s * 0.795, y, 0, 0.017, 0.204, 0.804, 0.87, false)
  m.box(m.trim, s * 0.946, y, 0, 0.026, 0.209, 0.815)
  for (const e of sides) {
    m.box(m.trim, s * 0.872, y + e * 0.096, 0, 0.165, 0.022, 0.816)
    m.box(iron, s * 0.876, y + e * 0.085, 0, 0.151, 0.005, 0.809)
    m.box(yellow, s * 0.95, y, e * 0.408, 0.023, 0.218, 0.008)
    for (const a of sides) {
      m.box(yellow, s * 0.876, y + a * 0.1, e * 0.408, 0.15, 0.017, 0.011)
      m.add(
        new T.BoxGeometry(0.17, 0.026, 0.042)
          .rotateZ(-s * a * 0.574)
          .translate(s * 0.852, y + a * 0.151, e * 0.265),
        m.trim,
        0.64,
      )
    }
    m.box(0xccccbd, s * 0.962, y, e * 0.292, 0.006, 0.064, 0.123, 0.4, false)
    m.box(0xc84b28, s * 0.965, y, e * 0.324, 0.004, 0.066, 0.056, 0.5, false)
  }
  for (let i = 0; i < 18; i++) {
    const u = (m.random() - 0.5) * 0.713,
      v = y + Math.sign((i % 2) - 0.5) * (0.087 - m.random() * 0.024)
    const w = 0.023 + m.random() * 0.104
    m.patch(
      i % 3 ? rust : zinc,
      [
        [u - w * 0.41, v],
        [u - w * 0.05, v + 0.008],
        [u + w * 0.5, v],
        [u, v - 0.007],
      ],
      (p) => {
        p.set(0.96 * s, p.y, -s * p.x)
      },
    )
  }
}

// Each lid pivots at the back hinge. A slight set in one corner leaves
// daylight over the lip, without separating either lid from the hinge pin.
function lid(m: Steelwork, s: number) {
  const lidColor = m.recycling ? 0x214b72 : 0x31373b
  const offset = s * 0.417
  const lift = m.recycling ? 0.003 : s > 0 ? 0.035 : 0.005
  const deck: Projection = (p) => {
    p.y += lip(p.z) + 0.049 + lift * (p.z + 0.508)
    p.x += offset
  }
  const pressed = (p: T.Vector3) => {
    const gain = p.y > 0 ? 0.92 + 0.18 * m.random() : 0.64
    if (p.y > 0) {
      p.x *= 0.97
      p.z *= 0.984
    }
    deck(p)
    return gain
  }
  m.add(
    new T.BoxGeometry(0.809, 0.048, 1.043, 6, 1, 4).translate(0, 0, 0.019),
    lidColor,
    0.74,
    false,
    pressed,
  )
  m.box(rubber, 0, -0.018, 0.034, 0.818, 0.019, 1.031, 0.78, false, deck)
  for (let i = -2; i <= 2; i++) {
    const ridge = new T.BoxGeometry(0.116, 0.038, 0.873, 3, 1, 4)
    m.add(ridge, lidColor, 0.665, false, (p) => {
      const high = p.y > 0
      const shade = high ? 1.03 + 0.24 * m.random() : 0.53
      if (high) {
        p.x *= 0.71
        p.z *= 0.923
        p.y -= 0.012 * ((p.x / 0.043) ** 4 + (p.z / 0.412) ** 6)
      }
      p.x += i * 0.148
      p.y += 0.038
      p.z = m.recycling ? p.z * 0.69 - 0.111 : p.z + 0.024
      deck(p)
      return shade
    })
  }
  // The blue lids carry sprung rubber inserts for paper and bottles.
  // Cut the corrugations short to clear the bezels and their fasteners.
  if (m.recycling && s < 0) {
    m.box(m.trim, 0, 0.031, 0.33, 0.648, 0.022, 0.175, 0.58, false, deck)
    m.box(cavity, 0, 0.043, 0.33, 0.584, 0.005, 0.12, 0.92, false, deck)
    for (const sign of sides) {
      m.box(rubber, 0, 0.046, 0.33 + 0.038 * sign, 0.575, 0.005, 0.041, 0.8, false, deck)
      for (const end of sides)
        m.add(
          new T.CylinderGeometry(0.006, 0.006, 0.003, 6).translate(
            0.307 * sign,
            0.043,
            0.33 + end * 0.052,
          ),
          zinc,
          0.46,
          true,
          deck,
        )
    }
  } else if (m.recycling) {
    for (const sign of sides) {
      const x = sign * 0.167
      m.add(
        new T.CylinderGeometry(0.122, 0.129, 0.021, 20).translate(x, 0.032, 0.329),
        m.trim,
        0.57,
        false,
        deck,
      )
      m.add(
        new T.CylinderGeometry(0.106, 0.106, 0.004, 20).translate(x, 0.044, 0.329),
        cavity,
        0.9,
        false,
        deck,
      )
      for (let j = 0; j < 8; j++) {
        const flap = new T.RingGeometry(0.038, 0.104, 3, 1, (j * Math.PI) / 4, 0.748)
        m.add(flap.rotateX(-Math.PI / 2).translate(x, 0.048, 0.329), 0x2d3338, 0.8, false, deck)
      }
    }
  }
  // Front finger grip and a recessed pocket directly behind it.
  m.box(cavity, 0, -0.002, 0.543, 0.261, 0.038, 0.016, 0.86, false, deck)
  m.box(lidColor, 0, -0.005, 0.572, 0.257, 0.022, 0.025, 0.64, false, deck)
  for (const e of sides) {
    m.box(lidColor, e * 0.121, -0.004, 0.554, 0.022, 0.036, 0.046, 0.64, false, deck)
    m.box(iron, e * 0.238, -0.017, -0.478, 0.083, 0.053, 0.107, 0.43, true, deck)
    m.add(
      new T.CylinderGeometry(0.033, 0.033, 0.115, 12)
        .rotateZ(Math.PI / 2)
        .translate(e * 0.238, -0.022, -0.524),
      lidColor,
      0.71,
      false,
      deck,
    )
    m.box(m.trim, e * 0.305, -0.066, -0.524, 0.025, 0.114, 0.055, 0.55, true, deck)
    m.box(iron, e * 0.305, -0.038, -0.49, 0.03, 0.026, 0.084, 0.54, true, deck)
  }
  m.add(
    new T.CylinderGeometry(0.013, 0.013, 0.798, 10)
      .rotateZ(Math.PI / 2)
      .translate(0, -0.022, -0.524),
    zinc,
    0.41,
    true,
    deck,
  )
  // Hairline splits in the flat strip by the handle.
  const u = s * (m.recycling ? 0.194 : 0.269)
  m.patch(
    cavity,
    [
      [u, 0.534],
      [u - 0.019, 0.505],
      [u - 0.01, 0.493],
      [u - 0.028, 0.46],
      [u - 0.006, 0.492],
      [u - 0.014, 0.505],
      [u + 0.005, 0.534],
    ],
    (p) => {
      p.set(p.x, 0.025, -p.y)
      p.z += 0.989
      deck(p)
    },
  )
}

function labels(m: Steelwork) {
  const place = (shift: number) => (p: T.Vector3) => {
    p.z = depth(p.y) + shift
  }
  const sticker = (c: number, x: number, y: number, w: number, h: number, lift = 0.004) => {
    m.add(new T.PlaneGeometry(w, h).translate(x, y, 0), c, 0.65, false, place(lift))
  }
  const ink = m.recycling ? 0x154972 : 0x153a33
  // Small enamel sorting plaque. Three chasing arrows identify mixed
  // recycling. The refuse plaque uses a lidded can with vertical flutes.
  sticker(ink, 0, 0.747, 0.368, 0.295)
  sticker(paper, 0, 0.748, 0.349, 0.275, 0.006)
  sticker(ink, 0, 0.64, 0.349, 0.051, 0.008)
  if (m.recycling) {
    for (let i = 0; i < 3; i++) {
      const turn = (2 * Math.PI * i) / 3
      m.patch(
        ink,
        [
          [-0.061, 0.067],
          [-0.008, 0.067],
          [-0.049, -0.009],
          [-0.021, -0.026],
          [-0.095, -0.043],
          [-0.115, 0.03],
          [-0.09, 0.016],
        ],
        (p) => {
          p.set(
            p.x * Math.cos(turn) - p.y * Math.sin(turn),
            0.766 + p.x * Math.sin(turn) + p.y * Math.cos(turn),
            0,
          )
          place(0.008)(p)
        },
      )
    }
  } else {
    m.patch(
      ink,
      [
        [-0.069, 0.812],
        [-0.052, 0.69],
        [0.052, 0.69],
        [0.069, 0.812],
      ],
      place(0.008),
    )
    sticker(ink, 0, 0.829, 0.157, 0.016, 0.008)
    sticker(ink, 0, 0.845, 0.053, 0.022, 0.008)
    for (const x of [-0.032, 0, 0.032]) sticker(paper, x, 0.754, 0.009, 0.088, 0.01)
  }
  // Original 24 mm single-stroke sorting legend, readable up close.
  // Each pair of digits denotes a point on a 4-by-6 grid.
  const strokes: Record<string, string[]> = {
    W: ['0601234146'],
    A: ['002640', '1131'],
    S: ['460603434000'],
    T: ['0646', '2620'],
    E: ['46060040', '0333'],
    R: ['00063645443303', '2340'],
    C: ['46060040'],
    Y: ['062346', '2320'],
    L: ['060040'],
  }
  const word = m.recycling ? 'RECYCLE' : 'WASTE'
  for (const [i, letter] of Array.from(word).entries()) {
    const center = (i - (word.length - 1) / 2) * 0.035
    for (const path of strokes[letter]) {
      for (let j = 0; j < path.length - 2; j += 2) {
        const [a, b, u, v] = Array.from(path.slice(j, j + 4), Number)
        const w = 0.004 * Math.hypot(u - a, v - b) + 0.003
        m.add(
          new T.PlaneGeometry(w, 0.004)
            .rotateZ(Math.atan2(v - b, u - a))
            .translate(center + (a + u - 4) * 0.002, 0.627 + (b + v) * 0.002, 0),
          paper,
          0.7,
          false,
          place(0.01),
        )
      }
    }
  }
  for (const s of sides) {
    for (const t of sides)
      m.add(
        new T.CircleGeometry(0.006, 6).translate(s * 0.158, 0.751 + t * 0.116, 0),
        zinc,
        0.43,
        true,
        place(0.011),
      )
    sticker(yellow, s * 0.643, 0.941, 0.142, 0.084)
    sticker(cavity, s * 0.643, 0.962, 0.121, 0.018, 0.006)
    for (let i = 0; i < 3; i++)
      sticker(iron, s * 0.643, 0.943 - i * 0.013, 0.099 - 0.012 * i, 0.005, 0.006)
    // Faded retroreflective bands at the roller rail.
    for (let i = 0; i < 3; i++)
      sticker(i === 1 ? 0xc44027 : 0xd7d7c7, s * (0.654 - i * 0.129), 0.338, 0.124, 0.032)
  }
  sticker(paper, 0.311, 0.53, 0.13, 0.051)
  for (let i = 0; i < 19; i++)
    sticker(iron, 0.254 + i * 0.0063, 0.534, 0.001 + m.random() * 0.003, 0.03, 0.006)
}

export function dumpsterGeometry(recycling = false): T.BufferGeometry {
  const m = new Steelwork(recycling)
  panels(m)
  for (const s of sides) {
    sleeve(m, s)
    lid(m, s)
  }
  labels(m)
  return m.finish()
}
