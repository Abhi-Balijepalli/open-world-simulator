import * as T from 'three'
import { Fabric, V } from './campus-kit.ts'
import { grid, random, terrainHeight } from './world.ts'

// A 1.68 m square in running bond. The stones in the arch have individual
// radial joints, so this texture is used only on the drum and side walls.
function masonry() {
  const n = 256,
    data = new Uint8Array(n * n * 4),
    rng = random(1976)
  for (let j = 0; j < 16; j++) {
    for (let i = 0; i < 8; i++) {
      const firing = rng() * 0.25 + 0.79
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 32; x++) {
          const k = 4 * (((x + 32 * i + (j % 2) * 16) % n) + n * (y + 16 * j))
          const grain = (rng() - 0.5) * 18
          const value = x < 2 || y < 1 ? 0xa48e76 : 0xb75f47
          const shade = (y === 1 ? 0.72 : y === 15 ? 1.14 : 1) * firing
          for (let c = 0; c < 3; c++) data[k + c] = ((value >> ((2 - c) * 8)) & 255) * shade + grain
          data[k + 3] = 255
        }
    }
  }
  const texture = new T.DataTexture(data, n, n)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = true
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipMapLinearFilter
  texture.needsUpdate = true
  return new T.MeshStandardMaterial({ map: texture, roughness: 0.87, side: T.DoubleSide })
}

// Cut the opening in both sides of the cylinder, then join them along
// the spring line and around the intrados. There is no hidden solid core.
function bellMasonry(root: T.Group) {
  const radius = 1.64,
    span = 1.103,
    head = 3.62,
    spring = 2.47
  const positions: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  function panel(a: T.Vector3, b: T.Vector3, c: T.Vector3, d: T.Vector3, u: number, v: number) {
    const j = positions.length / 3,
      r = u + a.distanceTo(b)
    for (const p of [a, b, c, d]) positions.push(p.x, p.y, p.z)
    uv.push(u, v, r, v, r, v + b.distanceTo(c), u, v + a.distanceTo(d))
    idx.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  // Build the side piers, the drum above them and the two buttresses.
  const alpha = Math.asin(span / radius)
  for (const side of [-1, 1]) {
    const pt = (angle: number, h: number) =>
      V(side * radius * Math.sin(angle), h, side * radius * Math.cos(angle))
    for (let i = 0; i < 22; i++) {
      const l = alpha + ((Math.PI - 2 * alpha) * i) / 22,
        r = l + (Math.PI - 2 * alpha) / 22
      panel(pt(l, 0.44), pt(r, 0.44), pt(r, head), pt(l, head), l * radius, 0)
    }
    for (let i = 0; i < 32; i++) {
      const l = (i * Math.PI) / 32,
        r = ((i + 1) * Math.PI) / 32
      panel(pt(l, head), pt(r, head), pt(r, 5.2), pt(l, 5.2), l * radius, 0)
    }
    const l = side * 1.4,
      r = side * 2.46
    for (const z of [-0.384, 0.384])
      panel(V(l, 0.21, z), V(r, 0.21, z), V(r, 3.68, z), V(l, 3.68, z), 0, 0)
    panel(V(r, 0.21, -0.384), V(r, 0.21, 0.384), V(r, 3.68, 0.384), V(r, 3.68, -0.384), 0, 0)
  }
  const depth = Math.sqrt(radius * radius - span * span)
  for (const x of [-span, span])
    panel(V(x, 0.44, -depth), V(x, 0.44, depth), V(x, spring, depth), V(x, spring, -depth), 0, 0)
  for (let i = 0; i < 24; i++) {
    function edge(k: number, side: number) {
      const a = (k * Math.PI) / 24,
        x = span * Math.cos(a)
      return V(x, spring + span * Math.sin(a), side * Math.sqrt(radius * radius - x * x))
    }
    for (const side of [-1, 1]) {
      const a = edge(i, side),
        b = edge(i + 1, side)
      panel(a.clone().setY(head), b.clone().setY(head), b, a, Math.acos(a.x / radius) * radius, 0)
    }
    panel(edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), edge(i, 1), (i * Math.PI * span) / 24, 0)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      uv.map((x) => x / 1.68),
      2,
    ),
  )
  geometry.setIndex(idx)
  geometry.computeVertexNormals()
  const shell = new T.Mesh(geometry, masonry())
  shell.castShadow = shell.receiveShadow = true
  shell.userData.campusSolid = true
  root.add(shell)
}

// The Ballard City Hall bell sits in Marvin's Garden at the fork of the
// two streets. The opening faces the point of the triangular park.
export function ballardBellTower(scene: T.Scene) {
  const { x, z } = grid(47.6678477, -122.3849169)
  const g = new Fabric(scene)
  g.root.name = 'Ballard Centennial Bell Tower'
  g.root.position.set(x, terrainHeight(x, z), z)
  g.root.rotation.y = -0.14
  const stone = 0xb9b2a6,
    bronze = 0x594939,
    ivory = 0xf9f3e8
  for (const [y, r, h] of [
    [-0.03, 2.38, 0.36],
    [0.222, 2.1, 0.15],
    [0.37, 1.87, 0.15],
  ])
    g.ring(0xa19e96, y, r, r, h)
  bellMasonry(g.root)
  for (const side of [-1, 1]) {
    g.box(stone, 1.92 * side, 0.24, 0, 1.19, 0.87, 0.86)
    g.box(stone, 1.97 * side, 3.685, 0, 1, 0.14, 0.84)
    g.box(0x66544a, 2 * side, 3.82, 0, 1.09, 0.136, 0.99)
    g.box(stone, 2 * side, 3.9, 0, 1.18, 0.07, 1.038)
    for (const dz of [-1, 1]) {
      g.box(bronze, 2 * side, 1.69, dz * 0.41, 0.49, 0.71, 0.074, 'alloy')
      for (let j = 0; j < 6; j++)
        g.box(0x9f8660, 2 * side, 1.45 + 0.052 * j, dz * 0.45, 0.38, 0.012, 0.012)
      g.beam(0x453f40, V(1.81 * side, 0.99, dz * 0.45), V(1.81 * side, 0.81, dz * 1.96), 0.029)
      g.beam(0x453f40, V(1.81 * side, 0.81, dz * 1.96), V(1.81 * side, -0.13, dz * 1.96), 0.029)
    }
    // Dark radial headers track the curved outer face of each arch.
    for (let j = 0; j < 25; j++) {
      const a = ((j + 0.5) * Math.PI) / 25,
        cx = Math.cos(a) * 1.188
      const cz = side * Math.sqrt(1.654 ** 2 - cx * cx)
      g.box(
        j % 2 ? 0x914a36 : 0x8d3e29,
        cx,
        2.47 + 1.188 * Math.sin(a),
        cz,
        0.156,
        0.142,
        0.179,
        'paint',
        0,
        0,
        a,
      )
    }
  }
  for (const [y, r, h] of [
    [3.72, 1.69, 0.2],
    [3.84, 1.74, 0.062],
    [5.19, 1.68, 0.12],
    [5.28, 1.725, 0.09],
  ])
    g.ring(stone, y, r, r, h)
  for (const side of [-1, 1])
    for (const front of [-1, 1]) {
      const u = 1.06 * side,
        v = 0.92 * front
      g.ring(ivory, 6.57, 0.128, 0.157, 2.54, 'paint', u, v, 16)
      for (const y of [5.36, 7.77]) g.ring(stone, y, 0.195, 0.185, 0.129, 'paint', u, v, 16)
    }
  g.ring(ivory, 7.92, 1.84, 1.725, 0.27)
  g.ring(bronze, 8.064, 1.88, 1.88, 0.091, 'alloy')
  g.ring(0x64584d, 8.25, 0.08, 1.884, 0.325, 'alloy')
  g.ring(0x443a32, 7.36, 0.109, 0.097, 0.92, 'alloy')
  g.ring(0x1b2223, 6.49, 0.045, 0.071, 1.35, 'alloy')
  g.ring(bronze, 5.93, 0.087, 0.087, 0.15, 'alloy')
  const profile = [
    [0.01, 7.05],
    [0.24, 6.97],
    [0.302, 6.84],
    [0.33, 6.59],
    [0.413, 6.34],
    [0.559, 6.2],
    [0.569, 6.147],
    [0.503, 6.128],
    [0.355, 6.29],
    [0.29, 6.54],
    [0.23, 6.83],
    [0.01, 6.89],
  ]
  g.place(
    new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)).reverse(), 32),
    0x655638,
    V(0, 0, 0),
    'alloy',
  )
  // A pair of slatted benches beside the path behind the bell. Fit the
  // supports to the small change of grade across Marvin's Garden.
  const foliage = random(1897)
  for (const side of [-1, 1]) {
    const u = side * 2.72,
      v = -6.87
    const pt = V(u, 0, v).applyEuler(g.root.rotation).add(g.root.position)
    const grade = terrainHeight(pt.x, pt.z) - g.root.position.y
    for (let i = 0; i < 5; i++) {
      g.box(0x905d38, u + side * (i - 2) * 0.104, grade + 0.48, v, 0.092, 0.056, 2.17)
      if (i < 4)
        g.box(
          0x905d38,
          u + side * (0.275 + i * 0.015),
          grade + 0.61 + i * 0.109,
          v,
          0.051,
          0.092,
          2.17,
        )
    }
    for (const dz of [-0.81, 0.81]) {
      g.box(0x404044, u, grade + 0.17, v + dz, 0.489, 0.58, 0.078)
      g.box(0x404044, u + side * 0.301, grade + 0.683, v + dz, 0.074, 0.649, 0.058)
    }
    for (let j = 0; j < 12; j++) {
      const p = V(u + side * (0.85 + foliage() * 0.43), grade + 0.33, v + (j - 5.5) * 0.39)
      const shrub = new T.IcosahedronGeometry(1, 0)
      g.place(
        shrub,
        [0x455c34, 0x7b8649, 0x455631][j % 3],
        p,
        'paint',
        undefined,
        V(0.49, 0.39 + foliage() * 0.33, 0.53),
      )
    }
  }
  return g.finish()
}
