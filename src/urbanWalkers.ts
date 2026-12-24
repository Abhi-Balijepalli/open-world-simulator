import * as T from 'three'
import type { StreetKit } from './urbanKit'

// A companion uses the opposing denim tone and a different silhouette.
export const denim = [0x42494f, 0x505d72]
export const wardrobe = [
  { coat: 0x477776, trim: 0x24434c, skin: 0xb97653, hair: 0x241d1b, fit: 1.02, style: 'cap' },
  { coat: 0xb45f43, trim: 0x713e32, skin: 0xd59873, hair: 0x452b21, fit: 0.95, style: 'bob' },
  { coat: 0x526995, trim: 0x374365, skin: 0x825341, hair: 0x201a18, fit: 1.04, style: 'curls' },
  { coat: 0xd5b791, trim: 0x86664c, skin: 0xe2b295, hair: 0x945834, fit: 0.92, style: 'bun' },
] as const
export function companion(index: number, draw: number) {
  return (index + (draw < 0.5 ? 1 : 3)) % wardrobe.length
}

// Rings are lateral radius, height, depth radius, fore/aft offset. Vary
// them independently for the jaw, elbow bend and jacket drape.
type Ring = [number, number, number, number?]
export function profile(rings: Ring[], sides = 12) {
  const g = new T.LatheGeometry(
    rings.map(([r, y]) => new T.Vector2(r, y)),
    sides,
  )
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const [radius, , depth, z = 0] = rings[i % rings.length]
    p.setZ(i, (p.getZ(i) * depth) / radius + z)
  }
  g.computeVertexNormals()
  // Lathe's two UV seam vertices should shade as one.
  const n = g.attributes.normal
  const avg = new T.Vector3()
  for (let i = 0; i < rings.length; i++) {
    const end = i + sides * rings.length
    avg.set(n.getX(i) + n.getX(end), n.getY(i) + n.getY(end), n.getZ(i) + n.getZ(end)).normalize()
    n.setXYZ(i, avg.x, avg.y, avg.z)
    n.setXYZ(end, avg.x, avg.y, avg.z)
  }
  return g
}

const detail = new T.SphereGeometry(0.5, 7, 5)
const small = new T.SphereGeometry(0.5, 6, 4)

export function dress(body: StreetKit, index: number, far: boolean) {
  const { coat, trim, skin, hair, style } = wardrobe[index]
  const cap = style === 'cap',
    bun = style === 'bun',
    bob = style === 'bob'
  const hem = bun ? 0.856 : bob ? 0.887 : 0.923
  const torso: Ring[] = [
    [0.024, hem, 0.025],
    [0.222, hem + 0.012, 0.16],
    [0.217, hem + 0.04, 0.156],
    [0.205, hem + 0.059, 0.146],
    [0.211, hem + 0.074, 0.15],
    [bun || bob ? 0.17 : 0.188, 1.091, 0.131],
    [0.191, 1.125, 0.139],
    [0.188, 1.149, 0.134],
    [0.21, 1.29, 0.149, -0.008],
    [0.229, 1.355, 0.131],
    [0.203, 1.393, 0.109],
    [0.093, 1.438, 0.086],
    [0.047, 1.449, 0.05],
  ]
  body.add(profile(torso, far ? 7 : 14), coat, 0, 0, 0, 1, 1, 1, 0.86)
  body.add(detail, denim[index % 2], 0, 0.881, 0, 0.373, 0.173, 0.243, 0.88)
  body.pole(skin, 0, 1.473, -0.008, 0.109, 0.163)
  if (far) {
    body.add(detail, skin, 0, 1.61, -0.025, 0.18, 0.246, 0.211)
    body.add(detail, cap ? trim : hair, 0, 1.677, 0, 0.209, 0.173, 0.228)
    return
  }
  // Chin, jaw, cheekbones, eye sockets, brow and cranium.
  body.add(
    profile(
      [
        [0.011, 1.498, 0.02, -0.089],
        [0.039, 1.507, 0.052, -0.074],
        [0.068, 1.537, 0.08, -0.048],
        [0.079, 1.577, 0.103, -0.027],
        [0.085, 1.591, 0.107, -0.022],
        [0.083, 1.611, 0.103, -0.021],
        [0.085, 1.631, 0.107, -0.022],
        [0.084, 1.672, 0.105, -0.017],
        [0.067, 1.704, 0.076, -0.016],
        [0.012, 1.73, 0.015],
      ],
      16,
    ),
    skin,
    0,
    0,
    0,
    1,
    1,
    1,
    0.75,
  )
  body.add(
    profile(
      [
        [0.009, 1.566, 0.011, -0.13],
        [0.017, 1.573, 0.015, -0.131],
        [0.011, 1.583, 0.017, -0.132],
        [0.008, 1.622, 0.009, -0.12],
      ],
      8,
    ),
    skin,
    0,
    0,
    0,
    1,
    1,
    1,
    0.68,
  )
  const lips = new T.Color(skin).lerp(new T.Color(0x783931), 0.58).getHex()
  body.add(small, lips, 0, 1.545, -0.13, 0.049, 0.013, 0.009)
  body.add(small, 0x61352b, 0, 1.546, -0.134, 0.043, 0.003, 0.004)
  for (const s of [-1, 1]) {
    body.add(detail, skin, s * 0.084, 1.588, -0.008, 0.029, 0.06, 0.035, 0.75)
    body.add(
      small,
      hair,
      s * 0.034,
      1.626,
      -0.12,
      0.042,
      0.008,
      0.01,
      0.84,
      0,
      0,
      -s * 0.43,
      s * 0.025,
    )
    if (cap) {
      body.add(
        detail,
        0x293639,
        s * 0.036,
        1.605,
        -0.13,
        0.069,
        0.041,
        0.017,
        0.22,
        0,
        0,
        -s * 0.26,
      )
      body.box(0x292321, s * 0.079, 1.612, -0.071, 0.005, 0.007, 0.108, 0.6, 0, 0, -s * 0.19)
    } else {
      body.add(small, 0xb18a77, s * 0.033, 1.604, -0.116, 0.035, 0.013, 0.009, 0.7, 0, 0, -s * 0.43)
      body.add(
        small,
        0xc8b2a1,
        s * 0.033,
        1.605,
        -0.119,
        0.028,
        0.009,
        0.006,
        0.58,
        0,
        0,
        -s * 0.43,
      )
      body.add(small, 0x382b28, s * 0.032, 1.606, -0.122, 0.01, 0.01, 0.005)
      body.add(
        small,
        0x422d26,
        s * 0.033,
        1.609,
        -0.121,
        0.029,
        0.003,
        0.005,
        0.71,
        0,
        0,
        -s * 0.43,
      )
    }
    body.add(detail, hair, s * 0.078, 1.651, -0.031, 0.032, 0.102, 0.085, 0.86)
  }
  body.oval(hair, 0, 1.685, -0.009, 0.194, 0.133, 0.233, 0.869)
  body.oval(hair, 0, 1.637, 0.047, 0.178, 0.191, 0.131, 0.85)
  if (cap) {
    body.box(0x292321, 0, 1.611, -0.136, 0.026, 0.005, 0.007)
    body.oval(trim, 0, 1.699, -0.014, 0.22, 0.159, 0.27, 0.836)
    body.add(detail, trim, 0, 1.649, -0.13, 0.175, 0.012, 0.151, 0.78, 0, -0.1)
    body.add(small, 0xe9ded0, 0, 1.687, -0.147, 0.027, 0.022, 0.006)
  } else if (bun) {
    body.oval(hair, 0, 1.724, 0.084, 0.138, 0.115, 0.131, 0.84)
    body.add(detail, hair, -0.032, 1.69, -0.098, 0.132, 0.048, 0.058, 0.84, 0, 0, 0, 0.31)
  } else if (bob) {
    body.oval(hair, 0, 1.556, 0.062, 0.223, 0.265, 0.153, 0.86)
    for (const s of [-1, 1])
      body.add(detail, hair, s * 0.088, 1.56, -0.027, 0.052, 0.268, 0.131, 0.8, 0, 0, 0, s * 0.08)
  } else {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5
      body.add(
        detail,
        hair,
        0.065 * Math.cos(a),
        1.697 + 0.006 * Math.sin(3 * a),
        0.087 * Math.sin(a) - 0.009,
        0.094,
        0.104,
        0.094,
        0.91,
      )
    }
  }
  // Folded collar, contrasting lining and angled pocket welts.
  body.add(
    profile([
      [0.163, 1.393, 0.115],
      [0.109, 1.474, 0.102],
      [0.071, 1.467, 0.079],
    ]),
    trim,
    0,
    0,
    0,
    1,
    1,
    1,
    0.84,
  )
  body.add(profile(torso.slice(1, -1)), trim, 0, 0, -0.004, bun ? 0.37 : 0.069, 1, 1, 0.86)
  for (const s of [-1, 1]) {
    body.box(
      trim,
      s * 0.132,
      1.049,
      -0.111,
      0.012,
      0.116,
      0.014,
      0.83,
      0,
      -0.07,
      -s * 0.54,
      -s * 0.48,
    )
  }
  if (cap || bob) {
    for (const s of [-1, 1])
      body.add(detail, 0x393938, s * 0.139, 1.25, -0.056, 0.043, 0.359, 0.205, 0.84)
    body.oval(0x373a39, 0, 1.199, 0.158, 0.324, 0.431, 0.209, 0.83)
    body.add(detail, 0x685248, 0, 1.116, 0.22, 0.245, 0.184, 0.133, 0.86)
    body.box(0xc3ac8a, 0, 1.15, 0.282, 0.108, 0.006, 0.008)
  } else if (bun) {
    for (const s of [-1, 1]) {
      body.box(0x574032, -0.039, 1.165, 0.151 * s, 0.025, 0.379, 0.015, 0.7, 0, 0, 0, -0.61)
      body.box(0x574032, 0.104, 1.37, 0.123 * s, 0.025, 0.149, 0.017, 0.7, 0, -s * 0.44, 0, -0.61)
    }
    body.add(detail, 0x574032, 0.144, 1.411, 0, 0.034, 0.026, 0.237, 0.74)
    body.add(detail, 0x574032, -0.147, 1.01, 0, 0.04, 0.031, 0.326, 0.74)
    body.add(
      profile(
        [
          [0.034, 0.873, 0.018],
          [0.101, 0.891, 0.046],
          [0.096, 1.021, 0.045],
          [0.011, 1.035, 0.004],
        ],
        10,
      ),
      0x644634,
      -0.131,
      0,
      -0.141,
      1,
      1,
      1,
      0.7,
    )
    body.box(0xb18b53, -0.131, 0.976, -0.186, 0.026, 0.019, 0.006)
  }
}
