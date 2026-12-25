// Ballard Bridge in closed / road service configuration. The local frame
// runs east, NAVD88 up, south. See docs/asset-library/ballard.md for sources.
import * as T from 'three'
import { Fabric, lettering, V } from './campus-kit.ts'
import { asphaltTexture, concreteTexture } from './streetTextures.ts'
import { clamp, grid, random, terrainHeight } from './world.ts'

export const ballardCenter = grid(47.659812, -122.376219)
const leaf = 33.22,
  joint = 44.61
const north = -288,
  south = 604
const green = 0x729476,
  edge = 0x9cb397,
  iron = 0x465e52,
  shadow = 0x283936
const cement = 0xbbb6aa,
  dark = 0x585952,
  ivory = 0xf0ede0
const signs = [-1, 1]
// Median deck elevations at stations along the axis. Use a pair of straight
// leaves with a small rise to the center lock, then separate approach grades.
const stations = [
  [north, 15.11],
  [-261, 16.27],
  [-224, 17.75],
  [-167, 18.91],
  [-89, 20.46],
  [-joint, 21.22],
  [-leaf, 21.16],
  [0, 21.32],
  [leaf, 21.16],
  [joint, 21.22],
  [100, 20.91],
  [250, 20.3],
  [400, 19.68],
  [505, 19.26],
  [560, 18.91],
  [south, 18.52],
]

/** One indexed batch per material. Expand the many repeated steel members
 * directly, without creating thousands of scene nodes or temporary meshes. */
class Panels {
  xyz: number[] = []
  uv: number[] = []
  color: number[] = []
  faces: number[] = []
  tint = new T.Color()
  face(c: number, a: T.Vector3, b: T.Vector3, d: T.Vector3, e: T.Vector3) {
    const n = this.xyz.length / 3
    this.tint.setHex(c)
    // Continuous planar coordinates across the roadway, sidewalk panels
    // and pilasters prevent a visible texture restart at every expansion joint.
    const up =
      Math.abs(a.y - b.y) < 0.05 * a.distanceTo(b) && Math.abs(a.y - e.y) < 0.05 * a.distanceTo(e)
    const east = Math.abs(a.x - d.x) > Math.abs(a.z - d.z)
    for (const p of [a, b, d, e]) {
      this.xyz.push(p.x, p.y, p.z)
      this.color.push(this.tint.r, this.tint.g, this.tint.b)
      this.uv.push(up || east ? p.x : p.z, up ? p.z : p.y)
    }
    this.faces.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  // Cross sections in perimeter order. The end sections can differ in
  // width, grade or offset, including the flared northern approach.
  join(c: number, a: T.Vector3[], b: T.Vector3[]) {
    this.face(c, a[0], a[3], a[2], a[1])
    this.face(c, b[0], b[1], b[2], b[3])
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.face(c, a[i], a[j], b[j], b[i])
    }
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const section = (t: number) => [
      V(x - w / 2, y - h / 2, t),
      V(x + w / 2, y - h / 2, t),
      V(x + w / 2, y + h / 2, t),
      V(x - w / 2, y + h / 2, t),
    ]
    this.join(c, section(z - d / 2), section(z + d / 2))
  }
  beam(c: number, a: T.Vector3, b: T.Vector3, w: number, h = w) {
    const axis = b.clone().sub(a).normalize()
    const across = Math.abs(axis.x) < 0.95 ? V(1, 0, 0) : V(0, 0, 1)
    const up = V(0, 0, 0).crossVectors(axis, across).normalize()
    across.crossVectors(up, axis).multiplyScalar(w / 2)
    up.multiplyScalar(h / 2)
    const section = (p: T.Vector3) => [
      p.clone().sub(across).sub(up),
      p.clone().add(across).sub(up),
      p.clone().add(across).add(up),
      p.clone().sub(across).add(up),
    ]
    this.join(c, section(a), section(b))
  }
  finish(root: T.Group, name: string, solid: boolean, map?: T.Texture, lit = false) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    g.setIndex(this.faces)
    g.computeVertexNormals()
    const mat = lit
      ? new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
      : new T.MeshStandardMaterial({
          vertexColors: true,
          roughness: map ? 0.86 : 0.58,
          metalness: map ? 0.015 : 0.19,
          map: map ?? null,
        })
    // The source concrete tile is a dark, stained floor. Adjust its
    // reflectance for pale cast concrete without modifying the shared maps.
    if (map && map === concreteTexture()) mat.color.setRGB(3.8, 4.3, 5.1)
    else if (map && map === asphaltTexture()) mat.color.setRGB(1.95, 2, 2.04)
    else if (!lit) mat.color.setRGB(1.32, 1.36, 1.38)
    const m = new T.Mesh(g, mat)
    m.name = name
    m.userData.campusSolid = solid
    root.add(m)
    return m
  }
}

// The underwater supports are approximate. Bury their toes in the simulated
// canal bed so the divers' view and the solid geometry remain continuous.
const embed = -16

// Concrete counterweight houses and angled timber guide walls.
function machinery(masonry: Panels, steel: Panels, trim: Panels, lights: Panels) {
  const rand = random(1917)
  for (const end of signs) {
    const z = 37.6 * end
    masonry.box(0xc3bbae, 0, 9.54, z, 16.72, 21.18, 13.9)
    masonry.box(0x998d75, 0, 1.3, z, 16.94, 3.54, 14.05)
    masonry.box(0x807b6d, 0, 0.52, z, 17.02, 1.68, 14.14)
    masonry.box(0xe6d9c0, 0, 19.63, z, 17.4, 1.12, 14.04)
    masonry.box(0xd3c8b1, 0, 18.73, z, 17.03, 0.33, 14.13)
    for (const side of signs) {
      // Each cap bears on two rows of piles. Leave a swimmable gap
      // between the rows all the way out to the navigation channel.
      for (const row of [2.65, 6.65]) {
        const column = side * row
        masonry.box(cement, column, -1.28, z, 1.93, 0.57, 13.26)
        for (const dz of [-5.45, 0, 5.45])
          masonry.box(dark, column, (embed - 1.4) / 2, z + dz, 1.32, -1.4 - embed, 1.48)
      }
      const x = 8.42 * side
      for (const k of signs) {
        masonry.beam(0xc5bdab, V(x * 1.046, 0, z + 5.86 * k), V(x, 19, z + 5.8 * k), 1.27, 1.67)
        masonry.box(0xe1d5bd, x, 18.28, z + 5.8 * k, 1.5, 0.5, 2.2)
      }
      // Recessed name panel and rust stains below the machinery galleries.
      masonry.box(0xa39784, x, 16.79, z, 0.24, 3.6, 6.18)
      masonry.box(0xe2dac7, x * 1.017, 16.84, z, 0.26, 2.94, 5.8)
      for (const h of [15.22, 18.4]) masonry.box(0xe4d9c2, x, h, z, 0.91, 0.24, 6.62)
      for (let j = 0; j < 9; j++) {
        const h = 1 + 5.5 * rand()
        trim.box(
          0x807665,
          8.372 * side,
          15.1 - h / 2,
          z + (rand() - 0.5) * 5,
          0.032,
          h,
          0.04 + rand() * 0.14,
        )
      }
      const a = V(9.7 * side, 0, 28.58 * end),
        b = V(18.4 * side, 0, 28.58 * end),
        c = V(29.6 * side, 0, 34.24 * end)
      for (const [from, to] of [
        [a, b],
        [b, c],
      ]) {
        for (let j = 0; j < 6; j++) {
          const p = from.clone().lerp(to, j / 6)
          steel.box(0x45392e, p.x, (2.87 + embed) / 2, p.z, 0.54, 2.87 - embed, 0.54)
          trim.box(0xad9981, p.x, 2.88, p.z, 0.58, 0.1, 0.58)
        }
        for (const level of [0.53, 1.15, 1.77, 2.4]) {
          const batch = level === 2.4 ? steel : trim
          batch.beam(0x5f4b36, from.clone().setY(level), to.clone().setY(level), 0.44, 0.38)
        }
      }
      steel.beam(0x564638, a, V(a.x, 0, 43 * end), 0.58, 3.32)
      trim.box(0x593b32, b.x, 3.28, b.z, 0.17, 1.94, 0.17)
      lights.box(0xff4a2a, b.x, 4.29, b.z, 0.35, 0.35, 0.35)
    }
  }
}

function leaves(steel: Panels, trim: Panels, lights: Panels) {
  for (const end of signs) {
    for (const side of signs) {
      const x = side * 6.72
      const lower = (t: number) => V(x, 19.52 - 4.86 * t * t - 1.15 * t, leaf * t * end)
      const crown = (t: number) => V(x, 24.22 - 0.29 * t, (0.06 + t * 40.4) * end)
      // Each leaf is an independent half arch. A deep riveted lower chord
      // follows the curve from the center lock to its trunnion.
      for (let j = 0; j < 9; j++) {
        const p = lower(j / 9),
          q = lower((j + 1) / 9)
        steel.beam(green, p, q, 0.68, 0.68)
        for (const dy of [-0.34, 0.34])
          trim.beam(edge, p.clone().add(V(0, dy, 0)), q.clone().add(V(0, dy, 0)), 0.79, 0.066)
        steel.beam(green, q, V(x, 23.79, q.z), 0.39, 0.36)
        const top = V(x, 23.9, p.z)
        steel.beam(green, top, V(x, 20.74, q.z), 0.32, 0.31)
        if (j > 1) steel.beam(iron, V(x, 20.73, p.z), q, 0.26, 0.31)
        trim.box(edge, x, 21.39, q.z, 0.63, 0.82, 0.76)
        trim.box(green, x, q.y + 0.27, q.z, 0.75, 0.59, 0.78)
        trim.beam(iron, V(x * 0.95, 20.22, p.z), V(-x * 0.95, 20.22, q.z), 0.16, 0.16)
        trim.beam(iron, V(x, p.y, p.z), V(x * 0.88, q.y, q.z), 0.12, 0.14)
        trim.beam(iron, V(x * 0.88, p.y, p.z), V(x, q.y, q.z), 0.12, 0.14)
        if (side === 1) steel.box(shadow, 0, 20.52, q.z, 16.93, 0.47, 0.29)
      }
      steel.beam(green, crown(0), crown(1), 0.88, 0.45)
      trim.beam(edge, crown(0).add(V(0, 0.26, 0)), crown(1).add(V(0, 0.26, 0)), 0.96, 0.085)
      steel.beam(green, crown(1), V(x, 21.28, 43.67 * end), 0.76, 0.57)
      for (const t of [0, 0.9]) steel.beam(green, crown(t), V(x, 20.88, crown(t).z), 0.58, 0.46)
      for (const s of signs) {
        const rim = x + s * 0.45
        for (let j = 0; j < 40; j++) {
          const p = crown((j + 0.5) / 40)
          trim.box(edge, rim, p.y, p.z, 0.056, 0.28, 0.069)
        }
      }
      steel.box(iron, x, 14.05, 30.66 * end, 1.82, 2.46, 1.58)
      trim.box(0x303c3c, x, 14.05, 29.77 * end, 1.31, 1.26, 0.28)
      trim.box(edge, x, 20.84, 1.5 * end, 1.4, 0.12, 0.08)
    }
  }
  for (const side of signs) lights.box(0x80ffb3, side * 7.52, 19.68, 0, 0.37, 0.26, 0.32)
}

function tender(parent: T.Group, trim: Panels, lights: Panels) {
  const g = new Fabric(parent)
  g.root.name = 'Ballard Bridge'
  const x = 9.57,
    z = 43.85
  g.box(green, x, 22.8, z, 1.38, 5.8, 1.64)
  g.box(iron, x, 25.27, z, 4.54, 0.24, 5.44)
  g.box(edge, x, 25.56, z, 4.3, 0.38, 5.21)
  g.box(green, x, 26.17, z, 4.12, 0.93, 4.89)
  g.box(0x324754, x, 27.48, z, 4.03, 1.72, 4.81, 'pane')
  g.box(iron, x, 28.57, z, 4.9, 0.22, 5.85)
  g.box(0x9d8878, x, 28.77, z, 4.95, 0.17, 5.87)
  for (const side of signs) {
    trim.beam(green, V(x, 23.74, z), V(x + side * 1.95, 25.28, z), 0.31)
    for (let j = -2; j <= 2; j++) {
      trim.box(edge, x + side * 2.03, 27.5, z + j * 1.19, 0.13, 1.93, 0.088)
      trim.box(edge, x + j, 27.5, z + side * 2.42, 0.093, 1.93, 0.12)
    }
    for (const y of [26.6, 28.31]) {
      trim.box(edge, x, y, z + side * 2.47, 4.15, 0.105, 0.19)
      trim.box(edge, x + side * 2.1, y, z, 0.19, 0.105, 4.98)
    }
    trim.box(ivory, x, 26.19, z + side * 2.48, 3.5, 0.51, 0.069)
    if (typeof document !== 'undefined')
      lettering(
        g.root,
        'BALLARD BRIDGE',
        x,
        26.19,
        z + side * 2.52,
        3.32,
        0.46,
        side < 0 ? Math.PI : 0,
        '#1f3535',
      )
    lights.box(0xffdfa5, x, 28.37, z + side * 2.52, 3.66, 0.055, 0.072)
  }
  g.beam(iron, V(x, 28.82, z), V(x, 30.64, z), 0.045)
  lights.box(0xff7840, x, 30.65, z, 0.14, 0.15, 0.14)
  for (const side of signs) {
    const sx = x + side * 0.58
    g.beam(green, V(sx, 21.21, 35.58), V(sx, 25.22, 41.73), 0.19, 'paint', 0.15)
    for (const y of [0.5, 1.04])
      trim.beam(edge, V(sx, 21.21 + y, 35.58), V(sx, 25.22 + y, 41.73), 0.061)
    for (let j = 0; j <= 4; j++) trim.box(edge, sx, 21.76 + j, 35.58 + j * 1.54, 0.07, 1.08, 0.07)
  }
  for (let j = 0; j < 20; j++)
    trim.box(iron, x, 21.31 + j * 0.201, 35.74 + j * 0.305, 1.18, 0.085, 0.32)
  g.finish()
}

function lamps(trim: Panels, lights: Panels, z: number, x: number, y: number) {
  const side = Math.sign(x)
  trim.box(green, x, y + 4.88, z, 0.16, 9.76, 0.16)
  trim.box(iron, x, y + 0.5, z, 0.34, 1.27, 0.32)
  for (let j = 0; j < 4; j++) {
    const point = (t: number) => V(x - side * 2.69 * t, y + 8.61 + 3.41 * t - 2.53 * t * t, z)
    trim.beam(green, point(j / 4), point((j + 1) / 4), 0.117)
  }
  const tip = x - side * 2.82
  trim.box(iron, tip, y + 9.48, z, 0.81, 0.21, 0.4)
  lights.box(0xffdda2, tip, y + 9.35, z, 0.76, 0.091, 0.38)
}

// Wire-supported warning signals, raised gates and a stop line on each
// approach to the drawspan. The green lamp faces approaching traffic.
function gates(steel: Panels, trim: Panels, lights: Panels, height: (z: number) => number) {
  function signal(x: number, y: number, z: number, dir: number, on: boolean) {
    const lamp = on ? lights : trim
    for (let i = 0; i < 12; i++) {
      const angle = (2 * Math.PI) / 12
      const p = (k: number, r: number, d: number) =>
        V(x + Math.cos(k * angle) * r, y + Math.sin(k * angle) * r, z + dir * d)
      const j = i + dir
      trim.face(0x646864, p(i, 0.127, 0), p(i, 0.157, 0), p(j, 0.157, 0), p(j, 0.127, 0))
      if (Math.sin((i + 0.5 * dir) * angle) > -0.54)
        trim.face(0x232a28, p(i, 0.155, 0), p(i, 0.155, 0.19), p(j, 0.155, 0.19), p(j, 0.155, 0))
      lamp.face(
        on ? 0x42ff98 : 0x292d2b,
        p(i, 0.128, 0.005),
        p(j, 0.128, 0.005),
        p(j, 0.062, 0.016),
        p(i, 0.062, 0.016),
      )
    }
    lamp.box(on ? 0xc0ffbf : 0x222727, x, y, z + dir * 0.005, 0.13, 0.13, 0.024)
  }
  for (const dir of signs) {
    const end = dir * 50.9
    for (const side of signs) {
      const x = side * 8.03
      steel.box(green, x, 25.9, end, 0.17, 9.35, 0.17)
      steel.box(iron, x, 21.82, end, 0.51, 1.53, 0.68)
      trim.box(steelGray, x, 27.19, end, 0.19, 6.67, 0.21)
      for (let i = 0; i < 7; i++) trim.box(0xd53f33, x, 24.3 + i * 0.9, end, 0.2, 0.44, 0.22)
      trim.box(0x171e1d, x, 24.51, end + dir * 0.28, 0.44, 1.29, 0.34)
      for (let j = 0; j < 3; j++) signal(x, 24.15 + j * 0.36, end + dir * 0.46, dir, j === 0)
    }
    trim.box(iron, 0, 28.23, end, 16.08, 0.044, 0.044)
    trim.box(0x212829, dir * 3.2, 27.77, end, 1.54, 0.57, 0.44)
    for (const k of [-1, 0, 1])
      signal(dir * (3.2 + 0.46 * k), 27.77, end + dir * 0.23, dir, k === 1)
    trim.box(ivory, dir * 3.2, height(dir * 55.3) + 0.014, dir * 55.3, 6.05, 0.021, 0.42)
  }
}
const steelGray = 0xb2b6ae

// Repeated steel grating on the two movable leaves. A filtered texture
// keeps the wire lattice from sparkling with distance.
function grating() {
  const n = 128,
    data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      z = Math.floor(i / n)
    const value = x % 16 < 3 || z % 32 < 4 ? 145 : (x + z) % 32 < 3 ? 116 : 73
    data.set([value, value + 3, value + 4, 255], 4 * i)
  }
  const map = new T.DataTexture(data, n, n)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipMapLinearFilter
  map.magFilter = T.LinearFilter
  map.repeat.set(1.6, 1.6)
  map.anisotropy = 8
  map.needsUpdate = true
  return map
}

export function ballardBridge(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'Ballard Bridge'
  root.position.set(ballardCenter.x, 0, ballardCenter.z)
  root.rotation.y = -Math.PI / 6
  root.updateMatrix()
  scene.add(root)
  const masonry = new Panels(),
    steel = new Panels(),
    trim = new Panels(),
    lights = new Panels()
  const roadway = new Panels(),
    grate = new Panels()
  const elevation = (z: number) => {
    const p = V(0, 0, z).applyMatrix4(root.matrix)
    return terrainHeight(p.x, p.z)
  }
  // Bridge data is substantially finer than the terrain DEM. Blend the
  // last part of each abutment into the terrain instead of ending in air.
  const from = north - 62,
    to = south + 80
  const profile = [[from, elevation(from) - 0.12], ...stations, [to, elevation(to) - 0.12]]
  const height = (z: number) => {
    let i = 1
    while (i < profile.length - 1 && z > profile[i][0]) i++
    const [a, h] = profile[i - 1],
      [b, k] = profile[i]
    return h + (k - h) * clamp((z - a) / (b - a), 0, 1)
  }
  // Half widths including the pedestrian paths. The east edge carries
  // the Nickerson approach and both edges flare toward NW 46th Street.
  const width = (z: number, s: number) =>
    7.92 +
    1.33 * clamp((52 - Math.abs(z)) / 8, 0, 1) +
    5.22 * clamp((-z - 164) / 107, 0, 1) +
    (s > 0 ? 5.7 * clamp((z - 496) / 105, 0, 1) : 0)
  const crossing = (z: number) => Math.abs(z) < leaf
  const cuts = [...profile.map(([z]) => z), -52, -44, 44, 52]
  for (let z = from; z < to; z += 9) if (cuts.every((a) => Math.abs(a - z) > 1)) cuts.push(z)
  cuts.sort((a, b) => a - b)
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i],
      mid = (a + b) / 2
    const opening = crossing(mid)
    const slab = opening ? grate : roadway
    const boundary = (z: number, side: number) => side * (width(z, side) - 1.54)
    const section = (z: number) => {
      const left = boundary(z, -1),
        right = boundary(z, 1),
        y = height(z)
      return [V(left, y - 0.4, z), V(right, y - 0.4, z), V(right, y, z), V(left, y, z)]
    }
    slab.join(opening ? 0xf0f2ed : 0xcccac8, section(a), section(b))
    for (const s of signs) {
      const path = (z: number) => s * (width(z, s) - 0.77)
      const span = (
        g: Panels,
        c: number,
        f: (z: number) => number,
        dy: number,
        w: number,
        h: number,
      ) => g.beam(c, V(f(a), height(a) + dy, a), V(f(b), height(b) + dy, b), w, h)
      span(masonry, 0xdcd6c7, path, -0.106, 1.58, 0.48)
      span(steel, iron, (z) => path(z) + 0.71 * s, 1.19, 0.105, 0.112)
      span(steel, green, (z) => path(z) - 0.64 * s, 1.04, 0.096, 0.108)
      for (const level of [0.47, 0.77]) {
        span(trim, green, (z) => path(z) + 0.71 * s, level, 0.063, 0.072)
        span(trim, green, (z) => path(z) - 0.64 * s, level - 0.085, 0.068, 0.062)
      }
      if (Math.abs(mid) > joint) {
        span(steel, iron, (z) => path(z) - 1.05 * s, -1.59, 0.15, 2.57)
        for (const dy of [-0.45, -2.87])
          span(trim, green, (z) => path(z) - 1.05 * s, dy, 0.61, 0.124)
        span(steel, shadow, () => s * 2.06, -1.57, 0.23, 2.49)
      }
      // Double yellow center line and outer edge stripes.
      span(trim, 0xf0bd42, () => s * 0.125, 0.009, 0.103, 0.014)
      span(trim, 0xdcdcd4, () => s * 6.16, 0.009, 0.099, 0.014)
    }
  }
  for (let z = from; z < to - 3.2; z += 12.2) {
    for (const s of signs)
      trim.beam(
        ivory,
        V(3.2 * s, height(z) + 0.013, z),
        V(3.2 * s, height(z + 3.05) + 0.013, z + 3.05),
        0.12,
        0.018,
      )
  }
  for (let z = from; z <= to; z += 3.04) {
    const y = height(z)
    for (const s of signs) {
      const edge = width(z, s)
      trim.box(green, s * (edge - 1.42), y + 0.562, z, 0.076, 1.005, 0.096)
      trim.box(
        Math.abs(z) < joint ? green : cement,
        s * (edge - 0.08),
        y + 0.66,
        z,
        0.154,
        1.18,
        0.18,
      )
    }
  }
  // Leave the Interbay rail corridor clear between the approach bents.
  for (const end of signs) {
    const limit = end < 0 ? -north : south
    for (let j = 1; j * 18.35 + joint < limit; j++) {
      const z = end * (joint + j * 18.35)
      if (z > 514 && z < 546) continue
      const y = height(z) - 2.93
      const a = -width(z, -1) + 1.12,
        b = width(z, 1) - 1.12
      masonry.box(cement, (a + b) / 2, y - 0.58, z, b - a, 1.36, 1.22)
      for (const x of [a + 1.08, 0, b - 1.08]) {
        const base = Math.abs(z) < 240 ? embed : -1.5
        masonry.box(0xd8d8cf, x, (y + base) / 2, z, 1.19, y - base, 1.09)
        masonry.box(cement, x, y - 1.44, z, 1.96, 0.56, 1.45)
        masonry.box(dark, x, 0.29, z, 1.58, 2.18, 1.58)
      }
      if (j % 2)
        for (const side of signs)
          lamps(trim, lights, z + end * 6.85, side * (width(z, side) - 0.2), height(z + end * 6.85))
    }
    for (const side of signs) lamps(trim, lights, end * 18.38, side * 8.8, 21.23)
    // Retaining walls close the spaces under the ramp extensions. Match
    // the full deck flare at each abutment, including the Nickerson slip.
    const section = (z: number) => {
      const left = -width(z, -1) + 0.28,
        right = width(z, 1) - 0.28
      const y = height(z) - 0.39
      return [V(left, 0, z), V(right, 0, z), V(right, y, z), V(left, y, z)]
    }
    const a = end < 0 ? from : south,
      b = end < 0 ? north : to
    masonry.join(cement, section(a), section(b))
  }
  machinery(masonry, steel, trim, lights)
  leaves(steel, trim, lights)
  tender(root, trim, lights)
  gates(steel, trim, lights, height)
  // A larger texture footprint on the cast surfaces than on city sidewalks.
  for (let i = 0; i < masonry.uv.length; i++) masonry.uv[i] *= 0.43
  masonry.finish(root, 'Concrete piers and sidewalks', true, concreteTexture())
  steel.finish(root, 'Bascule trusses and girders', true)
  roadway.finish(root, '15th Avenue approaches', true, asphaltTexture())
  grate.finish(root, 'Bascule deck', true, grating())
  trim.finish(root, 'Rivets, navigation fenders and markings', false).userData.bridgeTrim = true
  lights.finish(root, 'Navigation beacons and lamps', false, undefined, true)
  return { root, height, from, to }
}
