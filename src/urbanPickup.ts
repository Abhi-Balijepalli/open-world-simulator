import * as T from 'three'
import { dark, ivory, steel, type StreetKit } from './urbanKit'

export const workGreen = 0x047763,
  reflector = 0xfbc444
const amber = 0xff9413,
  rubber = 0x171d22,
  liner = 0x333d43,
  orange = 0xf15118
const barY = 1.804

// An original tree and two waves on the door. Project each vertex onto
// the pressed panel, so the emblem stays flush from either sidewalk.
export function doorSeal(c: StreetKit, side: number, surface: (y: number, z: number) => number) {
  const decal = (g: T.BufferGeometry, color: number, lift: number) => {
    g.rotateY(side * Math.PI * 0.5).translate(0, 0.562, -0.551)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setX(i, surface(p.getY(i), p.getZ(i)) + side * lift)
    g.computeVertexNormals()
    c.add(g, color, 0, 0, 0, 1, 1, 1, 0.46)
  }
  decal(new T.CircleGeometry(0.136, 24), workGreen, 0.006)
  const icon = new T.Shape()
  icon.moveTo(0, 0.117)
  for (const [x, y] of [
    [0.047, 0.058],
    [0.025, 0.058],
    [0.072, 0.009],
    [0.044, 0.009],
    [0.086, -0.032],
    [-0.086, -0.032],
    [-0.044, 0.009],
    [-0.072, 0.009],
    [-0.025, 0.058],
    [-0.047, 0.058],
  ])
    icon.lineTo(x, y)
  decal(new T.ShapeGeometry(icon), ivory, 0.009)
  for (const j of [0, 1]) {
    const wave = new T.Shape()
    const y = -0.055 - 0.034 * j,
      l = 0.094 - 0.026 * j
    wave.moveTo(-l, y)
    wave.bezierCurveTo(-0.028, y + 0.025, 0.028, y - 0.025, l, y)
    wave.lineTo(l, y - 0.016)
    wave.bezierCurveTo(0.028, y - 0.041, -0.028, y + 0.009, -l, y - 0.016)
    decal(new T.ShapeGeometry(wave, 6), ivory, 0.009)
  }
}

// The sides of each load draw in towards a gathered neck. Alternating
// folds converge on the knot without opening a gap at the radial seam.
function sack(c: StreetKit, x: number, z: number, size: number, turn: number, tone: number) {
  const segments = 14
  const bag = new T.LatheGeometry(
    [
      [0.153, 0.002],
      [0.213, 0.047],
      [0.243, 0.211],
      [0.229, 0.325],
      [0.202, 0.428],
      [0.129, 0.495],
      [0.034, 0.557],
      [0.025, 0.591],
      [0.075, 0.65],
      [0.009, 0.623],
    ].map(([r, y]) => new T.Vector2(r, y)),
    segments,
  )
  const p = bag.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i),
      a = Math.atan2(p.getX(i), p.getZ(i))
    const r = 1 + 0.066 * Math.sin(3 * a - 5 * y) + (0.04 + 0.077 * y) * Math.cos(6 * a + 3 * y)
    p.setXYZ(
      i,
      p.getX(i) * r + 0.123 * y * y,
      y + Math.sin(5 * a) * y * y * 0.03,
      p.getZ(i) * r * 0.93,
    )
  }
  bag.computeVertexNormals()
  c.add(bag, tone, x, 0.688, z, size, size, size, 0.68, 0, 0, turn)
  c.pole(
    reflector,
    x + 0.041 * size * Math.cos(turn),
    0.688 + 0.574 * size,
    z - 0.041 * size * Math.sin(turn),
    0.076 * size,
    0.023,
  )
}

// Keep the load, rails and lamps part of the merged chassis. A single
// truck transform drives all of them through steering, grade and braking.
export function pickupBed(c: StreetKit, parked: boolean) {
  const rear = parked ? 0 : 2
  const marker = parked ? 0 : 1
  c.box(liner, 0, 0.649, 1.286, 1.465, 0.064, 1.425, 0.82)
  for (let i = -6; i <= 6; i++) c.box(dark, i * 0.103, 0.685, 1.276, 0.042, 0.01, 1.388, 0.81)
  c.box(dark, 0, 0.899, 0.593, 1.563, 0.495, 0.045, 0.73)
  c.box(dark, 0, 0.899, 1.997, 1.506, 0.495, 0.065, 0.73)
  c.box(rubber, 0, 1.153, 2.043, 1.549, 0.036, 0.156)
  for (const s of [-1, 1]) {
    c.box(liner, 0.736 * s, 0.888, 1.29, 0.036, 0.501, 1.438, 0.75)
    c.box(dark, 0.628 * s, 0.746, 1.349, 0.185, 0.131, 0.681, 0.72)
    for (const z of [0.718, 1.873]) c.box(steel, 0.783 * s, 1.177, z, 0.061, 0.013, 0.086, 0.39)
    // The upper red segment coincides with the braking overlay. The
    // outboard lens is centred on the shared rear flare at x = ±0.674.
    c.box(rubber, 0.657 * s, 0.803, 2.095, 0.307, 0.418, 0.188, 0.43)
    c.box(0x981914, 0.657 * s, 0.805, 2.188, 0.269, 0.383, 0.017, 0.25)
    c.box(0xfd2818, 0.666 * s, 0.779, 2.197, 0.247, 0.142, 0.01, 0.21, rear)
    c.box(ivory, 0.674 * s, 0.873, 2.198, 0.211, 0.049, 0.01, 0.28)
    c.box(0xe41d12, 0.674 * s, 0.938, 2.197, 0.215, 0.047, 0.01, 0.23, rear)
    c.box(steel, 0.658 * s, 0.564, 2.152, 0.263, 0.048, 0.091, 0.31, -3)
    c.box(rubber, 0.678 * s, 0.26, 1.822, 0.269, 0.295, 0.034, 0.81)
    c.box(0xc52119, 0.813 * s, 0.791, 2.113, 0.012, 0.177, 0.128, 0.23, rear)
  }

  // Bolt a low cross-bed locker directly behind the single cab. Two
  // retainers wrap under its front flange to secure a long litter grabber.
  c.box(steel, 0, 1.081, 0.767, 1.416, 0.303, 0.278, 0.35)
  c.box(rubber, 0, 1.215, 0.767, 1.431, 0.022, 0.289)
  c.box(0xc1c8cc, 0, 1.244, 0.767, 1.447, 0.043, 0.298, 0.346, -3)
  c.pole(0xe2b239, 0, 1.288, 0.756, 0.04, 1.308, 'x')
  c.pole(rubber, -0.565, 1.288, 0.756, 0.052, 0.211, 'x')
  for (const s of [-1, 1]) {
    c.box(steel, 0.664 * s, 0.807, 0.772, 0.085, 0.255, 0.217, 0.54)
    c.box(rubber, 0.445 * s, 1.223, 0.915, 0.056, 0.181, 0.018)
    c.box(rubber, 0.445 * s, 1.254, 0.614, 0.056, 0.139, 0.018)
    c.box(rubber, 0.445 * s, 1.317, 0.769, 0.056, 0.017, 0.305)
    c.box(steel, 0.445 * s, 1.182, 0.931, 0.078, 0.052, 0.021, 0.297, -3)
  }
  c.box(rubber, 0.572, 1.301, 0.756, 0.158, 0.035, 0.044, 0.6, 0, 0, 0.44)
  c.box(rubber, 0.572, 1.301, 0.756, 0.158, 0.035, 0.044, 0.6, 0, 0, -0.44)

  sack(c, -0.253, 1.221, 1.075, -0.46, 0x252c32)
  sack(c, 0.259, 1.211, 0.942, 0.92, 0x36403c)
  sack(c, 0.021, 1.688, 1.149, 1.32, 0x222732)
  // A weighted cone nested behind the wheel housing.
  c.box(rubber, -0.485, 0.708, 1.801, 0.338, 0.044, 0.317)
  c.add(new T.CylinderGeometry(0.032, 0.134, 0.596, 10), orange, -0.485, 1.028, 1.801)
  c.add(new T.CylinderGeometry(0.057, 0.078, 0.112, 10), ivory, -0.485, 1.133, 1.801)
  c.pole(rubber, -0.485, 1.326, 1.801, 0.04, 0.006)

  // Raised third stop light and a low-profile amber work bar.
  c.box(dark, 0, 1.631, 0.346, 0.457, 0.065, 0.057)
  c.box(0xe62917, 0, 1.631, 0.379, 0.356, 0.036, 0.016, 0.21, rear)
  c.box(dark, 0, 1.755, -0.07, 1.053, 0.048, 0.206)
  c.box(amber, 0, barY, -0.07, 1.057, 0.058, 0.187, 0.225, marker)
  c.box(rubber, 0, 1.84, -0.07, 1.017, 0.014, 0.157)
  for (let i = -2; i <= 2; i++) c.box(steel, i * 0.194, barY, -0.07, 0.009, 0.06, 0.19, 0.28, -3)
}

// Reduce lamps and the side stripe to six quads beyond the detail range.
// Keep the short cab and an open central trough at the same world heights.
export function distantPickup(
  c: StreetKit,
  sections: (points: number[][]) => T.BufferGeometry,
  color: number,
  parked: boolean,
) {
  c.add(
    sections([
      [-2.205, 0.219, 0.827, 0.769, 0.732],
      [-1.76, 0.212, 0.907, 0.898, 0.834],
      [0.54, 0.219, 1.038, 0.916, 0.84],
      [0.573, 0.219, 0.66, 0.909, 0.867],
      [2.18, 0.249, 0.66, 0.82, 0.778],
    ]),
    color,
    0,
    0,
    0,
    1,
    1,
    1,
    0.236,
    -1,
  )
  c.add(
    sections([
      [-1.24, 0.909, 0.995, 0.816, 0.771],
      [-0.59, 0.946, 1.634, 0.81, 0.701],
      [0.302, 0.943, 1.655, 0.811, 0.691],
      [0.471, 0.946, 1.048, 0.81, 0.753],
    ]),
    0x243746,
    0,
    0,
    0,
    1,
    1,
    1,
    0.12,
    -2,
  )
  c.box(color, 0, 1.665, -0.145, 1.343, 0.073, 0.958, 0.258, -1)
  c.box(amber, 0, 1.768, -0.07, 1.051, 0.151, 0.182, 0.245, parked ? 0 : 1)
  c.box(color, 0, 0.892, 2.102, 1.548, 0.544, 0.158, 0.263, -1)
  c.box(steel, 0, 1.075, 0.763, 1.422, 0.363, 0.29, 0.4)
  c.add(new T.CylinderGeometry(0.093, 0.397, 0.67, 4), dark, 0, 1, 1.401, 1.36, 1, 1, 0.7)
  const quad = new T.PlaneGeometry(1, 1)
  for (const s of [-1, 1]) {
    c.box(color, 0.811 * s, 0.883, 1.358, 0.191, 0.561, 1.649, 0.264, -1)
    c.add(quad, workGreen, 0.918 * s, 0.819, 0.451, 2.64, 0.091, 1, 0.39, 0, 0, s * Math.PI * 0.5)
    c.add(quad, ivory, 0.593 * s, 0.606, -2.21, 0.38, 0.057, 1, 0.17, parked ? 0 : 1, 0, Math.PI)
    c.add(quad, 0xd3261e, 0.664 * s, 0.786, 2.187, 0.227, 0.242, 1, 0.238, parked ? 0 : 2)
  }
  return c
}
