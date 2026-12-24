import * as T from 'three'
import { Fabric, V, tau, polar, enamel, graphite, metal } from './campus-kit.ts'

// Radial distance to the outside of a leg, transverse half spacing of
// the two beams and depth of the sections. See the King County slices
// in docs/asset-library/campus.md. The upper fork sits in lidar shadow.
const stations = [
  [0, 16.08, 2.85, 1.25],
  [60, 9.12, 2.15, 1.18],
  [88, 5.96, 1.84, 1.1],
  [94, 5.32, 1.77, 1.06],
  [99, 4.89, 1.72, 1.05],
  [103, 4.68, 1.68, 1.04],
  [107, 4.6, 1.66, 1.03],
  [111, 4.64, 1.69, 1.03],
  [115, 4.87, 1.81, 1.04],
  [119, 5.21, 2.04, 1.05],
  [123, 5.67, 2.39, 1.05],
  [128, 6.35, 2.86, 1.05],
  [149.72, 9.35, 4.92, 1.04],
]

function section(h: number) {
  let i = 1
  while (i < stations.length - 1 && stations[i][0] < h) i++
  const a = stations[i - 1],
    b = stations[i]
  const f = (h - a[0]) / (b[0] - a[0])
  return [1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * f)
}

const angles = [0, 1, 2].map((i) => (tau * i) / 3 - Math.PI / 6)

function leg(g: Fabric, a: number) {
  const at = (r: number, h: number, side: number) =>
    polar(a, r, h).add(polar(a + Math.PI / 2, side, 0))

  // Sweep the actual folded section rather than stacking short, overlapping
  // boxes. Faces meet continuously at the waist but have crisp flange edges.
  const profile = [
    [0, -0.57],
    [0, 0.57],
    [-0.085, 0.57],
    [-0.085, 0.41],
    [-0.92, 0.41],
    [-0.92, 0.57],
    [-1, 0.57],
    [-1, -0.57],
    [-0.92, -0.57],
    [-0.92, -0.41],
    [-0.085, -0.41],
    [-0.085, -0.57],
  ]
  for (const side of [-1, 1]) {
    for (let i = 0; i < profile.length; i++) {
      const p = profile[i],
        q = profile[(i + 1) % profile.length]
      g.skin(
        i === 3 || i === 9 ? 0xc8c8c0 : enamel,
        1,
        stations.length - 1,
        (u, v) => {
          const [h, outer, spread, depth] = stations[Math.round(v * (stations.length - 1))]
          const [x, z] = u ? q : p
          return at(outer + x * depth, h, side * spread + z)
        },
        'wash',
      )
    }
  }
  // A filleted V at each end of the waist joins the two webs.
  const arc = [0, 0.09, 0.24, 0.46, 0.72, 1.1, 1.75, 2.8, 4.4]
  const heights = [
    ...arc.map((t) => 86 + t),
    94,
    99,
    103,
    107,
    111,
    ...arc.map((t) => 116 - t).reverse(),
  ]
  const inner = (h: number) => {
    const t = Math.max(0, 1 - Math.min(h - 86, 116 - h) / 4.4)
    return (section(h)[1] - 0.37) * (1 - Math.sqrt(Math.max(0, 1 - t * t)))
  }
  for (const side of [-1, 1]) {
    const point = (v: number, u: number, back: boolean) => {
      const h = heights[Math.round(v * (heights.length - 1))]
      const [r, span, d] = section(h)
      return at(r - (back ? 0.91 * d : 0.05), h, side * (inner(h) * (1 - u) + (span - 0.37) * u))
    }
    for (const back of [false, true]) {
      g.skin(
        enamel,
        1,
        heights.length - 1,
        (u, v) => point(v, side > 0 !== back ? u : 1 - u, back),
        'wash',
      )
    }
    g.skin(
      0xd9dbd9,
      1,
      heights.length - 1,
      (u, v) => point(v, 0, side < 0 ? u === 1 : u === 0),
      'wash',
    )
  }

  for (const h of [10.3, 20.46, 30.62, 40.78, 50.94, 61.1, 71.26, 81.42]) {
    const [r, spread, d] = section(h)
    const p = at(r - d * 0.48, h, 0)
    g.box(enamel, p.x, p.y, p.z, 0.84, 0.91, spread * 2, 'wash', -a, 0, 0.114)
    for (const s of [-1, 1]) {
      const collar = at(r - 0.05, h, spread * s)
      g.box(0xc3c3bd, collar.x, h, collar.z, 0.2, 1.29, 1.17, 'wash', -a, 0, 0.114)
    }
  }
  // Triangular tie across all three supports at the 200 foot level.
  g.beam(
    0xd7d5ca,
    at(8.49, 61.1, 2.1),
    polar(a + tau / 3, 8.49, 61.1).add(polar(a + tau / 3 - Math.PI / 2, 2.1, 0)),
    1.02,
    'wash',
    1.03,
  )
}

export function frame(g: Fabric) {
  g.ring(0x343335, 76, 1.54, 1.54, 146, 'paint', 0, 0, 6)
  for (const a of angles) {
    leg(g, a)
    // A six-sided service shaft with alternating lattice faces and rails.
    const guide = (r: number, y: number, lateral: number) =>
      polar(a + Math.PI, r, y).add(polar(a + Math.PI / 2, lateral, 0))
    for (const s of [-1, 1]) {
      const post = polar(a + (s * Math.PI) / 6, 3.17, 76)
      g.box(0x8c877c, post.x, 76, post.z, 0.4, 147, 0.39, 'paint', -a)
      for (const [r, offset, d, w, c] of [
        [2.98, 1.45, 0.23, 0.24, 0xa29683],
        [3.21, 1.27, 0.28, 0.09, graphite],
        [3.34, 1.33, 0.083, 0.24, 0xbdaf98],
        [2.93, 0.89, 0.07, 0.06, metal],
      ]) {
        const p = guide(r, 76, s * offset)
        g.box(c, p.x, 76, p.z, d, 146, w, 'alloy', -a)
      }
      for (let k = 0; k < 37; k++) {
        const h = 5 + k * 3.9
        g.beam(
          0x928e87,
          polar(a + (s * Math.PI) / 6, 3.08, h),
          polar(a - (s * Math.PI) / 6, 3.08, h + 3.9),
          0.16,
          'paint',
          0.132,
        )
      }
    }
    for (let k = 0; k < 37; k++) {
      const h = 5 + k * 3.9
      const p = guide(2.72, h, 0),
        tie = polar(a, 2.76, h)
      g.box(0x807a71, p.x, h, p.z, 0.29, 0.28, 3.22, 'paint', -a)
      g.box(0xada797, tie.x, h, tie.z, 0.21, 0.17, 3.13, 'paint', -a)
    }
  }
}

// Travel distance is measured to the midpoint of a double-deck Skyliner.
// A four-second acceleration ramp eases into cruise in both directions.
export function liftHeight(seconds: number) {
  const half = 52,
    ramp = 4,
    travel = 134
  const t = half - Math.abs((((seconds % (half * 2)) + half * 2) % (half * 2)) - half)
  const u = Math.min(38, Math.max(0, t - 7))
  const accel = (s: number) => (s * s) / (2 * ramp)
  return 10.2 + (travel / 34) * (u < ramp ? accel(u) : u > 34 ? 34 - accel(38 - u) : u - ramp / 2)
}

export function lifts(parent: T.Group) {
  const model = new Fabric(new T.Group())
  const cap = 0xd4b174
  // Chamfered plan with a glazed bay on three sides and warm metal skirts.
  const outline = [
    [-1.18, -1.26],
    [0.53, -1.26],
    [1.12, -0.77],
    [1.12, 0.77],
    [0.53, 1.26],
    [-1.18, 1.26],
  ]
  for (const dy of [-2.13, 2.13]) {
    for (const [lo, hi, scale, c, finish] of [
      [-1.89, -1.24, 1.02, cap, 'paint'],
      [-1.24, 1.14, 0.99, 0x345369, 'alloy'],
      [1.14, 1.75, 1.02, cap, 'paint'],
    ] as const) {
      const shape = new T.Shape(outline.map(([x, z]) => new T.Vector2(x * scale, -z * scale)))
      const cab = new T.ExtrudeGeometry(shape, { depth: hi - lo, bevelEnabled: false })
      cab.rotateX(-Math.PI / 2)
      model.place(cab, c, V(0, dy + lo, 0), finish)
    }
    for (const [x, z] of outline) model.box(0xa4967a, x, dy, z, 0.065, 2.54, 0.072, 'alloy')
    model.box(0x373b40, -1.13, dy, 0, 0.37, 4.28, 2.1)
    for (const s of [-1, 1]) model.box(0xffdda2, 1.126, dy - 1.27, s * 0.37, 0.01, 0.041, 0.61)
  }
  const source = model.finish()
  const phases = [27, 17, 56]
  const cars = angles.map((a, i) => {
    const car = source.clone()
    car.name = 'Space Needle lift ' + (i + 1)
    car.position.copy(polar(a + Math.PI, 4.58, 0))
    car.rotation.y = -a - Math.PI
    for (const mesh of car.children) {
      // Moving cars aren't part of the static collision or shadow atlases.
      mesh.userData.campusSolid = false
      mesh.castShadow = false
      mesh.userData.movingLift = true
    }
    parent.add(car)
    return car
  })
  const update = (t: number) =>
    cars.forEach((car, i) => {
      car.position.y = liftHeight(t + phases[i])
    })
  update(0)
  return update
}
