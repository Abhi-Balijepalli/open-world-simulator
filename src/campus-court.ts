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

function science(scene: T.Scene) {
  const g = new Fabric(scene, campus.science)
  for (const [x, z, w, d, h] of [
    [-51.5, -42, 33, 48, 9.75],
    [-67, 8, 26, 52, 15.85],
    [-69, 52, 48, 36, 9.75],
    [-31, 41, 32, 31, 9.75],
    [5, 52, 40, 24, 9.75],
    [43.5, 16, 37, 68, 15.85],
    [27.5, -36.5, 31, 37, 9.75],
  ]) {
    hall(g, x, z, w, d, h)
    for (let i = 0; i < d / 8 - 1; i++) {
      g.box(0x696c66, x, h + 0.23, z - d / 2 + 8 + i * 8, w - 1, 0.06, 0.12)
    }
    const px = x + 0.23 * w,
      pz = z + 0.26 * d
    g.box(stone, px, h + 0.81, pz, 5, 1.38, 4)
    for (const sx of [-1, 1]) {
      g.ring(graphite, h + 1.54, 1, 1, 0.2, 'alloy', px + sx * 1.14, pz, 10)
      g.ring(metal, h + 1.68, 0.32, 0.32, 0.24, 'alloy', px + sx * 1.14, pz, 8)
    }
    g.box(0xb9bfb6, x, h + 0.62, pz, 0.38 * w, 0.75, 1.38, 'alloy')
  }
  g.ring(0xcad0c9, 3, 17, 17, 15, 'paint', 70, -44)
  g.place(
    new T.SphereGeometry(16.9, 36, 12, 0, tau, 0, Math.PI / 2).scale(1, 0.54, 1),
    enamel,
    V(70, 10.5, -44),
  )
  g.box(glass, -12, 3.5, 24, 31, 8.2, 6, 'pane')
  g.box(graphite, -12, 6.9, 20, 34, 0.41, 7)
  lettering(g.root, 'PACIFIC SCIENCE CENTER', -12, 5.38, 20.96, 24, 2, Math.PI)
  // Courtyard reflecting pools, bridges and five open Gothic towers.
  for (const [x, z, w, d] of [
    [-11, -34, 42, 54],
    [-14, 7, 47, 21],
    [-44, 1, 12, 32],
  ]) {
    g.box(stone, x, -0.31, z, w + 1.48, 2.8, d + 1.48)
    g.box(0x4f9f9f, x, 1.11, z, w, 0.06, d, 'pane')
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
    g.box(enamel, x, 1.33, z, 12.19, 0.42, 12.19)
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
  g.finish()
}

function armory(scene: T.Scene) {
  const g = new Fabric(scene, campus.armory)
  hall(g, 0, 0, 76, 96, 15, 4, 0xd5c2a1)
  g.box(0xa49b88, 0, 16.1, 0, 61, 2.4, 83)
  g.box(0xb3afa3, 0, 18.1, 0, 55, 1.6, 72)
  for (let i = -4; i <= 4; i++) g.box(0xdad9ce, i * 5.8, 19, 0, 0.28, 0.34, 72)
  for (const s of [-1, 1]) {
    for (let i = -11; i <= 11; i++) {
      g.box(glass, s * 38.12, 8.3, i * 4 + 2, 0.24, 8.2, 2.4, 'pane')
      g.box(0xaaa492, s * 38.3, 7.2, i * 4 + 2, 0.26, 0.24, 2.4)
    }
    for (const j of [-1, 1]) {
      hall(g, 34 * s, j * 43, 12, 13, 19.7, 4, 0xd0bfa1)
      for (let i = 0; i < 5; i++)
        g.box(glass, s * (11.5 + 4 * i), 8, j * 48.16, 2.7, 8, 0.29, 'pane')
    }
    hall(g, 0, s * 47, 18, 10, 17.3, 4.5, 0xd0bfa1)
    g.box(glass, 0, 2.5, s * 52.6, 14, 8.5, 1.2, 'pane')
    g.box(graphite, 0, 6, s * 54, 18, 0.5, 5)
    g.box(0x345464, 0, 10, s * 52.3, 16, 4, 0.35)
    lettering(g.root, 'ARMORY', 0, 10, s * 52.5, 15, 3.5, s === 1 ? 0 : Math.PI)
  }
  g.finish()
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
  science(scene)
  armory(scene)
  glasshouse(scene)
  stages(scene)
  return fountain(scene)
}
