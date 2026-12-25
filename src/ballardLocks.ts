// Hiram M. Chittenden Locks. Local X follows the chamber toward Salmon
// Bay and Z runs toward the fish ladder. See docs/asset-library/locks.md.
import * as T from 'three'
import { Fabric, V } from './campus-kit.ts'
import { concreteTexture } from './streetTextures.ts'
import { grid } from './world.ts'

const origin = grid(47.66556, -122.39762)
const crest = 6.98,
  large = -27.295,
  small = -0.8
const silver = 0xbfc8c5,
  yellow = 0xfac044,
  iron = 0x354042,
  timber = 0x4b4135
const stone = 0xd8d4c6,
  rust = 0x834939,
  tide = 0x767458
const sides = [-1, 1]

function rails(g: Fabric, x: number, z: number, dx: number, dz: number, y = crest) {
  for (const h of [0.51, 1.08])
    g.beam(silver, V(x, y + h, z), V(x + dx, y + h, z + dz), 0.052, 'paint', 0.065)
  const n = Math.ceil(Math.hypot(dx, dz) / 3.65)
  for (let j = 0; j <= n; j++)
    g.box(silver, x + (dx * j) / n, y + 0.54, z + (dz * j) / n, 0.072, 1.09, 0.072)
}

function basin(wall: Fabric, detail: Fabric) {
  function quay(a: number, b: number, z: number, w: number) {
    const x = (a + b) / 2,
      d = b - a
    wall.box(0xbebaae, x, 2.71, z, d, 7.76, w)
    wall.box(tide, x, 1.17, z, d, 2.94, w + 0.085)
    wall.box(0x6a685d, x, 0.05, z, d, 0.94, w + 0.13)
    wall.box(stone, x, crest - 0.21, z, d, 0.42, w + 0.14)
    for (const side of sides) {
      const edge = z + side * w * 0.5
      detail.box(0x766b5c, x, 6.45, edge, d, 0.1, 0.08)
      for (let t = a + 1; t < b; t += 9.4) {
        detail.box(timber, t, 3.43, edge, 0.34, 6.47, 0.37)
        detail.box(yellow, t, 6.7, edge, 0.44, 0.14, 0.44)
        detail.box(iron, t, 7.12, edge - side * 0.76, 0.32, 0.35, 0.32)
        detail.box(yellow, t, 7.33, edge - side * 0.76, 0.52, 0.095, 0.42)
      }
    }
  }
  // The shoreline itself bounds the north chamber face. The central
  // island was missing in the coastline polygon and needs a solid deck.
  quay(-102, 247.5, -43.025, 7.06)
  quay(-81, 201, -10.32, 9.47)
  quay(-26, 55, 7.72, 7.75)
  rails(detail, -98, -45.7, 340, 0)
  rails(detail, -25, 10.84, 54, 0)
  for (const [a, b] of [
    [-81, -7.1],
    [-4.3, 38.6],
    [41.5, 198],
  ])
    rails(detail, a, -6.2, b - a, 0)
  // Paired ladders with handholds at the mooring stations.
  for (const z of [large - 12.2, large + 12.2]) {
    const d = Math.sign(large - z)
    for (let x = -48; x < 180; x += 45) {
      for (const side of sides)
        detail.box(silver, x + 0.28 * side, 4.68, z + d * 0.19, 0.068, 5.78, 0.072)
      for (let j = 0; j < 12; j++)
        detail.box(silver, x, 2.26 + 0.4 * j, z + d * 0.19, 0.65, 0.055, 0.066)
    }
  }
  // Timber guide piers mark the entrance beyond the two short side walls.
  for (const [x, z, dx, dz] of [
    [-26, 6, -60, 2.4],
    [54, 5.45, 70, 5.61],
    [-81, -10.57, -78, -12.1],
    [200, -10.55, 67, 4.4],
  ]) {
    for (const h of [0.8, 1.95, 3.03])
      wall.beam(timber, V(x, h, z), V(x + dx, h, z + dz), 0.46, 'paint', 1.67)
    const n = Math.ceil(Math.hypot(dx, dz) / 5.2)
    for (let i = 0; i <= n; i++) {
      const q = x + (i * dx) / n,
        r = z + (i * dz) / n
      wall.box(0x635543, q, 1.37, r, 0.72, 5, 2.04)
      detail.box(silver, q, 3.91, r, 0.81, 0.18, 2.1)
    }
    detail.box(yellow, x + dx, 4.74, z + dz, 0.23, 1.73, 0.23)
    detail.box(z > 0 ? 0xff5646 : 0x53ff99, x + dx, 5.67, z + dz, 0.34, 0.33, 0.37, 'light')
  }
}

// Large leaves in their side recesses. The smaller gates meet at a shallow
// angle upstream and carry pedestrian catwalks across that chamber.
function gates(body: Fabric, detail: Fabric) {
  for (const x of [-65.5, 48.9, 185.96]) {
    for (const s of sides) {
      const z = large + s * 11.64
      body.box(iron, x - 5.9, 3.16, z, 13.08, 6.65, 0.93)
      for (const y of [0.66, 3.46, 6.31]) detail.box(0x697777, x - 5.9, y, z, 13.1, 0.17, 1.16)
      for (let i = 0; i < 8; i++) {
        detail.box(0x686f6d, x - 12 + i * 1.75, 3.49, z, 0.17, 5.72, 1.11)
      }
      detail.box(iron, x, 7.39, z + s * 2.46, 0.84, 0.92, 0.72)
      detail.box(yellow, x, 7.91, z + s * 2.46, 0.97, 0.2, 0.81)
      detail.box(iron, x, 9.02, z + s * 2.46, 0.1, 2.07, 0.1)
      detail.box(0x65ff98, x, 10.17, z + s * 2.46, 0.32, 0.42, 0.35, 'light')
    }
  }
  for (const x of [-5.7, 40.04]) {
    for (const s of sides) {
      const a = (y: number, d = 0) => V(x + d, y, small + s * 4.71)
      const b = (y: number, d = 0) => V(x + 1.32 + d, y, small)
      const yaw = Math.atan2(1.32, -s * 4.71),
        length = Math.hypot(1.32, 4.71)
      body.box(iron, x + 0.66, 2.94, small + s * 2.355, 0.81, 6.75, length, 'paint', yaw)
      body.box(silver, x + 0.66, crest - 0.14, small + s * 2.355, 1.96, 0.28, length, 'paint', yaw)
      for (const h of [0.91, 2.25, 3.59, 4.93, 6.31])
        detail.beam(0x74817c, a(h), b(h), 0.16, 'paint', 1)
      for (const d of [-0.46, 0.46]) {
        detail.beam(0x89918b, a(0.84, d), b(6.31, d), 0.15, 'paint', 0.14)
        detail.beam(0x89918b, b(0.84, d), a(6.31, d), 0.15, 'paint', 0.14)
        rails(body, x + d * 1.95, small + s * 4.71, 1.32, -s * 4.71)
      }
    }
  }
}

function spillway(wall: Fabric, steel: Fabric, detail: Fabric) {
  // Six 32 ft gates and seven piers absorb the remaining spillway length.
  const step = 71.63 / 6
  const x = 34.6,
    start = 10.15
  for (let i = 0; i <= 6; i++) {
    const z = start + step * i
    wall.box(stone, x, 2.92, z, 11.52, 7.75, 2.18)
    wall.box(tide, x, 0.93, z, 11.67, 3.7, 2.32)
    wall.box(stone, x, 6.61, z, 11.96, 0.74, 2.43)
    steel.box(silver, x + 3.85, 8.4, z, 3.5, 2.87, 1.89)
    detail.box(0x77888b, x + 3.85, 9.92, z, 3.78, 0.26, 2.13)
    detail.box(0xffd19c, x + 5.64, 8.73, z, 0.13, 0.6, 0.95, 'light')
    if (i === 6) continue
    const middle = z + step / 2
    steel.box(0x485956, x, 2.36, middle, 6.81, 6.77, 9.81)
    for (const side of sides) {
      for (let j = 0; j < 5; j++)
        detail.box(iron, x + side * 3.44, 1.08 + j, middle, 0.18, 0.15, 9.76)
      for (let j = 0; j < 6; j++)
        detail.box(0x80898a, x + side * 3.54, 3.19, middle + (j - 2.5) * 1.81, 0.28, 5.01, 0.21)
      // Large white juvenile salmon bypass conduits above the bulkheads.
      if (i >= 3) {
        const q = middle + side * 1.4
        steel.beam(0xd2d4ce, V(x - 3, 5.66, q), V(x - 8.2, 4.82, q), 0.71)
        detail.beam(iron, V(x - 8.17, 4.82, q), V(x - 8.24, 4.8, q), 0.58)
      }
    }
    detail.box(yellow, x - 4.1, 6.15, middle, 0.15, 0.14, 9.91)
  }
  wall.box(stone, x, 6.64, 46.06, 3.71, 0.68, 72.54)
  for (const s of sides) rails(steel, x + s * 1.78, 10.1, 0, 71.82)
}

// A flared, red-brown mullion grid encloses the glazed operator gallery.
function gallery(wall: Fabric, steel: Fabric, detail: Fabric) {
  const x = 49.13,
    z = -9.95
  wall.box(stone, x, 8.15, z, 7.73, 2.39, 5.82)
  steel.box(0x3a5363, x, 11.16, z, 8.91, 3.85, 6.57, 'pane')
  steel.box(0x784c3d, x, 13.29, z, 10.09, 0.32, 7.71)
  for (const level of [9.35, 10.64, 12.23, 13.06]) {
    const f = (level - 9.35) / 3.71
    detail.box(rust, x, level, z, 9.14 + f * 0.71, 0.126, 6.8 + f * 0.64)
  }
  for (const s of sides) {
    for (let j = -3; j <= 3; j++) {
      detail.beam(
        rust,
        V(x + j * 1.48, 9.31, z + s * 3.35),
        V(x + j * 1.61, 13.18, z + s * 3.68),
        0.122,
        'paint',
        0.137,
      )
      detail.beam(
        rust,
        V(x + s * 4.48, 9.31, z + j * 1.11),
        V(x + s * 4.83, 13.18, z + j * 1.22),
        0.122,
        'paint',
        0.137,
      )
    }
    detail.box(0xffd59d, x + s * 4.56, 12.89, z, 0.071, 0.057, 6.31, 'light')
    detail.box(0x739198, x + s * 1.54, 14.74, z, 0.09, 3.03, 0.09)
  }
}

export function ballardLocks(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'Ballard Locks'
  root.position.set(origin.x, 0, origin.z)
  root.rotation.y = -Math.PI / 6 - 0.3554
  scene.add(root)
  const walls = new Fabric(root),
    frame = new Fabric(root),
    detail = new Fabric(root)
  walls.root.name = frame.root.name = detail.root.name = 'Ballard Locks'
  basin(walls, detail)
  gates(frame, detail)
  spillway(walls, frame, detail)
  gallery(walls, frame, detail)
  for (const s of sides) {
    for (let i = 0; i < 7; i++) {
      const x = -69 + i * 42,
        z = large + s * 14.16
      detail.box(silver, x, 10.31, z, 0.117, 6.69, 0.117)
      for (const d of sides) {
        detail.beam(silver, V(x, 13.16, z), V(x + d * 1.42, 13.92, z), 0.091)
        detail.box(iron, x + d * 1.43, 13.94, z, 0.64, 0.16, 0.31)
        detail.box(0xffdb9a, x + d * 1.43, 13.82, z, 0.58, 0.077, 0.28, 'light')
      }
    }
  }
  const masonry = walls.finish().children[0] as T.Mesh
  const { position, normal } = masonry.geometry.attributes
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    uv[2 * i] = 0.32 * (Math.abs(normal.getX(i)) > 0.8 ? position.getZ(i) : position.getX(i))
    uv[2 * i + 1] = 0.32 * (Math.abs(normal.getY(i)) > 0.8 ? position.getZ(i) : position.getY(i))
  }
  masonry.geometry.setAttribute('uv', new T.BufferAttribute(uv, 2))
  masonry.material = new T.MeshStandardMaterial({
    map: concreteTexture(),
    vertexColors: true,
    roughness: 0.88,
    color: new T.Color(3.3, 3.7, 4.3),
  })
  frame.finish()
  for (const mesh of detail.finish().children) mesh.userData.campusSolid = false
  return root
}
