import {
  armoryRoof,
  forecourt,
  reflectingPools,
  eastWing,
  finishExterior,
  plant,
  membrane,
} from './campus-roofs.ts'
import * as T from 'three'
import { Fabric, V, tau, enamel, glass, graphite, metal, stone, lettering } from './campus-kit.ts'
import { campus } from './campus-sites.ts'
import { random, terrainHeight } from './world.ts'

/** Narrow precast wall modules and a roof parapet around each hall. */
function hall(
  g: Fabric,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  step = 1.524,
  color = 0xd7d6ce,
) {
  g.box(color, x, h / 2 - 3, z, w, h + 6, d)
  g.box(0x868984, x, h + 0.09, z, w - 0.36, 0.24, d - 0.36)
  for (const side of [-1, 1]) {
    const fz = z + (side * d) / 2,
      fx = x + (side * w) / 2
    g.box(enamel, x, h + 0.24, fz, w + 0.6, 0.84, 0.42)
    g.box(enamel, fx, h + 0.24, z, 0.42, 0.84, d)
    for (let u = -w / 2; u < w / 2; u += step)
      g.box(enamel, x + u, h / 2 - 1, fz, 0.18, h + 2, 0.59)
    for (let u = -d / 2; u < d / 2; u += step)
      g.box(enamel, fx, h / 2 - 1, z + u, 0.59, h + 2, 0.18)
  }
}

// The covered passages face into the pools. The clear-span wall panels
// terminate in paired pointed ribs above a recessed glazed entrance.
function passage(
  g: Fabric,
  x: number,
  z: number,
  side: number,
  depth: number,
  top: number,
  tall: boolean,
) {
  const wall = x - side * 0.03
  g.box(0x355665, x, 3.2, z, 0.16, 5.1, depth - 0.35, 'pane')
  if (tall) g.box(0x54707b, x, top / 2 + 2.65, z, 0.19, top - 5.9, depth - 0.35, 'pane')
  const count = Math.round(depth / 3.048)
  const bay = depth / count
  const ceiling = tall ? top - 0.55 : 5.94
  const front = x + side * 1.9
  g.box(graphite, x + side * 0.8, 5.66, z, 2.2, 0.27, depth)
  g.box(enamel, x + side * 0.8, 5.91, z, 2.59, 0.3, depth)
  g.box(enamel, x + side * 0.78, ceiling + 0.11, z, 2.53, 0.34, depth + 0.31)
  for (let i = 0; i <= count; i++) {
    const p = z - depth * 0.5 + i * bay
    g.box(0xd2d2c9, front, ceiling / 2 + 0.3, p, 0.32, ceiling - 0.42, 0.28)
    g.box(0x70838b, wall + side * 0.24, 3.12, p, 0.21, 5.86, 0.14)
    if (i === count) continue
    const apex = p + bay * 0.5
    for (const s of [-1, 1]) {
      const a = V(front, ceiling - 2.86, apex + s * bay * 0.5)
      const b = V(front, ceiling - 1.16, apex + s * bay * 0.36)
      const c = V(front, ceiling, apex)
      g.beam(enamel, a, b, 0.14, 'paint', 0.22)
      g.beam(enamel, b, c, 0.14, 'paint', 0.22)
    }
  }
}

function science(scene: T.Scene) {
  const g = new Fabric(scene, campus.science)
  // Roof datums from the 2021 King County returns. The Laser Dome is the
  // high, rectangular southwest hall. Its projection sphere is internal.
  for (const [x, z, w, d, h] of [
    [-51.5, -36.3, 32, 36.6, 15.92],
    [-64.5, 8.75, 38, 53.5, 10.08],
    [-29.6, 41.85, 32, 30.5, 15.54],
    [5.9, 51.5, 39, 22.7, 10.21],
    [43.4, 15.75, 37, 67.5, 10.15],
    [29.2, -36.3, 32, 36.6, 16.23],
    [-52.3, -64.35, 29, 19.45, 5.93],
  ]) {
    hall(g, x, z, w, d, h, 1.524, 0xc2c1b7)
    membrane(g, x, h + 0.265, z, w, d)
    for (let k = 0; k < d / 9 - 1; k++)
      g.box(0x747774, x, h + 0.364, z - d / 2 + 8 + k * 9, w - 1.1, 0.046, 0.1)
    // Downpipes and a stone plinth under the repeated precast wall panels.
    for (const k of [-1, 1]) {
      g.box(0x898d84, x, h * 0.025, z + (k * d) / 2, w + 0.4, 1.85, 0.43)
      g.box(0x898d84, x + (k * w) / 2, h * 0.025, z, 0.43, 1.85, d)
      for (const j of [-1, 1])
        g.box(
          0xa09f98,
          x + j * (w / 2 - 0.88),
          h * 0.5,
          z + k * (d / 2 + 0.3),
          0.19,
          h,
          0.19,
          'alloy',
        )
    }
  }
  // Air handlers sit on the lower wings, leaving the three tall roofs clear.
  for (const [x, y, z, count] of [
    [-78, 10.08, -11, 2],
    [-54, 10.08, 27, 1],
    [48, 10.15, -11, 3],
    [30, 10.15, 44, 1],
    [-8, 10.21, 49, 1],
    [-58, 5.93, -61, 2],
  ]) {
    plant(g, x, y + 0.34, z, count)
    g.box(0xacb1a9, x + 3.7, y + 0.65, z + 2.44, 10, 0.59, 1.57, 'alloy')
  }
  eastWing(g)
  forecourt(g, 5, -64, 80, 20)
  g.box(0xb5b3aa, -1, 0.9, -62.67, 10, 1.28, 11.33)
  for (let j = 0; j < 6; j++)
    g.box(0xb5b3aa, -1, 1.08 + 0.19 * j, -68.72 - j * 0.87, 10, 1.28, 0.91)
  for (const k of [-1, 1]) {
    g.box(metal, -1 + k * 4.8, 2.45, -62.63, 0.09, 0.11, 11.35, 'alloy')
    g.box(metal, -1 + k * 4.8, 3, -70.93, 0.09, 0.11, 5.35, 'alloy', 0, 0.209)
    for (let j = 0; j < 5; j++)
      g.box(graphite, -1 + k * 4.8, 1.93, -57.07 - j * 2.8, 0.081, 1.06, 0.081)
  }
  passage(g, -35.5, -36.3, 1, 36.6, 15.92, true)
  passage(g, 13.2, -36.3, -1, 36.6, 16.23, false)
  passage(g, -45.5, 6, 1, 43, 10.08, false)
  passage(g, 24.9, 9, -1, 48, 10.15, false)
  g.box(glass, 5.9, 5.44, 40.05, 38.6, 8.69, 0.32, 'pane')
  for (let i = 0; i < 26; i++) g.box(enamel, -13.12 + i * 1.522, 5.78, 39.57, 0.16, 9.81, 1.27)
  g.box(0x747e7d, 6, 5.12, 39, 37.86, 0.3, 2.82)
  g.box(0xd4d0c3, 5.9, 0.38, 29.81, 37.85, 1.98, 20.61)
  g.box(0x89887f, 5.9, 1.42, 30.2, 37.22, 0.11, 19.03)
  g.box(0xbebbae, 5.9, 1.48, 30.3, 36.84, 0.07, 18.44)
  for (const s of [-1, 1]) {
    g.box(stone, -11 + s * 22.7, 0.19, -37, 3.81, 2.41, 45.3)
    g.box(metal, -11 + s * 20.78, 2.34, -37, 0.1, 0.11, 45, 'alloy')
    for (let j = 0; j < 14; j++)
      g.box(graphite, -11 + s * 20.78, 1.87, -15 - j * 3.37, 0.076, 0.97, 0.076)
  }
  // An arrival pavilion with a glazed band and sheltered double doors.
  g.box(glass, -12, 3.58, 24, 31, 8.2, 6, 'pane')
  g.box(graphite, -12, 6.9, 20, 34, 0.41, 7)
  g.box(0x42545b, -12, 5.49, 20.9, 26.7, 2.3, 0.14)
  lettering(g.root, 'PACIFIC SCIENCE CENTER', -12, 5.38, 20.78, 24, 2, Math.PI)
  for (let i = -7; i <= 7; i++) g.box(metal, -12 + i * 2, 2.6, 20.81, 0.1, 3.69, 0.17, 'alloy')
  for (const s of [-1, 1]) g.box(0x8c9085, -12 + s * 15, 3.52, 18.5, 0.37, 6.51, 0.46)
  // Courtyard reflecting pools, bridges and five open Gothic towers.
  for (const [x, z, w, d] of [
    [-11, -34, 42, 54],
    [-11, 7, 66, 25],
    [-39, -11.25, 10, 11.3],
    [17, -11.25, 10, 11.3],
  ]) {
    const surface = z < -14 ? 1.335 : 0.79
    g.box(0x787f74, x, surface - 1.55, z, w + 1.06, 2.94, d + 1.06)
    // The shallow pool reflects the environment in the pane batch.
    g.skin(
      0x427c83,
      18,
      11,
      (u, v) =>
        V(
          x + (u - 0.5) * w,
          surface + 0.008 * Math.sin(42 * u + 8 * v) * Math.sin(36 * v + u * 15),
          z + (v - 0.5) * d,
        ),
      'pane',
    )
    for (const s of [-1, 1]) {
      g.box(stone, x + w * 0.5 * s, surface + 0.04, z, 0.32, 0.32, d + 0.5)
      g.box(stone, x, surface + 0.05, z + d * 0.5 * s, w, 0.34, 0.32)
    }
  }
  // Eight radial basins, three in the upper pool and five below.
  for (const [x, z] of [
    [-22, -49],
    [-12, -55],
    [6, -22],
    [-36, -0.5],
    [-30, 12],
    [-4, 2],
    [7, 12],
    [16, 1],
  ]) {
    const y = z < -14 ? 1.335 : 0.79
    g.ring(0xc4beb0, y + 0.46, 0.27, 0.42, 1, 'paint', x, z, 8)
    g.skin(0xd8d7cb, 32, 3, (u, v) => {
      const a = -tau * u,
        r = 0.14 + v * (1.34 + 0.09 * Math.cos(a * 8))
      return V(
        x + r * Math.cos(a),
        y + 0.74 + v * v * (0.35 + 0.12 * Math.cos(a * 8)),
        z + r * Math.sin(a),
      )
    })
    g.ring(0x5e9499, y + 1.05, 1.13, 1.1, 0.06, 'pane', x, z, 16)
  }
  g.box(enamel, -11, 1.29, -11, 47, 0.36, 3.7)
  g.box(enamel, -16, 1.31, 6, 3.35, 0.39, 36)
  for (const [x, z] of [
    [-1, -51],
    [-1, -38.7],
    [-13.3, -34],
    [-25.6, -29],
    [-13.3, -21.7],
  ]) {
    g.box(0xbfbdb2, x, 1.33, z, 12.19, 0.42, 12.19)
    g.ring(0x7c7970, 1.56, 3.97, 3.97, 0.06, 'paint', x, z, 28)
    g.ring(0xd2cfc2, 1.6, 3.86, 3.86, 0.047, 'paint', x, z, 28)
    g.ring(0x858380, 25.53, 0.065, 0.065, 9.91, 'alloy', x, z, 8)
    g.ring(0xd9d4bc, 20.4, 0.38, 1.04, 0.57, 'paint', x, z, 12)
    for (let j = 0; j < 4; j++) {
      const a = (j * tau) / 4
      const at = (u: number, y: number, r = 5.9) =>
        V(x + u * Math.cos(a) - r * Math.sin(a), y, z + u * Math.sin(a) + r * Math.cos(a))
      g.beam(enamel, at(-5.9, 1.4), at(-5.9, 30.6), 0.24)
      g.beam(enamel, at(-5.9, 30.6), at(5.9, 30.6), 0.19)
      for (const side of [-1, 1]) {
        const arch = [
          at(5.9 * side, 7),
          at(5.65 * side, 14),
          at(4.3 * side, 20),
          at(2.4 * side, 23.7),
          at(0, 26),
        ]
        g.tube(enamel, arch, 0.2, 12)
        for (let i = 0; i < 4; i++) {
          const u = (i + 0.5) * 1.32 * side
          const y = 26 - Math.abs(u) * 0.78 - 0.16 * u * u
          g.beam(enamel, at(u, y), at(u, 30.59), 0.076)
        }
      }
      g.beam(enamel, at(-5.9, 30.5), at(0, 30.5, 0), 0.106)
    }
  }
  finishExterior(g)
  return reflectingPools(g)
}

function armory(scene: T.Scene) {
  const g = new Fabric(scene, campus.armory)
  hall(g, 0, 0, 76, 96, 15, 4, 0xd5c2a1)
  armoryRoof(g)
  forecourt(g, 0, 57.7, 51, 10.2)
  g.box(0xb9baa9, 0, 8.1, 49.6, 41.9, 17.5, 6.4)
  for (const x of [-18, -14, -10, 10, 14, 18]) {
    g.box(0x425f6a, x, 8.2, 52.85, 2.7, 7.8, 0.19, 'pane')
    for (let i = 0; i < 4; i++) g.box(metal, x, 4.7 + i * 2.3, 52.99, 2.74, 0.1, 0.19)
  }
  for (const s of [-1, 1]) {
    g.box(0x777567, s * 38.27, 1.2, 0, 0.54, 4.15, 95)
    g.box(0xb4ad9e, s * 38.46, 12.5, 0, 0.58, 0.58, 96)
    for (let i = -11; i <= 11; i++) {
      g.box(glass, s * 38.12, 8.3, i * 4 + 2, 0.24, 8.2, 2.4, 'pane')
      g.box(0xaaa492, s * 38.3, 7.2, i * 4 + 2, 0.26, 0.24, 2.4)
    }
    for (const j of [-1, 1]) {
      hall(g, 34 * s, j * 43, 12, 13, 16.1, 4, 0xc6bfae)
      for (const px of [-4, 0, 4]) {
        g.box(0x455b60, s * 34 + px, 8.84, j * 49.55, 1.61, 8.75, 0.16, 'pane')
        for (let k = 0; k < 4; k++)
          g.box(0x958e7e, s * 34 + px, 5.1 + 2.38 * k, j * 49.71, 1.75, 0.18, 0.23)
      }
      g.box(0x918974, s * 34, 13.94, j * 49.68, 12.21, 0.53, 0.66)
      for (let i = 0; i < 5; i++)
        g.box(glass, s * (11.5 + 4 * i), 8, j * 48.16, 2.7, 8, 0.29, 'pane')
    }
    hall(g, 0, s * 47, 18, 10, 17.3, 4.5, 0xd0bfa1)
    g.box(glass, 0, 2.5, s * 52.6, 14, 8.5, 1.2, 'pane')
    g.box(graphite, 0, 6, s * 54, 18, 0.5, 5)
    g.box(0x345464, 0, 10, s * 53.04, 16, 4, 0.35)
    for (let i = -4; i <= 4; i++)
      g.box(metal, i * 1.51, 2.86, s * 53.31, 0.096, 5.94, 0.17, 'paint')
    lettering(g.root, 'ARMORY', 0, 10, s * 53.25, 15, 3.5, s === 1 ? 0 : Math.PI)
  }
  finishExterior(g)
}

function glasshouse(scene: T.Scene) {
  const g = new Fabric(scene, campus.glass)
  g.root.rotateY(-0.34)
  g.box(0x60838b, 0, 2.4, 0, 14, 11.6, 30, 'pane')
  // Fill the triangular gables and join two glazed pitches at the ridge.
  const face = new T.Shape()
  face.moveTo(-7, 8.2)
  face.lineTo(0, 12.16)
  face.lineTo(7, 8.2)
  face.closePath()
  g.place(
    new T.ExtrudeGeometry(face, { depth: 29.87, bevelEnabled: false }),
    glass,
    V(0, 0, -14.93),
    'pane',
  )
  for (const s of [-1, 1]) {
    g.box(0x7e9da5, s * 3.5, 10.2, 0, 8.12, 0.17, 30.3, 'pane', 0, 0, -s * 0.519)
    for (let i = -10; i <= 10; i++) {
      g.box(enamel, s * 7, 3.29, i * 1.5, 0.14, 10.3, 0.087)
      g.beam(enamel, V(s * 7.14, 8.2, i * 1.5), V(0, 12.32, i * 1.5), 0.079)
    }
    for (const y of [1, 4.2, 7, 8.1]) {
      g.box(enamel, s * 7, y, 0, 0.18, 0.11, 30.18)
      g.box(enamel, 0, y, 15 * s, 14.18, 0.11, 0.16)
    }
    for (let i = -4; i <= 4; i++) {
      const h = 12.1 - 0.84 * Math.abs(i)
      g.box(enamel, i * 1.5, h / 2, 15 * s, 0.086, h, 0.2)
    }
  }
  g.finish()
  const gallery = new Fabric(scene, campus.gallery)
  gallery.box(0x54504b, 0, 1, 0, 30, 14, 76)
  gallery.box(0x7c837d, 0, 8.1, 0, 31, 0.37, 77)
  for (let j = -4; j <= 4; j++) gallery.box(metal, 0, 8.62, j * 7.5, 21, 0.92, 1.8, 'alloy')
  gallery.box(glass, 0, 3, -38.42, 28, 7, 1, 'pane')
  gallery.box(graphite, 0, 6.8, -39.6, 30, 0.42, 4.4)
  lettering(gallery.root, 'GARDEN AND GLASS', 0, 5.3, -39, 21, 2.1, Math.PI)
  gallery.finish()
}

function stages(scene: T.Scene) {
  const g = new Fabric(scene, campus.theatre)
  hall(g, -5, 12, 58, 41, 12.5, 4.8, 0xac6854)
  hall(g, -13, -17, 38, 30, 16.2, 5.4, 0xb87858)
  g.box(graphite, -8, 16, 2, 31, 12, 17)
  g.ring(glass, 2.46, 14.1, 14.1, 17, 'pane', 17, -19)
  for (const h of [4, 8, 10.8]) g.ring(stone, h, 14.8, 14.8, 0.43, 'paint', 17, -19)
  g.box(graphite, 25, 7, 13, 3, 4.7, 25)
  lettering(g.root, "CHILDREN'S THEATRE", 26.52, 7, 13, 22, 3, Math.PI / 2)
  g.finish()
  const f = new Fabric(scene, campus.fisher)
  f.box(0x61726f, 0, -4.8, 0, 69, 10.3, 28, 'pane')
  f.box(0xd3c9b8, 0, 0.28, 0, 73, 0.59, 30)
  for (let i = -16; i <= 16; i++) {
    f.box(metal, 2 * i, -4.6, -14.17, 0.18, 9.6, 0.27)
    if (i % 2 === 0) f.box(stone, 2 * i, 0.61, 0, 0.034, 0.1, 29.3)
  }
  f.box(graphite, 0, -1.35, -14.35, 25, 2, 0.25)
  lettering(f.root, 'FISHER PAVILION', 0, -1.35, -14.5, 19, 1.84, Math.PI)
  f.finish()
  const m = new Fabric(scene, campus.mural)
  m.box(graphite, 0, -0.5, 0, 11, 3, 27)
  const palette = [0xe6ad4a, 0x385470, 0x449b9b, 0xe5dfce, 0xb64127]
  for (let i = 0; i < 25; i++)
    m.box(
      palette[(i * 7) % 5],
      4 + Math.cos(i * 0.24),
      3.5,
      i - 12,
      0.4,
      5.2 + Math.sin(i * 0.8),
      1.1,
      'paint',
      0,
      0,
      0.14 * Math.cos(i),
    )
  m.finish()
}

function fountain(scene: T.Scene) {
  const g = new Fabric(scene, campus.fountain)
  const f = campus.fountain
  // The DEM contains the real bowl. Sample it again for the sloped apron.
  function bowl(u: number, r: number) {
    const x = r * Math.cos(tau * u),
      z = -r * Math.sin(tau * u)
    const h = terrainHeight(f.x + 0.8660254 * x - 0.5 * z, f.z + 0.5 * x + 0.8660254 * z) - f.base
    return V(x, h + 0.135, z)
  }
  g.skin(0xbfbeb7, 96, 28, (u, v) => bowl(u, v * 28), 'paint')
  for (const r of [8, 13, 18, 23, 27.7]) {
    const points = Array.from({ length: 65 }, (_, i) => bowl(i / 64, r))
    g.tube(r === 27.7 ? enamel : metal, points, r === 27.7 ? 0.24 : 0.052, 96)
  }
  for (let j = 0; j < 24; j++)
    g.tube(
      0x8c887e,
      Array.from({ length: 12 }, (_, i) => bowl(j / 24, 6 + 2 * i)),
      0.04,
      18,
    )
  g.place(new T.SphereGeometry(4.2, 36, 20), 0xc7cbd0, V(0, 0.13, 0), 'alloy')
  g.ring(0x749195, 0.28, 6, 6, 0.17, 'pane')
  g.finish()
  // Stream particles travel along ballistic arcs. Variation grows toward the splash zone.
  const rng = random(831)
  const n = 4100,
    positions = new T.BufferAttribute(new Float32Array(3 * n), 3).setUsage(T.DynamicDrawUsage)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.boundingSphere = new T.Sphere(V(0, 6, 0), 26)
  const spray = new T.Points(
    geometry,
    new T.PointsMaterial({
      color: 0xe6faff,
      size: 0.22,
      opacity: 0.72,
      transparent: true,
      depthWrite: false,
    }),
  )
  g.root.add(spray)
  const drops = Array.from({ length: n }, (_, i) => {
    const a = ((i % 32) * tau) / 32
    return {
      x: Math.cos(a),
      z: Math.sin(a),
      phase: rng(),
      jitter: rng() - 0.5,
      speed: i % 4 === 0 ? 15.4 : 9.7,
    }
  })
  return (t: number) => {
    for (let i = 0; i < n; i++) {
      const d = drops[i],
        v = d.speed * (0.92 + 0.14 * Math.sin(t * 1.2 + d.x * 3))
      const age = (d.phase + (t * 4.905) / d.speed) % 1
      const range = 2.5 + age * (d.speed === 15.4 ? 8 : 14)
      const spread = d.jitter * age * age * 2
      positions.setXYZ(
        i,
        d.x * range + spread,
        3.3 + age * (age - 1) * ((-2 * v * v) / 9.81) - 3 * age + spread,
        d.z * range - spread,
      )
    }
    positions.needsUpdate = true
  }
}

export function court(scene: T.Scene) {
  const ripples = science(scene)
  armory(scene)
  glasshouse(scene)
  stages(scene)
  const spray = fountain(scene)
  return (t: number) => {
    ripples(t)
    spray(t)
  }
}
