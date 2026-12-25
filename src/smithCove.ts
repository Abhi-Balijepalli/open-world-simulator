import * as T from 'three'
import { Fabric, V } from './campus-kit.ts'
import type { RoofBatch } from './roofBrick.ts'
import type { RoofFixture } from './roofscape.ts'
import { grid, random, type Point } from './world.ts'

// East/south metre grid shared by the two terminals. See the survey and
// photography references in docs/asset-library/smith-cove.md.
const origin = grid(47.635, -122.39)
const white = 0xedece2,
  cream = 0xd8d4c4,
  steel = 0x78878d,
  iron = 0x344047,
  glass = 0x183844
const amber = 0xf5b43a,
  rubber = 0x20262c,
  red = 0xb44b32,
  navy = 0x224964
const sides = [-1, 1]

// The onshore elevator belongs to core lot 4500. Transfer the mesh into
// its existing district damage range and preserve the main roof steps.
export function grainTerminal(
  g: RoofBatch,
  ring: Point[],
  base: number,
  h: number,
  bottom: number,
  fixtures: RoofFixture[],
) {
  const a = ring[1],
    b = ring[2]
  const w = Math.hypot(b.x - a.x, b.z - a.z)
  const dx = (b.x - a.x) / w,
    dz = (b.z - a.z) / w
  const point = (x: number, z: number) => ({ x: a.x + dx * x - dz * z, z: a.z + dz * x + dx * z })
  const shape = new Fabric(new T.Group())
  const roof = base + h,
    top = 232 * 0.3048
  const bins = [0xd8d2bd, 0xdfd9c7, 0xe4e0d2, 0xded9c8, 0xd6d2c3]
  for (let i = 0; i < 17; i++) {
    const z = 4.26 + i * 8.5
    for (let j = 0; j < 4; j++) {
      const x = w / 2 + (j - 1.5) * 8.52
      shape.ring(
        bins[(3 * i + j) % bins.length],
        (roof + bottom) / 2,
        4.31,
        4.31,
        roof - bottom,
        'paint',
        x,
        z,
        16,
      )
      shape.ring(steel, roof - 0.22, 4.36, 4.36, 0.32, 'alloy', x, z, 16)
      shape.beam(
        steel,
        V(x, roof, z),
        V(w / 2, roof + 6.8, 12 + Math.floor(i / 3) * 24),
        0.29,
        'alloy',
      )
    }
  }
  shape.box(cream, w / 2, roof - 0.35, 72.4, 34.2, 0.7, 144.8)
  function volume(
    x: number,
    z: number,
    width: number,
    length: number,
    lo: number,
    hi: number,
    color: number,
  ) {
    shape.box(color, x, (lo + hi) / 2, z, width, hi - lo, length)
    fixtures.push({
      base: Math.max(roof, lo),
      h: hi - Math.max(roof, lo),
      ring: [
        [-1, -1],
        [-1, 1],
        [1, 1],
        [1, -1],
      ].map(([u, v]) => point(x + (u * width) / 2, z + (v * length) / 2)),
    })
  }
  volume(w / 2, 156.9, 30.8, 25.8, bottom, top, white)
  volume(w / 2, 72.3, 6.4, 143.6, roof + 6.4, roof + 10.8, cream)
  for (let i = 0; i < 6; i++) {
    const z = 12 + i * 24
    shape.box(iron, w / 2, roof + 3.2, z, 2, 6.4, 2, 'alloy')
    shape.ring(cream, roof + 6.85, 3.3, 4.25, 1.3, 'alloy', w / 2, z, 12)
  }
  for (const s of sides) {
    const x = w / 2 + s * 15.58
    for (const z of [148, 157, 165]) {
      shape.box(steel, x, top - 31, z, 0.55, 61, 0.8, 'alloy')
      for (let i = 0; i < 11; i++)
        shape.box(glass, x + s * 0.16, top - 4.5 - 5.2 * i, z + 1.6, 0.3, 1.94, 1.7, 'alloy')
    }
    shape.box(steel, w / 2 + s * 5, top - 30, 170, 2, 59, 0.62, 'alloy')
    for (let j = 0; j < 16; j++)
      shape.box(
        j % 4 === 0 ? red : steel,
        w / 2 + s * 3.23,
        roof + 8.8,
        5 + j * 8.8,
        0.2,
        3.6,
        6.9,
        'alloy',
      )
  }
  for (const item of shape.finish().children) {
    const mesh = item as T.Mesh
    const geom = mesh.geometry
    const { position, color, normal } = geom.attributes
    const trim = mesh.name.endsWith('alloy')
    const start = g.positions.length / 3
    for (let j = 0; j < position.count; j++) {
      const x = position.getX(j),
        y = position.getY(j),
        z = position.getZ(j)
      const p = point(x, z)
      g.positions.push(p.x, y, p.z)
      const gain = trim ? 1 : y < base ? 2.28 : 3.88
      g.colors.push(gain * color.getX(j), gain * color.getY(j), gain * color.getZ(j))
      g.uv.push(Math.abs(normal.getX(j)) > 0.7 ? z : x, Math.abs(normal.getY(j)) > 0.7 ? z : y)
    }
    const indices = geom.getIndex()!
    for (let i = 0; i < indices.count; i++) g.faces[trim ? 5 : 4].push(start + indices.getX(i))
    geom.dispose()
  }
}

// A pinched bulb bow, broad midships, rounded transom and submerged keel.
// Each station runs from the forward stem (-Z) toward the stern.
function hull(g: Fabric, length: number, beam: number, freeboard: number, paint: number) {
  const stations = [
    [-0.5, 0.012],
    [-0.477, 0.33],
    [-0.433, 0.73],
    [-0.36, 0.94],
    [-0.25, 1],
    [0.28, 1],
    [0.411, 0.98],
    [0.474, 0.92],
    [0.5, 0.75],
  ]
  const cells = stations.length - 1
  const xy = (i: number) => stations[Math.round(i * cells)]
  const course = (s: number, y: number, scale: number, u: number) => {
    const [z, width] = xy(u)
    return V(
      s * width * beam * 0.5 * scale,
      y * (1 + (y > 0 ? Math.max(0, -z - 0.37) * 1.3 : 0)),
      z * length * scale,
    )
  }
  const layers = [
    [0, -freeboard * 0.56, 0.8],
    [red, freeboard * 0.11, 0.985],
    [paint, freeboard * 0.91, 1],
    [white, freeboard, 1],
  ]
  for (const s of sides) {
    for (let j = 1; j < layers.length; j++) {
      g.skin(
        layers[j][0],
        cells,
        1,
        (u, v) => {
          const [, y, r] = layers[j - 1 + v]
          return course(s, y, r, s > 0 ? u : 1 - u)
        },
        'paint',
      )
    }
    g.skin(
      s === 1 ? 0xb4afa0 : rubber,
      cells,
      1,
      (u, v) =>
        course(s * (2 * v - 1), s === 1 ? freeboard : -freeboard * 0.56, s === 1 ? 1 : 0.8, u),
      'paint',
    )
    for (let j = 1; j < layers.length; j++)
      g.skin(
        layers[j][0],
        1,
        1,
        (u, v) => {
          const [, y, r] = layers[j - 1 + v]
          return course(s * (1 - 2 * u), y, r, s === 1 ? 1 : 0)
        },
        'paint',
      )
  }
}
function liner(g: Fabric, t: Fabric) {
  hull(g, 290, 37, 13, 0x1d334a)
  const rnd = random(91)
  // Carry a curved glass nose around the forward observation decks. Each
  // upper promenade steps back at the stern, exposing a little terrace.
  function deck(color: number, y: number, h: number, bow: number, aft: number, w: number) {
    const outline = new T.Shape()
    outline.moveTo(-w, -aft + 4)
    outline.quadraticCurveTo(-w, -aft, -w + 4, -aft)
    outline.lineTo(w - 4, -aft)
    outline.quadraticCurveTo(w, -aft, w, -aft + 4)
    outline.lineTo(w, -bow - 10)
    outline.quadraticCurveTo(w, -bow, 0, -bow)
    outline.quadraticCurveTo(-w, -bow, -w, -bow - 10)
    outline.closePath()
    const slab = new T.ExtrudeGeometry(outline, { depth: h, curveSegments: 3, bevelEnabled: false })
    g.place(slab.rotateX(-Math.PI / 2), color, V(0, y, 0))
  }
  deck(white, 13, 6, -119, 126, 16.75)
  for (let j = 0; j < 8; j++) {
    const y = 19 + j * 3.03,
      bow = -109 + Math.max(0, j - 5) * 5,
      aft = 123 - j * 2.8
    const d = aft - bow,
      center = (aft + bow) / 2
    deck(white, y, 0.82, bow - 5, aft, 17.15)
    deck(0x284c5a, y + 0.82, 2.21, bow - 4, aft - 0.52, 16.2)
    for (const s of sides) {
      t.box(white, s * 17.11, y + 1.45, center + 0.5, 0.11, 0.125, d - 9)
      t.box(white, s * 17.1, y + 1.13, bow + 5, 0.11, 0.78, 0.19)
      t.box(white, s * 17.1, y + 1.13, aft - 4, 0.11, 0.78, 0.19)
      t.box(white, s * 12, y + 1.08, aft - 0.05, 0.14, 0.75, 0.15)
      t.box(white, s * 6, y + 1.08, aft - 0.05, 0.14, 0.75, 0.15)
      t.box(cream, s * 6, y + 1.43, aft - 0.05, 12.5, 0.11, 0.12)
      for (let k = bow + 6; k < aft - 4; k += 5.1) {
        t.box(cream, s * 16.65, y + 1.88, k, 1.08, 2.2, 0.135)
        if (rnd() < 0.19)
          t.box(0xf9cf91, s * 16.26, y + 1.84, k + 1.45, 0.13, 1.45, 1.9, 'interior')
      }
    }
  }
  for (const s of sides) {
    for (let j = 0; j < 9; j++) {
      const z = -72 + j * 18.6
      t.box(iron, s * 17.9, 16.1, z, 1.4, 3, 16.2)
      const cradle = V(s * 18.5, 15.51, z)
      t.place(
        new T.CylinderGeometry(1, 0.65, 1.85, 10),
        0xea6421,
        cradle,
        'paint',
        undefined,
        V(1.72, 1, 7.94),
      )
      t.box(white, s * 18.5, 16.72, z, 3.03, 0.6, 11.94)
      t.box(iron, s * 18.5, 16.31, z, 3.25, 0.42, 9.66)
    }
    for (let k = -71; k < 96; k += 4.6) t.box(0x9aaea9, s * 18.54, 9.7, k, 0.12, 1.23, 1.95)
    t.box(0xffc476, s * 17.2, 22.5, 4, 0.12, 0.12, 204, 'light')
    t.box(0xffc476, s * 16.49, 42.95, 2, 0.11, 0.13, 187, 'light')
    t.beam(rubber, V(15, 10, s * 112), V(24, 6, s * 136), 0.072)
  }
  deck(white, 42.99, 0.84, -105, 105, 16.7)
  deck(white, 38.94, 3.42, -113, -91, 20.5)
  deck(glass, 40.45, 1.61, -113.25, -90.9, 20.67)
  g.box(white, 0, 45.27, -69, 25, 3.13, 46)
  t.box(glass, 0, 45.89, -69, 25.1, 1.37, 46.15)
  for (const x of [-9, 9]) {
    t.ring(white, 49.2, 1.44, 1.9, 5, 'paint', x, -61, 10)
    t.place(new T.SphereGeometry(3.4, 12, 8), white, V(x, 52, -61))
  }
  const rake = new T.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.3)
  g.place(
    new T.CylinderGeometry(0.78, 1, 16.5, 16),
    0xad442c,
    V(0, 49.8, 57),
    'paint',
    rake,
    V(7.4, 1, 12),
  )
  g.place(
    new T.CylinderGeometry(0.76, 0.83, 3.6, 16),
    iron,
    V(0, 57.2, 59.3),
    'paint',
    rake,
    V(7.4, 1, 12),
  )
  for (const x of [-2.65, 2.65])
    for (const z of [55.8, 61.4]) t.ring(rubber, 58.9, 1.91, 1.91, 5.2, 'paint', x, z, 10)
  for (const s of sides) {
    t.beam(white, V(0, 59, -77), V(s * 16.5, 43, -91), 0.072)
    t.beam(white, V(0, 56, -77), V(s * 16, 43, -54), 0.072)
    for (const z of [-122, 131]) t.ring(iron, 14.21, 0.89, 1.3, 1.55, 'paint', s * 8, z, 10)
    t.box(cream, s * 14, 14.36, 131, 0.28, 1.5, 14.4)
    t.box(cream, s * 7, 14.36, 138, 14.4, 1.5, 0.22)
    t.box(s > 0 ? 0x49ffe4 : 0xff4545, s * 20.52, 41.9, -96, 0.34, 0.45, 0.92, 'light')
  }
  for (const z of [-25, 7]) {
    t.box(cream, 0, 44.31, z, 13, 0.96, 23)
    t.box(0x309ca8, 0, 44.84, z, 11, 0.11, 21)
  }
  for (const s of sides)
    for (let z = -37; z <= 34; z += 3) {
      t.box(0x628698, s * 11, 44.22, z, 3, 0.71, 1.3)
      t.box(white, s * 12.21, 44.86, z, 0.64, 1.45, 1.3, 'paint', 0, 0, -s * 0.31)
    }
  t.beam(white, V(0, 46, -80), V(0, 63, -76), 0.31)
  t.box(0xff5951, 0, 63, -76, 0.56, 0.5, 0.56, 'light')
  g.beam(white, V(16, 12, 2), V(51, 12, 4), 3.3, 'paint', 4.4)
  t.beam(glass, V(16, 12.48, 2), V(51, 12.48, 4), 3.42, 'paint', 1.32)
}

function trawler(g: Fabric, t: Fabric, paint: number) {
  hull(g, 86, 16, 6.8, paint)
  g.box(white, 0, 9.2, -11, 14, 5, 42)
  g.box(cream, 0, 13.35, -18, 13, 3.42, 16)
  g.box(white, 0, 16.7, -18, 17, 3.42, 11)
  g.box(glass, 0, 17, -18, 17.22, 1.65, 11.2)
  g.box(paint, 0, 15.45, -2, 6, 8.1, 5)
  t.box(rubber, 0, 19.41, -2, 6.13, 1.27, 5.1)
  for (const s of sides) {
    for (let z = -28; z < 7; z += 3) t.box(glass, 7.06 * s, 10.4, z, 0.2, 1, 1.38)
    t.beam(steel, V(s * 6, 7, 21), V(s * 6, 19, 34), 0.51)
    t.beam(amber, V(s * 6, 7, 37), V(s * 6, 19, 34), 0.62)
    t.beam(white, V(s * 3, 18, -18), V(0, 27, -16), 0.24)
    t.beam(iron, V(0, 27, -16), V(s * 6, 19, 34), 0.085)
  }
  t.beam(amber, V(-7, 19, 34), V(7, 19, 34), 0.6)
  t.beam(white, V(-4, 24, -16), V(4, 24, -16), 0.17)
  t.box(0xffc884, 0, 27, -16, 0.45, 0.42, 0.45, 'light')
  for (const z of [14, 20, 26]) t.box(0x487a68, 0, 7.9, z, 8, 2.34, 5.6)
}

function fishPier(g: Fabric, t: Fabric) {
  // The coastline omits the east finger. Span the water with a real, solid
  // deck, starting inside the mapped apron and leaving both channels open.
  for (let j = 0; j < 12; j++) g.box(0x817e76, 739, 3.6, 374.5 + j * 50.5, 96, 2.78, 50.5)
  for (const [x, z, w, d] of [
    [758, 604, 37, 150],
    [747, 803, 50, 206],
  ]) {
    g.box(0xb1bab9, x, 13, z, w, 16, d)
    g.box(white, x, 21.38, z, w + 1.2, 0.88, d + 1)
    for (const s of sides) {
      t.box(navy, x + s * (w * 0.5 + 0.02), 17.3, z, 0.22, 2.61, d)
      for (let k = z - d / 2 + 6; k < z + d / 2; k += 11) {
        t.box(iron, x + s * (w * 0.5 + 0.03), 8.2, k, 0.29, 6.46, 6)
        t.box(0x8d9c9e, x + s * (w * 0.5 + 0.19), 8.1, k, 0.06, 6.18, 5.17)
        t.box(amber, x + s * (w * 0.5 + 0.38), 6.4, k + 2.62, 0.35, 2.8, 0.43)
      }
    }
    for (let i = z - d * 0.41; i < z + d * 0.43; i += 19) {
      t.box(steel, x, 22.61, i, 8, 1.8, 5.2)
      t.box(cream, x, 23.58, i, 8.1, 0.25, 5.3)
    }
  }
  for (let j = 0; j < 5; j++) {
    const z = 393 + j * 27
    for (let i = 0; i < 8; i++) {
      const x = 736 + i * 5.89
      const c = [white, 0x94624d, 0x517771, 0x4e6a86, cream, 0xac4938][(j * 5 + i * 7) % 6]
      const n = (i + 2 * j) % 4 === 0 ? 2 : 1
      for (let k = 0; k < n; k++) {
        const y = 6.3 + k * 2.59
        g.box(c, x, y, z, 2.44, 2.59, 12.19)
        t.box(cream, x, y, z + 6.14, 2.24, 2.35, 0.22)
        for (const s of sides) t.box(steel, x + s * 0.54, y, z + 6.28, 0.1, 2.27, 0.1)
      }
    }
  }
  for (let k = 0; k < 15; k++) {
    const z = 390 + k * 38
    t.box(0xebbb4a, 706, 5.03, z, 0.27, 0.06, 17)
    if (k % 2 === 1) {
      t.box(steel, 717, 14.7, z, 0.37, 19.5, 0.37)
      t.box(rubber, 717, 24.47, z, 5.1, 0.52, 0.84)
      t.box(0xffdfa0, 717, 24.16, z, 4.9, 0.13, 0.72, 'light')
    }
  }
}

function quay(g: Fabric, t: Fabric, x: number, start: number, end: number) {
  for (let z = start; z < end; z += 18) {
    const d = Math.min(end - z, 18)
    g.box(0x74716a, x, 1.94, z + d / 2, 1.87, 6.56, d)
    t.box(0x7a7157, x, 0.74, z + d / 2, 2.08, 1.4, d)
    t.box(rubber, x, 2.34, z, 3.24, 5.67, 1.16)
    t.box(amber, x, 5.24, z, 2.3, 0.25, 2.3)
    t.box(iron, x, 5.89, z, 0.73, 1.29, 0.73)
    t.box(amber, x, 6.56, z, 1.35, 0.17, 1.15)
    if (x > 650) g.box(iron, x, 0, z, 0.92, 6.1, 0.92)
  }
}

function grainPier(g: Fabric, t: Fabric) {
  // One linked gallery follows the dog-leg from the headhouse to the
  // south-east loading gantries, above the public path and then the bay.
  function bridge(ax: number, az: number, bx: number, bz: number) {
    const yaw = Math.atan2(bx - ax, bz - az),
      length = Math.hypot(bx - ax, bz - az)
    g.box(cream, (ax + bx) / 2, 39, (az + bz) / 2, 6.4, 4.5, length, 'paint', yaw)
    t.box(iron, (ax + bx) / 2, 41.38, (az + bz) / 2, 6.61, 0.45, length, 'paint', yaw)
    t.beam(amber, V(ax, 42.35, az), V(bx, 42.35, bz), 0.14)
  }
  bridge(1458, 1038, 1425, 1215)
  bridge(1425, 1215, 1524, 1304)
  for (const [x, z] of [
    [1440, 1158],
    [1425, 1215],
    [1450, 1237],
    [1475, 1260],
    [1499, 1282],
    [1524, 1304],
  ]) {
    g.box(iron, x, 4.15, z, 12, 2.4, 12)
    for (const s of sides)
      for (const q of sides) {
        const u = x + 4.5 * s,
          v = z + 4.5 * q
        g.box(steel, u, 16, v, 0.97, 44, 0.97)
        for (let j = 0; j < 4; j++) {
          const y = 5.2 + 7.9 * j
          t.beam(0x929c97, V(u, y, v), V(x - 4.5 * s, y + 7.9, v), 0.155)
          t.beam(0x929c97, V(u, y, v), V(u, y + 7.9, z - 4.5 * q), 0.155)
        }
      }
    g.box(white, x, 39, z, 10, 6.6, 10)
    t.box(steel, x, 42.4, z, 10.3, 0.5, 10.3)
    t.box(0xff8150, x, 42.9, z, 0.6, 0.56, 0.6, 'light')
    if (z >= 1215) {
      g.beam(cream, V(x, 37, z), V(x - 14, 21, z + 15), 1.4)
      t.beam(iron, V(x, 41, z), V(x - 14, 21, z + 15), 0.18)
      t.ring(steel, 18.5, 1.63, 1.42, 6, 'paint', x - 14, z + 15, 10)
    }
  }
  g.box(white, 1425, 45.4, 1215, 10, 6.18, 10)
  g.beam(iron, V(1425, 4.3, 1215), V(1524, 4.3, 1304), 1.11, 'paint', 5.1)
  for (const [x, z, dx, dz] of [
    [1425, 1215, -65, -66],
    [1524, 1304, 76, 33],
  ]) {
    g.beam(steel, V(x, 5, z), V(x + dx, 5, z + dz), 0.78, 'paint', 1.7)
    for (let j = 1; j <= 5; j++) g.box(iron, x + (dx * j) / 5, 0, z + (dz * j) / 5, 1.25, 10, 1.25)
  }
}

function bulker(g: Fabric, t: Fabric) {
  hull(g, 201, 32, 10, 0x25527c)
  for (let j = 0; j < 5; j++) {
    const z = -64 + j * 30
    g.box(0x8f4a36, 0, 10.65, z, 23, 1.42, 25)
    t.box(0x3b3530, 0, 11.41, z, 21.5, 0.18, 23.5)
    for (const s of sides) t.box(red, 12 * s, 13.62, z, 1.3, 6.36, 24.85)
    if (j < 4) {
      g.box(cream, 0, 19, z + 15, 2.75, 18, 3.38)
      t.beam(cream, V(0, 25, z + 15), V(0, 29, z + 39), 0.64)
      t.beam(iron, V(0, 29, z + 15), V(0, 29, z + 39), 0.087)
    }
  }
  g.box(white, 0, 18, 81, 18, 16, 19)
  g.box(white, 0, 28, 77, 29, 4.45, 8.5)
  t.box(glass, 0, 28.78, 77, 29.2, 1.68, 8.7)
  g.box(navy, 0, 30, 89, 6, 10, 5)
  t.box(rubber, 0, 35, 89, 6.2, 2.29, 5.21)
  for (const s of sides) {
    for (let i = 0; i < 4; i++) t.box(glass, 9.06 * s, 13.4 + i * 3.5, 80, 0.23, 1.14, 12)
    t.box(0xed6129, 10.21 * s, 16.44, 85, 2.55, 3.4, 7.3)
  }
  t.ring(white, 34, 0.23, 0.42, 8, 'paint', 0, 76, 8)
  t.box(0xffc176, 0, 38, 76, 0.62, 0.6, 0.6, 'light')
}

export function smithCove(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'Smith Cove'
  root.position.set(origin.x, 0, origin.z)
  root.rotation.y = -Math.PI / 6
  scene.add(root)
  // Only trim can disappear. The solid surfaces stay available to both
  // landmarkCollision and the water reflection pass at any quality.
  const details: { group: T.Group; bounds: T.Box3 }[] = []
  function build(
    name: string,
    x: number,
    z: number,
    yaw: number,
    draw: (g: Fabric, t: Fabric) => void,
  ) {
    const body = new Fabric(root),
      trim = new Fabric(root)
    for (const part of [body, trim]) {
      part.root.name = name
      part.root.position.set(x, 0, z)
      part.root.rotation.y = yaw
    }
    draw(body, trim)
    body.finish()
    for (const mesh of trim.finish().children) mesh.userData.campusSolid = false
    trim.root.updateWorldMatrix(true, true)
    details.push({ group: trim.root, bounds: new T.Box3().setFromObject(trim.root) })
  }
  build('Smith Cove cruise liner', 450, 803, 0, liner)
  build('Pier 91', 0, 0, 0, (g, t) => {
    quay(g, t, 474, 390, 958)
    quay(g, t, 587, 391, 958)
  })
  build('Pier 90', 0, 0, 0, (g, t) => {
    fishPier(g, t)
    quay(g, t, 691, 385, 956)
    quay(g, t, 787, 348, 956)
  })
  build('West trawler', 679, 663, 0, (g, t) => trawler(g, t, navy))
  build('East trawler', 800, 583, Math.PI, (g, t) => trawler(g, t, red))
  build('Terminal 86 grain pier', 0, 0, 0, grainPier)
  build('Grain carrier', 1453, 1282, Math.atan2(99, 89), bulker)
  root.userData.updateTerrain = (eye: T.Vector3, quality: number) => {
    const limit = [450, 760, 1150, 1700][quality]
    for (const { group, bounds } of details) group.visible = bounds.distanceToPoint(eye) < limit
  }
  return root
}
