import * as T from 'three'
import { Fabric, V, tau } from './campus-kit.ts'
import { promenade, promenadeName } from './aquariumPromenade.ts'
import { random, terrainHeight } from './world.ts'

// Exposed aggregate, pale edges and narrow staggered joints. The texture
// represents 7.68 m of pavement, with 960 × 480 mm precast units.
function paving() {
  const n = 512,
    grain = random(608),
    rgba = new Uint8Array(4 * n * n)
  for (let row = 0; row < 16; row++)
    for (let col = 0; col < 8; col++) {
      const batch = grain() * 14 - 7
      for (let j = 0; j < 32; j++)
        for (let i = 0; i < 64; i++) {
          const k = 4 * (((i + 64 * col + 32 * (row % 2)) % n) + n * (j + 32 * row))
          const edge =
            i === 0 || j === 0 ? -51 : i === 1 || j === 1 ? 10 : i === 63 || j === 31 ? -13 : 0
          const grit = grain() < 0.078 ? grain() * 79 - 43 : grain() * 26 - 13
          const value = 176 + batch + edge + grit
          rgba[k] = value + 5
          rgba[k + 1] = value + 1
          rgba[k + 2] = value - 5
          rgba[k + 3] = 255
        }
    }
  const map = new T.DataTexture(rgba, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  map.needsUpdate = true
  return new T.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.86,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
}

// The old heightfield dips into the water between the two survey piers.
// Span that hollow and let the walk follow the grade everywhere else.
const ground = (x: number, z: number) => Math.max(4.84, terrainHeight(x, z)) + 0.064
function pavers(parent: T.Group) {
  const pos: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const cols = 24
  const noise = random(1931)
  for (let j = 1; j < promenade.length; j++) {
    const [s, l, r] = promenade[j - 1],
      [t, a, b] = promenade[j]
    const rows = Math.ceil((t - s) / 2)
    for (let v = j === 1 ? 0 : 1; v <= rows; v++) {
      const k = v / rows,
        z = s + (t - s) * k,
        west = l + (a - l) * k,
        east = r + (b - r) * k
      for (let i = 0; i <= cols; i++) {
        const x = west + (east - west) * (i / cols)
        const p = pos.length / 3
        pos.push(x, ground(x, z), z)
        uv.push((0.95 * x - 0.312 * z) / 7.68, (0.312 * x + 0.95 * z) / 7.68)
        const edge = Math.min(x - west, east - x)
        const covered =
          z < 1472 && z > 1404 && x > Math.max(-286, -272.4 + 0.322 * (z - 1470)) && x < -250
        const tone = (covered ? 0.61 : edge < 1 ? 0.74 : 1) * (0.954 + noise() * 0.092)
        colors.push(tone, tone, tone)
        if (i && p > cols + 1) faces.push(p - cols - 2, p - 1, p - cols - 1, p - cols - 1, p - 1, p)
      }
    }
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geom.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geom.setIndex(faces)
  geom.computeVertexNormals()
  const deck = new T.Mesh(geom, paving())
  deck.name = promenadeName
  // pavementHeight owns the walking surface. A second triangle sweep
  // against these seams could push a grounded player off their path.
  deck.userData.campusSolid = false
  deck.receiveShadow = true
  parent.add(deck)
}

function seating(g: Fabric, x: number, z: number, angle: number) {
  const cos = Math.cos(angle),
    sin = Math.sin(angle),
    y = ground(x, z)
  const place = (u: number, h: number, v: number) =>
    V(x + u * cos + v * sin, y + h, z - u * sin + v * cos)
  function box(c: number, u: number, h: number, v: number, w: number, height: number, d: number) {
    const p = place(u, h, v)
    g.box(c, p.x, p.y, p.z, w, height, d, 'paint', angle)
  }
  const rng = random(Math.round(1e3 * (x - z)))
  // Corten planters with rolled top edges and cedar seat slats.
  box(0x895136, 0, -0.018, 0, 2.11, 1, 6.32)
  box(0xb9764e, 0, 0.451, 0, 2.16, 0.082, 6.39)
  box(0x483d32, 0, 0.496, 0, 1.99, 0.033, 6.18)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++)
      box(j % 2 ? 0xb87b4b : 0x9b6143, s * (1.088 + 0.12 * j), 0.483, 0.26, 0.108, 0.072, 4.19)
    for (const v of [-1.38, 1.89]) box(0x434747, s * 1.33, 0.189, v, 0.61, 0.53, 0.155)
  }
  // Irregular drifts of sedge and flowering groundcover.
  const palette = [0x596536, 0x6f803b, 0x4f6739, 0x918c47, 0x963f37]
  for (let j = 0; j < 21; j++) {
    const p = place(rng() * 1.39 - 0.7, 0.594, rng() * 5.3 - 2.65)
    const tint = palette[Math.floor(rng() * 5)]
    const w = 0.21 + rng() * 0.22
    const scale = V(w, 0.17 + rng() * 0.39, w * 1.21)
    g.place(new T.IcosahedronGeometry(1, 0), tint, p, 'paint', undefined, scale)
    for (let i = 0; i < 3; i++) {
      const a = rng() * tau
      const b = p
        .clone()
        .add(V(0.23 * Math.cos(a), scale.y + 0.18 + rng() * 0.32, 0.23 * Math.sin(a)))
      g.skin(
        j % 3 === 0 ? 0xc7a565 : 0x838342,
        1,
        1,
        (u, v) => {
          const w = (u - 0.5) * (0.073 - 0.061 * v)
          return p
            .clone()
            .lerp(b, v)
            .add(V(-w * Math.sin(a), 0, w * Math.cos(a)))
        },
        'paint',
      )
    }
  }
}

// Recessed steel bands run through the paving, with granite grids at
// the pier doors. Segments follow the same surface as the deck.
function inlays(g: Fabric) {
  for (const [x, z, dx, dz, len, n] of [
    [-269.96, 1471, 0.318, 0.948, 69, 4],
    [-283.72, 1427, 0.318, 0.948, 54, 2],
    [-266.32, 1513.01, 0.278, 0.961, 30, 3],
  ]) {
    for (let j = 0; j < n; j++) {
      const dist = j * (n === 3 ? 0.36 : 2.11)
      g.skin(
        n === 3 ? 0x726e65 : 0x99583c,
        1,
        Math.ceil(len / 1.55),
        (u, v) => {
          const d = dist + u * (n === 3 ? 0.19 : 0.128)
          const px = x + dz * d + dx * v * len,
            pz = z - dx * d + dz * v * len
          return V(px, ground(px, pz) + 0.028, pz)
        },
        'paint',
      )
    }
  }
  for (let k = 0; k < 9; k++) {
    const x = -262.08 - 0.394 * k,
      z = 1540.62 - k * 1.306
    g.skin(
      0x9c9a94,
      2,
      2,
      (u, v) => {
        const px = x + u * 2.89 + 0.334 * v,
          pz = z - 0.849 * u + v * 1.11
        return V(px, ground(px, pz) + 0.026, pz)
      },
      'paint',
    )
  }
}

function bollards(g: Fabric) {
  for (let j = 0; j < 12; j++) {
    const z = 1512 + j * 2.72,
      x = -232 + 0.17 * (z - 1512),
      y = ground(x, z)
    g.ring(0x37404a, y + 0.456, 0.087, 0.105, 1.056, 'paint', x, z, 8)
    g.ring(0xffdb98, y + 0.867, 0.096, 0.096, 0.061, 'light', x, z, 8)
  }
}

const planters = [
  [-251.4, 1537, 0.23, 1],
  [-257.3, 1513, 0.29, 1],
  [-236.9, 1504, 0.19, 0],
  [-243.2, 1477, -0.13, 1],
  [-285.1, 1464, 0.32, 0],
  [-297.8, 1420, 0.31, 1],
]

// The city canopy renderer provides close foliage, wind and distant crowns.
// Anchor every stem in the planter rather than the older elevation raster.
export function aquariumTrees() {
  return planters
    .filter(([, , , tree]) => tree)
    .map(([x, z, bearing]) => ({
      x: x - 0.92 * Math.sin(bearing),
      y: ground(x, z) + 0.5,
      z: z - 0.92 * Math.cos(bearing),
      bearing,
    }))
}

export function aquariumPlaza(parent: T.Group) {
  const plaza = new Fabric(parent)
  plaza.root.name = 'Aquarium promenade'
  pavers(plaza.root)
  const bands = new Fabric(plaza.root)
  bands.root.name = 'Promenade inlays'
  inlays(bands)
  for (const mesh of bands.finish().children) mesh.userData.campusSolid = false
  bollards(plaza)
  for (const [x, z, yaw] of planters) seating(plaza, x, z, yaw)
  return plaza.finish()
}
