import * as T from 'three'

type Point = [number, number, number]
type Surface = (u: number, v: number) => Point
type Part = { mesh: T.BufferGeometry; tint: number; roughness: number; finish: number }

const rubber = 0x0c1016,
  grille = 0x1b2127,
  nickel = 0xb9c4ca,
  glass = 0x14253c
const paint = -1,
  windowPane = -2,
  brightwork = -3
const axles = [-1.397, 1.351]
const arch = 0.381
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ramp = (a: number, b: number, v: number) => T.MathUtils.smoothstep(v, a, b)
const bell = (x: number) => Math.exp(-x * x)

// Surface normals follow the cross product of increasing u and v. A patch
// ends at each crease or material boundary to keep the clear coat continuous.
function sheet(cols: number, rows: number, p: Surface, flip = false) {
  const xyz: number[] = [],
    index: number[] = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      xyz.push(...p(i / cols, j / rows))
      if (i === cols || j === rows) continue
      const a = j * (cols + 1) + i,
        b = a + 1,
        c = a + cols + 1,
        d = c + 1
      if (flip) index.push(a, c, b, b, c, d)
      else index.push(a, b, c, b, d, c)
    }
  const mesh = new T.BufferGeometry()
  mesh.setIndex(index)
  mesh.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  mesh.setAttribute('uv', new T.BufferAttribute(new Float32Array((cols + 1) * (rows + 1) * 2), 2))
  mesh.computeVertexNormals()
  return mesh
}

// Original 4.59 m grand tourer. Its axle locations and projector centers
// agree with the common wheel, road suspension and low-beam controllers.
export function coupePanels(color: number, parked: boolean, distant = false) {
  const parts: Part[] = []
  const coat = (mesh: T.BufferGeometry, tint = color, roughness = 0.204, finish = paint) => {
    parts.push({ mesh, tint, roughness, finish })
  }
  const head = parked ? 0 : 1,
    tail = parked ? 0 : 2
  const front = -2.124,
    back = 2.081
  const skirt = 0.148
  const width = (z: number) =>
    0.875 +
    0.092 * bell((z + 1.39) * 1.72) +
    0.117 * bell((z - 1.38) * 1.65) -
    0.126 * ramp(1.79, 2.29, Math.abs(z))
  const belt = (z: number) =>
    0.765 +
    0.042 * z +
    0.113 * bell((z + 1.43) * 1.8) +
    0.136 * bell((z - 1.43) * 1.78) -
    0.064 * ramp(1.85, 2.27, -z)
  const center = (z: number) => 0.809 + 0.051 * z - 0.071 * bell((z + 1.84) * 1.8)
  function ridge(z: number, v: number) {
    // Longitudinal highlights above each wheel, a sunken hood channel,
    // and a rolled shoulder that flows into the body below the windows.
    const side = Math.abs(v)
    const crease = bell((side - 0.713) * 10)
    return (
      mix(center(z), belt(z), ramp(0.27, 0.89, side)) +
      0.022 * crease -
      0.034 * ramp(0.896, 1, side)
    )
  }
  const nose = (z: number, v: number) =>
    z + Math.sign(z) * ramp(1.799, 2.08, Math.abs(z)) * (z < 0 ? 0.164 : 0.149) * (1 - v ** 4)
  const xs = [front, -2.07, -1.99, -1.91]
  for (const axle of axles) {
    xs.push(axle - arch - 0.004)
    for (let i = 0; i <= 12; i++) xs.push(axle - arch * Math.cos((i * Math.PI) / 12))
    xs.push(axle + arch + 0.004)
    if (axle < 0) xs.push(-0.88, -0.68, -0.44, -0.11, 0.13, 0.32, 0.54, 0.68, 0.84)
  }
  xs.push(1.81, 1.89, 1.97, 2.044, back)
  const stations = distant ? [front, -1.9, -1.39, -0.86, 0, 0.82, 1.35, 1.88, back] : xs
  const n = stations.length - 1
  const crossSteps = distant ? 6 : 20,
    sideSteps = distant ? 2 : 7
  const at = (u: number) => stations[Math.round(u * n)]
  const top = (z: number, v: number): Point => [v * 0.96 * width(z), ridge(z, v), nose(z, v)]
  coat(sheet(n, crossSteps, (u, v) => top(at(u), v * 2 - 1)))
  for (const s of [-1, 1]) {
    const profile = (z: number, v: number, offset = 0): Point => {
      const dist = Math.min(...axles.map((a) => Math.abs(a - z)))
      const wheel = !distant && dist <= arch + 0.00001
      const bottom = wheel ? 0.339 + Math.sqrt(Math.max(0, arch * arch - dist * dist)) : skirt
      const y = mix(bottom, ridge(z, 1), v)
      const tuck = (wheel ? 0.007 : -0.072) * (1 - v) ** 5
      const recess = 0.044 * bell((v - 0.4) * 4) * bell((z - 0.14) * 1.6)
      const corner = 0.04 * ramp(0.81, 1, v)
      return [
        s * (width(z) * (1 - corner) + tuck - recess + offset),
        y,
        z - Math.sign(z) * 0.065 * (1 - v) ** 3 * ramp(1.84, 2.08, Math.abs(z)),
      ]
    }
    coat(sheet(n, sideSteps, (u, v) => profile(at(u), v), s > 0))
    if (distant) continue
    for (const axle of axles) {
      const lip = (u: number, v: number): Point => {
        const a = u * Math.PI,
          r = arch + v * 0.025,
          z = axle - r * Math.cos(a)
        return [s * (width(z) + 0.013 - 0.014 * v * v), 0.339 + r * Math.sin(a), z]
      }
      coat(sheet(18, 3, lip, s > 0))
      coat(
        sheet(
          18,
          1,
          (u, v) => {
            const [x, y, z] = lip(u, 0)
            return [x - s * 0.24 * v, y, z]
          },
          s < 0,
        ),
        rubber,
        0.58,
        0,
      )
      coat(
        new T.CylinderGeometry(0.367, 0.367, 0.072, 18)
          .scale(0.86, 1, 1)
          .rotateZ(Math.PI / 2)
          .translate(0.7 * s, 0.339, axle),
        rubber,
        0.62,
        0,
      )
    }
    // The air scoop rises into the rear quarter ahead of the wheel.
    const vent = (u: number, v: number, lift = 0): Point => {
      const a = 0.11 + 0.76 * u - 0.063 * v * v
      const low = 0.237 - 0.056 * u + 0.071 * ramp(0.77, 1, u)
      const high = 0.245 + 0.34 * ramp(0.23, 1, u)
      return profile(a, mix(low, high, v), 0.014 + lift + 0.018 * ramp(0.56, 1, u))
    }
    coat(
      sheet(11, 3, (u, v) => vent(u, v), s > 0),
      rubber,
      0.41,
      0,
    )
    for (let j = 0; j < 3; j++)
      coat(
        sheet(8, 1, (u, v) => vent(0.48 + u * 0.51, 0.2 + j * 0.21 + v * 0.054, 0.003), s > 0),
        0x475263,
        0.29,
        0,
      )
    coat(sheet(12, 2, (u, v) => vent(u, 0.94 + v * 0.26, 0.004), s > 0))
    coat(
      sheet(15, 2, (u, v) => profile(mix(-0.954, 0.931, u), 0.03 + 0.092 * v, 0.012), s > 0),
      grille,
      0.39,
      0,
    )
    for (const z of [-0.943, 0.503]) {
      coat(
        sheet(
          1,
          10,
          (u, v) =>
            profile(z + 0.071 * bell((v - 0.18) * 6) + u * 0.009, mix(0.11, 0.992, v), 0.014),
          s > 0,
        ),
        rubber,
        0.47,
        0,
      )
    }
    coat(
      sheet(6, 1, (u, v) => profile(0.285 + u * 0.193, 0.784 + 0.047 * v, 0.012), s > 0),
      rubber,
      0.31,
      0,
    )
    coat(
      sheet(6, 1, (u, v) => profile(0.295 + u * 0.171, 0.789 + 0.031 * v, 0.016), s > 0),
      nickel,
      0.22,
      brightwork,
    )
    coat(
      sheet(
        20,
        1,
        (u, v) => {
          const [x, y, z] = top(mix(-2.066, -0.95, u), s * (0.569 + 0.062 * u + v * 0.009))
          return [x, y + 0.002, z]
        },
        s < 0,
      ),
      rubber,
      0.33,
      0,
    )
    coat(
      new T.SphereGeometry(0.5, 12, 6).scale(0.24, 0.105, 0.19).translate(s * 0.962, 0.908, -0.612),
    )
    coat(
      new T.SphereGeometry(0.5, 12, 6)
        .scale(0.202, 0.083, 0.061)
        .translate(s * 0.962, 0.909, -0.553),
      nickel,
      0.11,
      brightwork,
    )
    coat(
      new T.BoxGeometry(0.174, 0.038, 0.065).rotateZ(0.63 * s).translate(s * 0.871, 0.86, -0.612),
      rubber,
      0.44,
      0,
    )
  }

  // The greenhouse uses the same longitudinal sections for the sweeping
  // windscreen, floating roof, quarterlights and tapered rear hatch.
  const roofline = new T.CatmullRomCurve3(
    [
      [-1.08, 0.633, 0.766],
      [-0.893, 0.878, 0.761],
      [-0.362, 1.193, 0.653],
      [-0.105, 1.266, 0.635],
      [0.37, 1.283, 0.622],
      [0.715, 1.252, 0.61],
      [1.257, 1.056, 0.571],
      [1.732, 0.824, 0.566],
    ].map(([z, y, x]) => new T.Vector3(x, y, z)),
  )
  const canopy = (u: number, v: number, lift = 0): Point => {
    const p = roofline.getPoint(u)
    const bow = 1 - v * v
    return [v * p.x, p.y + 0.048 * bow + lift, p.z + (2 * u - 1) * 0.119 * bow]
  }
  const cap = (a: number, b: number, tint: number, rough: number, id: number) => {
    coat(
      sheet(distant ? 2 : 10, distant ? 4 : 12, (u, v) => canopy(mix(a, b, u), v * 2 - 1), false),
      tint,
      rough,
      id,
    )
  }
  cap(0, 0.38, glass, 0.11, windowPane)
  cap(0.38, 0.711, color, 0.188, paint)
  cap(0.711, 1, glass, 0.128, windowPane)
  for (const s of [-1, 1]) {
    const side = (u: number, v: number, lift = 0): Point => {
      const p = roofline.getPoint(u)
      const bottom = Math.min(p.y - 0.008, 0.768 + 0.035 * p.z + 0.113 * ramp(0.47, 1.7, p.z))
      return [
        s * (mix(width(p.z) * 0.905, p.x, v) + 0.026 * Math.sin(v * Math.PI) + lift),
        mix(bottom, p.y, v),
        p.z,
      ]
    }
    // The rear pillar sweeps forward near the roof, leaving a narrow
    // quarter window. Join the panes at their edges to avoid depth fighting.
    const edges = [0, 0.128, 0.568, 0.594, 0.783, 1]
    const edge = (i: number, t: number) => edges[i] + (i === 1 ? 0.022 : i === 4 ? -0.076 : 0) * t
    for (let i = 0; i < 5; i++) {
      const painted = i === 0 || i === 4
      const count = i === 1 ? 13 : i === 2 ? 1 : 6
      coat(
        sheet(
          distant ? (i === 1 ? 3 : 1) : count,
          distant ? 1 : 4,
          (u, v) => side(mix(edge(i, v), edge(i + 1, v), u), v),
          s > 0,
        ),
        painted ? color : i === 2 ? rubber : glass,
        painted ? 0.196 : 0.109,
        painted ? paint : i === 2 ? 0 : windowPane,
      )
    }
    if (distant) continue
    coat(
      sheet(26, 1, (u, v) => side(u, 0.091 + v * 0.038, 0.009), s > 0),
      nickel,
      0.254,
      brightwork,
    )
    coat(sheet(29, 2, (u, v) => side(u, 0.927 + v * 0.073, 0.007), s > 0))
    coat(sheet(27, 1, (u, v) => canopy(u, s * (0.936 + 0.064 * v), 0.003), s < 0))
  }

  // Recess the fascia between the headlamps. Sweep the cooling slats,
  // projectors and tail lens along the bumper contour.
  for (const s of [-1, 1]) {
    const z = s < 0 ? front : back
    const frontEnd = s < 0
    const face = (t: number, v: number, lift = 0): Point => {
      const y = mix(skirt, ridge(z, t), v)
      const inlet = frontEnd ? 0.063 * (1 - ramp(0.5, 0.65, Math.abs(t))) * bell((v - 0.43) * 5) : 0
      const w = width(z) * (1 - 0.04 * ramp(0.81, 1, v)) - 0.072 * (1 - v) ** 5
      const inset = 0.065 * (1 - v) ** 3 + inlet
      return [w * t, y, nose(z, t) + s * (lift - inset)]
    }
    coat(sheet(crossSteps, sideSteps, (u, v) => face(2 * u - 1, v), frontEnd))
    function strip(
      a: number,
      b: number,
      base: number,
      h: number,
      curve: number,
      mat: number,
      rough: number,
      id: number,
      lift: number,
    ) {
      coat(
        sheet(
          distant ? 4 : 10,
          !distant && h > 0.2 ? 5 : 1,
          (u, v) => {
            const t = mix(a, b, u)
            return face(t, base + v * h + curve * t * t, lift)
          },
          frontEnd,
        ),
        mat,
        rough,
        id,
      )
    }
    if (!frontEnd) {
      strip(-0.975, 0.975, 0.705, 0.181, -0.024, rubber, 0.18, 0, 0.009)
      strip(-0.923, 0.923, 0.747, 0.056, -0.016, 0xce1520, 0.142, tail, 0.015)
      strip(-0.96, 0.96, 0.016, 0.242, 0.08, grille, 0.38, 0, 0.013)
    } else {
      strip(-0.605, 0.605, 0.203, 0.445, -0.113, rubber, 0.46, 0, 0.015)
      strip(-0.93, 0.93, 0.025, 0.102, 0.06, grille, 0.26, 0, 0.025)
    }
    for (const side of [-1, 1]) {
      const half = (a: number, b: number): [number, number] => (side < 0 ? [-b, -a] : [a, b])
      if (frontEnd) {
        strip(...half(0.442, 0.976), 0.68, 0.196, 0.117, grille, 0.197, 0, 0.014)
        strip(...half(0.487, 0.948), 0.829, 0.037, 0.11, 0xe9f6ff, 0.143, head, 0.022)
        if (distant) continue
        strip(...half(0.685, 0.922), 0.23, 0.297, 0.05, rubber, 0.32, 0, 0.013)
        strip(...half(0.541, 0.862), 0.714, 0.034, 0.114, 0xecf5ff, 0.16, head, 0.024)
        for (let i = 0; i < 3; i++) {
          const p = face(side * (0.626 + i * 0.107), 0.85, 0.023)
          coat(
            new T.SphereGeometry(0.5, 10, 5).scale(0.062, 0.042, 0.027).translate(...p),
            0xd8eeff,
            0.112,
            head,
          )
        }
        for (let i = 0; i < 3; i++)
          strip(
            ...half(0.705, 0.904),
            0.238 + 0.077 * i,
            0.031,
            0.071,
            0x555f6b,
            0.212,
            brightwork,
            0.026,
          )
      } else if (!distant) {
        strip(...half(0.51, 0.944), 0.82, 0.032, -0.043, 0xe4101b, 0.139, tail, 0.025)
        const p = face(side * 0.784, 0.176, 0.034)
        coat(
          new T.TorusGeometry(0.062, 0.01, 4, 14).scale(1.41, 0.73, 1).translate(...p),
          nickel,
          0.201,
          brightwork,
        )
        coat(new T.CircleGeometry(0.062, 16).scale(1.42, 0.735, 1).translate(...p), rubber, 0.83, 0)
      }
    }
    if (distant) continue
    if (frontEnd)
      for (let i = 0; i < 5; i++)
        strip(-0.547, 0.547, 0.241 + i * 0.084, 0.02, -0.104, 0x626b79, 0.26, 0, 0.029)
    else {
      strip(-0.322, 0.322, 0.32, 0.319, -0.11, 0x341e1d, 0.36, 0, 0.013)
      // Tapered lip and flush center stop lamp.
      coat(
        sheet(
          9,
          2,
          (u, v) => {
            const x = 1.7 * u - 0.85
            const [a, b, c] = face(x, 1)
            return [a, b + 0.003 + v * 0.028, c - 0.097 + v * 0.115]
          },
          true,
        ),
      )
      strip(-0.305, 0.305, 0.95, 0.022, 0, 0xda1d20, 0.18, tail, 0.008)
      for (const t of [-0.49, -0.245, 0, 0.245, 0.49]) {
        const p = face(t, 0.107, 0.02)
        coat(new T.BoxGeometry(0.021, 0.163, 0.133).translate(...p), rubber, 0.39, 0)
      }
    }
    const [x, y, d] = face(0, frontEnd ? 0.408 : 0.486, frontEnd ? 0.096 : 0.034)
    // Recessed mounting plate and raised EC 01 lettering.
    coat(new T.BoxGeometry(0.365, 0.17, 0.046).translate(x, y, d - 0.019 * s), rubber, 0.48, 0)
    coat(new T.BoxGeometry(0.329, 0.148, 0.008).translate(x, y, d + 0.007 * s), 0xf0e9dc, 0.43, 0)
    function digit(x: number, y: number, w: number, h: number) {
      coat(
        sheet(1, 1, (u, v) => [s * (x + w * (u - 0.5)), y + h * (v - 0.5), d + 0.012 * s]),
        grille,
        0.39,
        0,
      )
    }
    for (const t of [-0.107, -0.046, 0.047]) {
      digit(t, y + 0.031, 0.04, 0.009)
      digit(t, y - 0.031, 0.04, 0.009)
      digit(t - 0.016, y, 0.008, 0.062)
    }
    digit(-0.107, y, 0.036, 0.009)
    digit(0.063, y, 0.008, 0.062)
    digit(0.101, y, 0.01, 0.07)
    digit(0.094, y + 0.031, 0.018, 0.009)
    digit(0.101, y - 0.031, 0.026, 0.009)
    const [, badgeY, badgeZ] = face(0, frontEnd ? 0.785 : 0.671, 0.006)
    for (const side of [-1, 1])
      coat(
        new T.BoxGeometry(0.058, 0.012, 0.01)
          .rotateZ(0.4 * side)
          .translate(0.024 * side, badgeY, badgeZ),
        nickel,
        0.19,
        brightwork,
      )
  }
  coat(new T.BoxGeometry(1.535, 0.058, 4.152).translate(0, skirt + 0.026, -0.024), rubber, 0.73, 0)
  return parts
}
