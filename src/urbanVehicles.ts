import * as T from 'three'
import { pavementHeight } from './urbanSurface'
import type { StreetEmitter } from './streetParticles'
import type { Frame } from './urbanKit'
import { dark, Fleet, ivory, steel, StreetKit } from './urbanKit'
import { pickupBed, distantPickup, doorSeal, workGreen, reflector } from './urbanPickup'

type V = [number, number, number]
const black = 0x111417
const alloy = 0xb3bcc7
const glass = 0x243746
const focal = -1.397,
  rear = 1.351
const axle = 0.339
const radius = 0.385
const paintID = -1,
  windowID = -2,
  chromeID = -3
const blend = (a: number, b: number, t: number) => a + (b - a) * t

// Each row joins the same landmarks of the next section. Normals remain
// smooth inside the patch. Separate patches preserve shut lines and creases.
function skin(rows: V[][], back = false) {
  // Reuse collapsed endpoints at patch corners. Emitting the whole quad
  // there creates a zero-area face and a normal with no valid direction.
  const xyz: number[] = [],
    idx: number[] = [],
    grid: number[] = []
  const n = rows[0].length
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i < n; i++) {
      const p = rows[j][i]
      const same = (q: V) => p[0] === q[0] && p[1] === q[1] && p[2] === q[2]
      const k = grid.length
      if (i && same(rows[j][i - 1])) grid.push(grid[k - 1])
      else if (j && same(rows[j - 1][i])) grid.push(grid[k - n])
      else {
        grid.push(xyz.length / 3)
        xyz.push(...p)
      }
      if (!i || !j) continue
      const a = grid[k - n - 1],
        b = grid[k - n],
        c = grid[k - 1],
        d = grid[k]
      if (a !== b && a !== c) back ? idx.push(a, c, b) : idx.push(a, b, c)
      if (d !== b && d !== c) back ? idx.push(b, c, d) : idx.push(b, d, c)
    }
  const g = new T.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((xyz.length / 3) * 2), 2))
  g.computeVertexNormals()
  return g
}
function sample(count: number, fn: (t: number) => V) {
  return Array.from({ length: count + 1 }, (_, i) => fn(i / count))
}
function rows(count: number, fn: (t: number) => V[]) {
  return Array.from({ length: count + 1 }, (_, i) => fn(i / count))
}

// Beyond the near range preserve matching sill, roof and window outlines.
// Wheel and light centers are shared so detail switches do not move them.
type Variant = 'stock' | 'tinted' | 'pickup'
function distantCar(color: number, utility: boolean, parked: boolean, variant: Variant) {
  const kit = new StreetKit(variant === 'tinted' ? color : undefined)
  const w = utility ? 0.115 : 0,
    h = utility ? 1.71 : 1.435
  const sections = (pts: number[][]) => {
    const shape = pts.map(([z, bottom, top, width, rail]): V[] => [
      [width, bottom, z],
      [width, (bottom + top) * 0.5, z],
      [rail, top, z],
      [0, top + 0.018, z],
      [-rail, top, z],
      [-width, (bottom + top) * 0.5, z],
      [-width, bottom, z],
      [width, bottom, z],
    ])
    const g = skin(shape)
    const index = Array.from(g.index!.array),
      last = (shape.length - 1) * 8
    for (let i = 1; i < 6; i++) index.push(0, i + 1, i, last, last + i, last + i + 1)
    g.setIndex(index)
    g.computeVertexNormals()
    return g
  }
  if (variant === 'pickup') return distantPickup(kit, sections, color, parked)
  kit.add(
    sections([
      [-2.205, 0.219, 0.714 + w, 0.769, 0.732],
      [-1.86, 0.212, 0.79 + w, 0.89, 0.828],
      [-1.14, 0.186, 0.86 + w, 0.916, 0.841],
      [0.34, 0.183, 0.909 + w, 0.914, 0.852],
      [1.84, 0.204, 0.96 + w, 0.9, 0.831],
      [2.18, 0.257, 0.966 + w, 0.779, 0.743],
    ]),
    color,
    0,
    0,
    0,
    1,
    1,
    1,
    0.236,
    paintID,
  )
  kit.add(
    sections([
      [-1.17, 0.805 + w, 0.877 + w, 0.817, 0.772],
      [utility ? -0.58 : -0.31, 0.818 + w, h - 0.056, 0.815, 0.682],
      [utility ? 1.34 : 0.704, 0.84 + w, h - 0.023, 0.813, 0.685],
      [utility ? 1.933 : 1.795, 0.91 + w, 1.004 + w, 0.814, 0.756],
    ]),
    glass,
    0,
    0,
    0,
    1,
    1,
    1,
    0.12,
    windowID,
  )
  kit.box(
    color,
    0,
    h - 0.027,
    utility ? 0.436 : 0.281,
    1.316,
    0.051,
    utility ? 2.09 : 1.16,
    0.258,
    paintID,
  )
  for (const s of [-1, 1]) {
    kit.box(black, 0.812 * s, (h + 0.884 + w) / 2, 0.18, 0.032, h - 0.88 - w, 0.096)
    kit.box(ivory, 0.562 * s, 0.596, -2.207, 0.398, 0.065, 0.028, 0.183, parked ? 0 : 1)
    kit.box(0xb8281c, 0.561 * s, 0.74, 2.182, 0.397, 0.069, 0.024, 0.21, parked ? 0 : 2)
  }
  return kit
}

// The shell is open at each wheel. A separate, rolled fender follows the
// actual wheel opening. Sportback and utility variants share axle hardpoints.
export function automobile(
  color: number,
  utility: boolean,
  parked: boolean,
  variant: Variant = 'stock',
) {
  const pickup = variant === 'pickup'
  const c = new StreetKit(variant === 'tinted' ? color : undefined)
  const lens = new T.SphereGeometry(0.5, 8, 5)
  const oval = (
    tint: number,
    x: number,
    y: number,
    z: number,
    width: number,
    h: number,
    d: number,
    roughness: number,
    finish = 0,
  ) => c.add(lens, tint, x, y, z, width, h, d, roughness, finish)
  const base = utility ? 0.244 : 0.177,
    roof = utility ? 1.707 : 1.434
  const front = -2.147,
    tail = 2.012
  const gap = utility ? 0.111 : 0
  const hull = (mesh: T.BufferGeometry, shade = color, rough = 0.218, id = paintID) =>
    c.add(mesh, shade, 0, 0, 0, 1, 1, 1, rough, id)
  const width = (z: number) =>
    0.914 -
    0.023 * Math.cos(((z + 0.025) * Math.PI) / 1.383) -
    0.155 * Math.max(0, Math.abs(z) - 1.743) ** 1.64 * 3
  const waist = (z: number) =>
    0.885 +
    0.043 * z +
    gap -
    0.129 * Math.max(0, -z - 1.46) ** 1.62 +
    0.054 * Math.exp(-((z - 1.49) ** 2) / 0.21) -
    0.043 * Math.max(0, z - 1.66) ** 1.2
  const edge = (z: number) => (pickup && z >= 0.58 ? 1.137 : waist(z) - 0.021)
  const taper = (z: number) => 0.032 * Math.max(0, Math.abs(z) - 1.4)
  const shoulder = (z: number) => width(z) - 0.057 - taper(z)
  function heightArch(z: number) {
    const distance = Math.min(Math.abs(z - focal), Math.abs(z - rear))
    return distance < radius ? axle + Math.sqrt(radius ** 2 - distance ** 2) : 0
  }
  const stations = [front, -2.116, -2.044, -1.95, -1.865]
  for (const center of [focal, rear]) {
    stations.push(center - radius - 0.012)
    for (let i = 0; i <= 12; i++) stations.push(center - radius * Math.cos((i * Math.PI) / 12))
    stations.push(center + radius + 0.012)
    if (center === focal) stations.push(-0.822, -0.492, -0.203, 0.088, 0.32, 0.58, 0.841)
  }
  stations.push(1.81, 1.868, 1.926, 1.981, tail)
  const wheelLine = (z: number) => width(z) + 0.024
  for (const side of [-1, 1]) {
    const panel = (z: number): V[] => {
      const lower = Math.max(heightArch(z), base)
      const top = edge(z),
        w = width(z),
        arch = lower > base
      const x = (off: number) => side * (w + off)
      return [
        [x(arch ? 0.021 : -0.054), lower, z],
        [x(arch ? 0.022 : -0.017), blend(lower, top, 0.083), z],
        [x(arch ? 0.019 : -0.009), blend(lower, top, 0.21), z],
        [x(0.007), blend(lower, top, 0.68), z],
        [x(0.002), blend(lower, top, 0.874), z],
        [x(-0.009), blend(lower, top, 0.955), z],
        [side * shoulder(z), top, z],
      ]
    }
    hull(skin(stations.map(panel), side < 0))
    // Body roll under the side sill, a dark rocker and separate hub recess.
    c.box(utility ? dark : color, 0.884 * side, base + 0.024, 0, 0.073, 0.077, 1.918, 0.292)
    c.box(black, 0.841 * side, base - 0.013, 0, 0.118, 0.052, 1.905)
    c.box(alloy, 0.925 * side, base + 0.041, 0, 0.009, 0.014, 1.836, 0.21, chromeID)
    for (const center of [focal, rear]) {
      const arc = rows(16, (u) => {
        const a = Math.PI * u
        const point = (r: number, depth: number): V => {
          const z = center - r * Math.cos(a)
          return [side * (wheelLine(z) + depth), axle + r * Math.sin(a), z]
        }
        return [
          point(radius, -0.242),
          point(radius, 0.001),
          point(radius + 0.022, 0.004),
          point(radius + 0.045, -0.009),
        ]
      })
      hull(
        skin(arc, side < 0),
        utility ? 0x262931 : color,
        utility ? 0.58 : 0.256,
        utility ? 0 : paintID,
      )
      c.pole(black, 0.723 * side, axle, center, pickup ? 0.668 : 0.758, 0.08, 'x')
    }
    for (const z of pickup ? [-0.958, 0.395, 0.58] : [-0.958, 0.17, 1.19]) {
      const seam: V[][] = rows(6, (u) => {
        const pos = z - (z > 1 ? 0.19 : 0.031) * (1 - u)
        const x = width(pos) + 0.009
        const y = blend(z > 1 ? 0.681 : base + 0.081, edge(pos) - 0.017, u)
        return [
          [side * x, y, pos],
          [side * x, y, pos + 0.011],
        ]
      })
      hull(skin(seam, side > 0), black, 0.512, 0)
    }
    for (const z of pickup ? [0.19] : [0.005, 0.914]) {
      const y = waist(z) - 0.126
      oval(dark, (width(z) + 0.009) * side, y, z, 0.016, 0.046, 0.198, 0.44)
      oval(alloy, (width(z) + 0.02) * side, y + 0.005, z, 0.026, 0.022, 0.149, 0.196, chromeID)
    }
    if (pickup) {
      // Follow the fender stampings exactly, including the turn above the rear tire.
      const skinX = (y: number, z: number) => {
        const shape = panel(z)
        const j = shape.findIndex((q) => q[1] >= y)
        const a = shape[j - 1],
          b = shape[j]
        return blend(a[0], b[0], (y - a[1]) / (b[1] - a[1]))
      }
      doorSeal(c, side, skinX)
      const tape = (from: number, to: number, low: number, high: number, tint: number) => {
        const strip = [from, ...stations.filter((z) => z > from && z < to), to].map((z) => {
          return [low, high].map((y): V => [skinX(y, z) + side * 0.006, y, z])
        })
        hull(skin(strip, side < 0), tint, 0.39, 0)
      }
      for (const [a, b] of [
        [-0.95, 0.355],
        [0.6, 1.926],
      ]) {
        tape(a, b, 0.789, 0.849, workGreen)
        tape(a, b, 0.759, 0.779, reflector)
      }
      // Bed rails meet the folded outer skin at the shoulder. The centre
      // stays open down to the moulded liner and exposed wheel housings.
      const rails = stations
        .filter((z) => z >= 0.58)
        .map((z): V[] => [
          [side * shoulder(z), edge(z), z],
          [side * (shoulder(z) + 0.018), 1.156, z],
          [side * (shoulder(z) + 0.01), 1.171, z],
          [side * 0.713, 1.171, z],
          [side * 0.713, 1.12, z],
        ])
      hull(skin(rails, side < 0), dark, 0.59, 0)
    } else
      hull(
        skin(
          rows(17, (t) => {
            const z = blend(-0.969, 1.794, t)
            const y = waist(z) - 0.083 + 0.016 * t
            return [
              [side * (width(z) + 0.006), y, z],
              [side * (width(z) + 0.01), y + 0.013, z],
            ]
          }),
          side < 0,
        ),
        color,
        0.147,
        paintID,
      )
    c.box(
      black,
      0.897 * side,
      waist(-0.824) + 0.052,
      -0.824,
      0.128,
      0.041,
      0.071,
      0.29,
      0,
      0,
      0,
      side * 0.136,
    )
    oval(color, 1.01 * side, waist(-0.824) + 0.104, -0.796, 0.263, 0.142, 0.177, 0.24, paintID)
    oval(black, 1.012 * side, waist(-0.824) + 0.103, -0.741, 0.236, 0.138, 0.096, 0.276)
    c.box(0xffc987, 1.104 * side, waist(-0.824) + 0.083, -0.853, 0.068, 0.013, 0.026, 0.19)
    oval(steel, 1.013 * side, waist(-0.824) + 0.104, -0.701, 0.195, 0.109, 0.022, 0.093, chromeID)
  }
  // Hood and boot crowns, including longitudinal press lines above the lamps.
  const bonnet = (z: number, t: number): V => [
    t * shoulder(z),
    edge(z) + (0.051 + 0.017 * Math.exp(-100 * (Math.abs(t) - 0.73) ** 2)) * (1 - t * t),
    z,
  ]
  hull(
    skin(
      stations
        .filter((z) => !pickup || z <= 0.58)
        .map((z) => sample(12, (t) => bonnet(z, 2 * t - 1))),
      true,
    ),
  )
  for (const sign of [-1, 1]) {
    const z = sign < 0 ? front : tail
    // A low painted valance rises to a recessed license pocket, then
    // folds back below the light housings. The outer boundary matches each
    // corresponding side-panel vertex, including the rolled lower sill.
    const profile = [
      [0, -0.054, 2.075],
      [0.083, -0.017, 2.164],
      [0.16, -0.012, 2.19],
      [0.21, -0.009, 2.234],
      [0.253, -0.007, 2.246],
      [0.297, -0.006, 2.226],
      [0.337, -0.004, 2.172],
      [0.39, -0.003, 2.164],
      [0.55, 0.002, 2.174],
      [0.607, 0.005, 2.192],
      [0.632, 0.006, 2.211],
      [0.68, 0.007, 2.197],
      [0.75, 0.005, 2.201],
      [0.837, 0.003, 2.19],
      [0.874, 0.002, 2.201],
      [0.955, -0.009, 2.163],
      [1, shoulder(z) - width(z), utility ? 2.116 : 2.148],
    ]
    const face = (x: number, h: number, lift = 0): V => {
      const y = blend(base, edge(z) + (pickup && sign > 0 ? 0 : 0.051 * (1 - x * x)), h)

      const k = profile.findIndex(([v]) => v >= h)
      const [low, w0, d0] = profile[Math.max(0, k - 1)],
        [high, w1, d1] = profile[k]
      const t = k ? (h - low) / (high - low) : 0
      const depth = blend(d0, d1, t)
      const side = width(z) + blend(w0, w1, t)
      const round = 1 - 0.32 * x * x - 0.68 * x ** 6
      if (sign < 0) {
        const prow =
          0.071 + 0.051 * Math.sin(Math.PI * h) - 0.045 * Math.exp(-((h - 0.44) ** 2) / 0.016)
        return [side * x, y, z - round * prow - lift]
      }
      const pocket =
        0.051 *
        Math.max(
          0,
          Math.min(1, (0.462 - Math.abs(x)) / 0.18, (h - 0.305) / 0.09, (0.627 - h) / 0.092),
        )
      const flare = utility ? 0.018 * Math.sin(Math.PI * h) : 0
      return [side * x, y, z + round * (depth - z + flare - pocket) + lift]
    }
    hull(
      skin(
        sign < 0
          ? profile.map(([h]) => sample(12, (v) => face(2 * v - 1, h)))
          : profile.map(([h]) => sample(20, (v) => face(2 * v - 1, h))),
        sign < 0,
      ),
    )
    // Join the rolled edge of the grille to the press line and fill
    // the narrow corner between each lamp and the wheel arch.
    if (!pickup || sign < 0)
      hull(
        skin(
          [sample(12, (t) => bonnet(z, 2 * t - 1)), sample(12, (t) => face(2 * t - 1, 1))],
          sign > 0,
        ),
      )
    const feature = (
      left: number,
      right: number,
      low: number,
      high: number,
      mat: number,
      shine: number,
      mode: number,
      depth: number,
    ) => {
      hull(
        skin(
          rows(high - low > 0.13 ? 5 : 1, (h) =>
            sample(10, (t) => face(blend(left, right, t), blend(low, high, h), depth)),
          ),
          sign < 0,
        ),
        mat,
        shine,
        mode,
      )
    }
    feature(-1, 1, 0.009, 0.166, black, 0.57, 0, 0.013)
    feature(-0.86, 0.86, 0.112, 0.144, alloy, 0.24, chromeID, 0.023)
    if (sign === -1) {
      feature(-0.691, 0.691, 0.146, utility ? 0.62 : 0.429, black, 0.41, 0, 0.012)
      for (let j = 0; j < (utility ? 5 : 3); j++)
        feature(-0.611, 0.611, 0.18 + 0.07 * j, 0.195 + 0.07 * j, steel, 0.25, chromeID, 0.019)
      if (!utility) feature(-0.83, 0.83, 0.717, 0.739, ivory, 0.182, parked ? 0 : 1, 0.017)
      else {
        feature(-0.455, 0.455, 0.704, 0.827, black, 0.211, 0, 0.012)
        for (const y of [0.729, 0.79])
          feature(-0.456, 0.456, y, y + 0.012, steel, 0.195, chromeID, 0.019)
      }
      oval(alloy, ...face(0, 0.756, 0.032), 0.103, 0.077, 0.025, 0.175, chromeID)
      oval(black, ...face(0, 0.756, 0.045), 0.072, 0.05, 0.018, 0.163)
    } else {
      feature(-0.294, 0.294, 0.377, 0.55, 0x242532, 0.27, 0, 0.019)
      feature(-0.34, 0.34, 0.595, 0.616, alloy, 0.204, chromeID, 0.014)
      feature(-0.736, 0.736, 0.318, 0.33, black, 0.37, 0, 0.012)
      feature(
        -0.88,
        0.88,
        0.243,
        0.263,
        utility ? 0x252a31 : color,
        0.274,
        utility ? 0 : paintID,
        0.018,
      )
      if (pickup) {
        feature(-0.59, 0.59, 0.62, 0.724, workGreen, 0.42, 0, 0.018)
        feature(-0.59, 0.59, 0.737, 0.766, reflector, 0.37, 0, 0.015)
        feature(-0.186, 0.186, 0.802, 0.919, black, 0.56, 0, 0.012)
        feature(-0.15, 0.15, 0.871, 0.912, steel, 0.28, chromeID, 0.022)
      } else {
        const mark = face(0, 0.771, 0.025)
        oval(alloy, ...mark, 0.094, 0.071, 0.027, 0.176, chromeID)
        oval(0x192731, 0, mark[1], mark[2] + 0.013, 0.066, 0.05, 0.021, 0.216)
        // Wrap the whole lamp housing around the quarter. The SUV carries
        // an upright outer return, the saloon a tapering twin ribbon.
        const lamp = (
          s: number,
          a: number,
          b: number,
          lo: number,
          hi: number,
          depth: number,
          tint: number,
          mode: number,
        ) => {
          const line = rows(2, (u) =>
            sample(11, (v) => {
              const t = blend(a, b, v)
              const kick = utility ? 0.032 * t + 0.037 * t * t : 0.119 * t - 0.018 * t * t
              const y = blend(lo, hi, u) + kick
              const x = s * (0.165 + 0.835 * Math.min(1, t))
              if (t <= 1) return face(x, y, depth)
              const z = tail + depth - (t - 1) * 1.1
              return [s * (width(z) + 0.011 + depth * 0.28), blend(base, edge(z), y), z]
            }),
          )
          hull(skin(line, s < 0), tint, 0.185, mode)
        }
        for (const s of [-1, 1]) {
          const stop = parked ? 0 : 2
          lamp(s, 0.01, 1.143, 0.663, 0.832, 0.018, 0x251a22, 0)
          lamp(s, 0.043, 1.125, 0.683, 0.814, 0.027, 0xba151b, 0)
          lamp(s, 0.063, 1.12, 0.768, 0.805, 0.041, 0xff3626, stop)
          lamp(s, utility ? 0.52 : 0.147, 1.098, 0.695, 0.724, 0.042, 0xe9251d, stop)
          lamp(s, 0.216, 0.4, 0.732, 0.753, 0.041, ivory, 0)
          if (utility) {
            lamp(s, 0.836, 0.965, 0.573, 0.697, 0.017, 0x24191f, 0)
            lamp(s, 0.858, 0.941, 0.593, 0.775, 0.029, 0xee2e21, stop)
          } else lamp(s, 0.863, 0.943, 0.699, 0.793, 0.046, 0xf02318, stop)
          feature(
            s > 0 ? 0.695 : -0.881,
            s > 0 ? 0.881 : -0.695,
            0.195,
            0.225,
            0xd52019,
            0.25,
            0,
            0.018,
          )
          for (const x of [0.36, 0.435]) {
            const q = face(s * x, 0.27, 0.019)
            c.box(black, ...q, 0.013, 0.014, 0.014)
          }
          // Hatch gap follows the compound curvature above the bumper.
          hull(
            skin(
              profile
                .slice(6)
                .map(([h]) =>
                  sample(1, (v) => face(s * (0.728 - 0.103 * (h - 0.32) + 0.008 * v), h, 0.012)),
                ),
              s < 0,
            ),
            black,
            0.398,
            0,
          )
        }
      }
    }
    for (const side of [-1, 1]) {
      const start = side < 0 ? -0.996 : 0.496,
        end = side < 0 ? -0.496 : 0.996
      if (sign < 0) {
        feature(start, end, 0.656, 0.838, black, 0.229, 0, 0.019)
        const tint = 0xf1faff
        feature(
          side > 0 ? 0.91 : -0.987,
          side > 0 ? 0.987 : -0.91,
          0.693,
          0.792,
          0xff9d41,
          0.223,
          parked ? 0 : 1,
          0.043,
        )
        for (const y of [0.694, 0.781])
          feature(start, end, y, y + 0.041, tint, 0.14, parked ? 0 : 1, 0.028)
        // The projector and the running-light sprite in headlights.ts
        // are concentric at driver eye level.
        oval(0xe8f3ff, 0.593 * side, 0.606, -2.214, 0.152, 0.062, 0.032, 0.154, parked ? 0 : 1)
        feature(start + 0.011, end - 0.018, 0.23, 0.54, dark, 0.46, 0, 0.013)
        const q = face(side * 0.789, 0.419, 0.042)
        oval(0xffebb9, ...q, 0.085, 0.089, 0.03, 0.23, parked ? 0 : 1)
      } else if (!pickup) {
        const q = face(side * 0.667, 0.087, 0.052)
        oval(steel, ...q, 0.207, 0.071, 0.053, 0.21, chromeID)
        oval(black, q[0], q[1], q[2] + 0.022, 0.169, 0.049, 0.041, 0.41)
      }
    }
    const numberPlate = face(0, sign === 1 ? 0.46 : 0.273, sign === 1 ? 0.035 : 0.054)
    c.box(ivory, ...numberPlate, 0.334, 0.153, 0.012, 0.41)
    const [x, y, depth] = numberPlate
    c.box(0x385677, x, y + 0.044, depth + 0.009 * sign, 0.302, 0.014, 0.006)
    // Procedural plate glyphs, all fabricated for these vehicle models.
    const digits = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f]
    const glyphs = [
      0x79,
      0x39,
      ...Array.from(String(1000 + (color % 9000)), (d) => digits[Number(d)]),
    ]
    for (let k = 0; k < glyphs.length; k++) {
      const glyph = glyphs[k]
      const px = x + sign * (k - 2.5) * 0.043
      for (let i = 0; i < 7; i++) {
        if (!(glyph & (1 << i))) continue
        const dx = [0, 1, 1, 0, -1, -1, 0][i],
          dy = [2, 1, -1, -2, -1, 1, 0][i]
        const mid = px + sign * dx * 0.012,
          row = y - 0.013 + dy * 0.014
        hull(
          skin(
            [0, 1].map((j) =>
              sample(1, (t) => [
                mid + (t - 0.5) * (dx ? 0.006 : 0.027),
                row + (j - 0.5) * (dx ? 0.031 : 0.006),
                depth + 0.01 * sign,
              ]),
            ),
            sign < 0,
          ),
          0x18243d,
          0.52,
          0,
        )
      }
    }
  }
  c.box(black, 0, base + 0.025, 0, 1.618, 0.084, 4.217)
  // Sweep the cabin from the beltline to the rails. The windshields, roof
  // and panes share boundaries. Pillars follow the glass instead of clipping it.
  const leading = (u: number) =>
    blend(utility ? -1.21 : -1.18, utility ? -0.594 : -0.313, u) - 0.044 * Math.sin(Math.PI * u)
  const trailing = (u: number) =>
    pickup
      ? blend(0.434, 0.298, u)
      : blend(utility ? 1.933 : 1.795, utility ? 1.336 : 0.701, u) + 0.106 * Math.sin(Math.PI * u)
  const pane = (u: number, t: number, foam = 0): V => {
    const z = blend(leading(u), trailing(u), t)
    const x =
      blend(0.831, utility ? 0.733 : 0.653, u) +
      0.032 * Math.sin(Math.PI * u) -
      0.076 * (2 * t - 1) ** 4
    const h = blend(waist(z) - 0.025, roof - 0.098 + 0.093 * Math.sin(Math.PI * t), u)
    return [x + foam, h, z]
  }
  for (const side of [-1, 1]) {
    const patch = (
      a: number,
      b: number,
      lo: number,
      hi: number,
      d: number,
      mat: number,
      rough: number,
      id: number,
    ) => {
      const geom = rows(b - a > 0.4 ? 9 : 2, (u) =>
        sample(4, (v) => {
          const angle = a === 0.856 ? blend(0.932, utility ? 0.852 : 0.72, v) : a
          const [x, y, z] = pane(blend(lo, hi, v), blend(angle, b, u), d)
          return [x * side, y, z]
        }),
      )
      hull(skin(geom, side < 0), mat, rough, id)
    }
    patch(0, 1, 0, 1, 0, glass, 0.099, windowID)
    patch(0, 1, 0, 0.052, 0.011, alloy, 0.19, chromeID)
    patch(0, 1, 0.934, 1, 0.009, color, 0.24, paintID)
    patch(0, 0.047, 0, 1, 0.016, color, 0.234, paintID)
    if (!pickup) patch(0.413, 0.458, 0.053, 0.983, 0.008, black, 0.29, 0)
    patch(0.856, 1, 0, 1, 0.015, color, 0.21, paintID)
    if (utility && !pickup) {
      patch(0.696, 0.731, 0.057, 1, 0.009, black, 0.29, 0)
      for (const z of [-0.3, 1.042])
        oval(black, 0.632 * side, roof - 0.009, z, 0.084, 0.103, 0.193, 0.46)
      c.box(steel, 0.632 * side, roof + 0.042, 0.373, 0.047, 0.043, 1.502, 0.202, chromeID)
    }
  }
  for (const end of [0, 1]) {
    const windshield = (u: number, v: number): V => {
      const [x, y, z] = pane(u, end)
      const bow = 1 - v * v
      return [x * v, y + bow * 0.042, z + (end === 1 ? 1 : -1) * bow * (0.077 - 0.041 * u)]
    }
    const blade = (
      lo: number,
      hi: number,
      left: number,
      right: number,
      offset: number,
      tone = black,
    ) => {
      hull(
        skin(
          rows(1, (u) =>
            sample(8, (t) => {
              const [x, y, z] = windshield(blend(lo, hi, u), blend(left, right, t))
              return [x, y + offset * 0.58, z + (end ? 1 : -1) * offset]
            }),
          ),
          !end,
        ),
        tone,
        0.4,
        0,
      )
    }
    blade(0.065, 0.101, -1, 1, 0.01)
    blade(0.943, 0.998, -1, 1, 0.014)
    blade(0.099, 0.943, -1, -0.956, 0.011)
    blade(0.099, 0.943, 0.956, 1, 0.011)
    if (end) {
      for (let n = 0; n < 7; n++)
        blade(0.231 + n * 0.093, 0.234 + n * 0.093, -0.911, 0.911, 0.009, 0x37262a)
      if (pickup) {
        for (const x of [-0.285, 0.285]) blade(0.11, 0.94, x - 0.014, x + 0.014, 0.017)
      } else if (utility) {
        blade(0.135, 0.16, -0.014, 0.51, 0.03)
        blade(0.141, 0.187, 0.26, 0.834, 0.033)
        const [x, y, z] = windshield(0.139, 0)
        c.pole(black, x, y + 0.015, z + 0.023, 0.052, 0.053, 'z')
      }
    }
    hull(
      skin(
        rows(6, (u) => sample(10, (t) => windshield(u, t * 2 - 1))),
        !end,
      ),
      glass,
      0.106,
      windowID,
    )
  }
  hull(
    skin(
      rows(9, (t) =>
        sample(10, (v) => {
          const [x, y, z] = pane(1, t)
          const bow = 1 - (v * 2 - 1) ** 2
          return [x * (2 * v - 1), y + bow * 0.042, z + bow * (2 * t - 1) * 0.036]
        }),
      ),
      true,
    ),
  )
  if (pickup) {
    pickupBed(c, parked)
  } else if (utility) {
    oval(color, 0, roof - 0.066, 1.391, 1.381, 0.102, 0.341, 0.204, paintID)
    c.box(0xbd1711, 0, roof - 0.087, 1.549, 0.612, 0.022, 0.019, 0.161, parked ? 0 : 2)
  } else {
    oval(color, 0, 1.029, 2.04, 1.41, 0.064, 0.202, 0.218, paintID)
    c.box(0xad1511, 0, 1.049, 1.855, 0.501, 0.016, 0.021, 0.161, parked ? 0 : 2)
  }
  return new Fleet(
    parked ? 'Curbside parking' : 'District traffic',
    c,
    307,
    false,
    distantCar(color, utility, parked, variant),
  )
}

// Sixteen facets limit radial error to 6.5 mm even on the distant tread.
const nearSides = 22,
  farSides = 16
export function rollingWheel() {
  const kit = new StreetKit()
  const axleX = (
    color: number,
    x: number,
    diameter: number,
    length: number,
    rough: number,
    id = 0,
    target = kit,
  ) => {
    const sides = target === kit ? nearSides : farSides
    target.add(
      new T.CylinderGeometry(diameter * 0.5, diameter * 0.5, length, sides),
      color,
      x,
      0,
      0,
      1,
      1,
      1,
      rough,
      id,
      0,
      0,
      -Math.PI / 2,
    )
  }
  axleX(black, -0.034, 0.678, 0.174, 0.738)
  axleX(0x191c22, 0.049, 0.646, 0.04, 0.612)
  axleX(steel, 0.065, 0.504, 0.014, 0.273, chromeID)
  axleX(dark, 0.074, 0.468, 0.009, 0.36)
  axleX(0x4a525b, 0.079, 0.348, 0.008, 0.426)
  for (let j = 0; j < 5; j++) {
    for (const offset of [-0.08, 0.08]) {
      const a = j * Math.PI * 0.4 + offset
      kit.box(
        alloy,
        0.089,
        0.132 * Math.cos(a),
        0.132 * Math.sin(a),
        0.016,
        0.192,
        0.021,
        0.214,
        chromeID,
        a + offset * 1.9,
      )
    }
  }
  axleX(steel, 0.095, 0.104, 0.017, 0.194, chromeID)
  const far = new StreetKit()
  axleX(black, -0.011, 2 * axle, 0.192, 0.738, 0, far)
  far.pole(steel, 0.089, 0, 0, 0.423, 0.016, 'x')
  return new Fleet('Road wheels', kit, 307, false, far)
}

export function brakeBar() {
  const kit = new StreetKit()
  for (const side of [-1, 1])
    kit.box(0xff0b03, 0.557 * side, 0.777, 2.203, 0.328, 0.052, 0.026, 0.14, 1, 0, 0.077 * side)
  return new Fleet('Brake lamps', kit)
}

const wheelPose = new T.Matrix4(),
  local = new T.Matrix4()
const mounting = new T.Euler(0, 0, 0, 'YXZ')
export const wheelbase = rear - focal
const track = 0.844,
  offset = 0.034,
  tread = track - offset

// Fit the chassis to the two axles. The four samples include the rendered
// asphalt, concrete ramps and parking aprons as well as underlying grade.
export function vehiclePose(matrix: T.Matrix4, p: Frame, sign: number, surface = pavementHeight) {
  const dx = p.dx * sign,
    dz = p.dz * sign
  const at = (side: number, z: number) =>
    surface(p.x - dx * z - dz * side * tread, p.z - dz * z + dx * side * tread)
  const fl = at(-1, focal),
    fr = at(1, focal),
    bl = at(-1, rear),
    br = at(1, rear)
  const nose = (fl + fr) * 0.5,
    tail = (bl + br) * 0.5
  mounting.set(
    Math.atan2(nose - tail, wheelbase),
    Math.atan2(-dx, -dz),
    Math.atan2(fr + br - fl - bl, 4 * tread),
  )
  return matrix
    .makeRotationFromEuler(mounting)
    .setPosition(p.x, (nose * rear - tail * focal) / wheelbase, p.z)
}

// Distance drives rotation and emission. A closed route wraps the spline
// parameter, while the wheel keeps rolling through the join.
export class TireTravel {
  private previous: number
  private distance = 0
  spin: number
  speed = 0
  constructor(at: number) {
    this.previous = at
    this.spin = -at / axle
  }
  advance(at: number, length: number, dt: number) {
    const moved = at - this.previous + (at < this.previous ? length : 0)
    this.previous = at
    this.speed = dt > 0 ? moved / dt : 0
    this.spin = (this.spin - moved / axle) % (2 * Math.PI)
    this.distance += moved
  }
  strength(steer: number, braking: boolean) {
    const load = Math.min(1, (braking ? 0.65 : 0) + Math.abs(steer) * 1.7)
    const spacing = 1.65 - 0.8 * load
    if (this.speed < 0.4 || this.distance < spacing) return 0
    this.distance %= spacing
    return Math.min(1, this.speed * (0.038 + 0.065 * load))
  }
}

// Independently sample the bottom vertex of the rendered tread. The two
// LODs have different facet counts and offsets, so a rotating polygon can
// leave a small visible gap even when the ideal tire is exactly tangent.
const bottom = new T.Vector3()
export function tireGap(matrix: T.Matrix4, spin: number, detailed: boolean) {
  const step = (2 * Math.PI) / (detailed ? nearSides : farSides)
  const angle = Math.round((Math.PI / 2 - spin) / step) * step
  bottom
    .set(detailed ? -offset : -0.011, -axle * Math.sin(angle), axle * Math.cos(angle))
    .applyMatrix4(matrix)
  return Math.abs(bottom.y - pavementHeight(bottom.x, bottom.z))
}

type Spray = { emit: StreetEmitter; speed: number; strength: number }
export function mountWheels(
  fleet: Fleet,
  chassis: T.Matrix4,
  spin: number,
  still: boolean,
  steer = 0,
  spray?: Spray,
  check?: (m: T.Matrix4, spin: number) => void,
  surface = pavementHeight,
) {
  const m = chassis.elements
  for (const s of [-1, 1])
    for (const z of [focal, rear]) {
      mounting.set(s * spin, (s < 0 ? Math.PI : 0) + (z === focal ? steer : 0), 0)
      local.makeRotationFromEuler(mounting).setPosition(track * s, axle, z)
      wheelPose.multiplyMatrices(chassis, local)
      // The tread center lies 34 mm inside the hub. Locate its contact on
      // the actual paving, then move the axle along the chassis normal.
      const a = wheelPose.elements
      const x = a[12] - a[0] * offset - m[4] * axle
      const pz = a[14] - a[2] * offset - m[6] * axle
      const y = surface(x, pz)
      a[13] = y + a[1] * offset + m[5] * axle
      if (still) fleet.park(wheelPose)
      else fleet.move(wheelPose)
      check?.(wheelPose, s * spin)
      if (spray && z === rear)
        spray.emit('tire', x, y, pz, -m[8] * spray.speed, -m[10] * spray.speed, spray.strength)
    }
}
