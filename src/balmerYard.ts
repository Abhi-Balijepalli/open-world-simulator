import * as T from 'three'
import { grid, random, terrainHeight } from './world.ts'

// Metres in the north-up USGS image of Interbay. Keep both ends clear
// of the mapped Magnolia and Dravus road decks, which are at grade here.
function at(u: number, v: number) {
  const { x, z } = grid(47.6205 + (3450 - v) / 111200, -122.3493 + (u - 3200) / 75000)
  return new T.Vector3(x, terrainHeight(x, z), z)
}

const gauge = 1.435
const pitch = 16.9
const ink = 0x29282b
const steel = 0x626567
const amber = 0xf6af41

// Each pair gives the west and east edges of the track fan. Separate
// splines for its two halves keep the hump and the long arrival sidings.
const fan = [
  [0, 748, 859],
  [118, 777, 855],
  [310, 782, 855],
  [420, 782, 855],
  [632, 770, 856],
  [745, 751, 857],
  [940, 752, 858],
  [1050, 768, 858],
  [1180, 784, 858],
  [1250, 772, 858],
  [1375, 766, 858],
  [1550, 772, 858],
  [1670, 783, 858],
  [1775, 816, 860],
  [1850, 829, 865],
  [1930, 875, 908],
  [1965, 904, 938],
]
const last = fan.at(-1)![0]
const lanes = 15
function track(lane: number, v: number) {
  const i = fan.findIndex(([at]) => at >= v)
  function side(col: number) {
    if (i <= 0) return fan[i === 0 ? 0 : fan.length - 1][col]
    const a = fan[i - 1],
      b = fan[i]
    return a[col] + ((b[col] - a[col]) * (v - a[0])) / (b[0] - a[0])
  }
  const left = side(1)
  return left + ((side(2) - left) * lane) / (lanes - 1)
}

// Ties, railheads and broken ballast share a repeating four-by-eight
// metre tile. No separate draw per sleeper, even at ground level.
function ballast() {
  const w = 256,
    h = 512,
    bytes = new Uint8Array(w * h * 4)
  const rng = random(418)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = Math.abs((x + 0.5) / 64 - 2),
        r = Math.abs(u - gauge / 2),
        s = y % (h / 13)
      let gray = 105 + 35 * rng() + 18 * Math.sin(x * 31 + y * 6.2)
      if (s < 16 && u < 1.33) gray = 54 + 14 * rng() + 8 * Math.cos(y * 2)
      if (s < 19 && r < 0.17) gray = 68
      if (r < 0.09) gray = 39
      if (r < 0.045) gray = 174 + 35 * rng()
      if (u > 1.55) gray *= 0.92 - (u - 1.55) * 0.45
      const i = (y * w + x) * 4
      bytes[i] = gray * 1.06
      bytes[i + 1] = gray * 0.97
      bytes[i + 2] = gray * 0.88
      bytes[i + 3] = 255
    }
  const t = new T.DataTexture(bytes, w, h)
  t.wrapT = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = T.LinearMipMapLinearFilter
  t.magFilter = T.LinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}
function roadbed() {
  const points: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let lane = 0; lane < lanes; lane++) {
    for (const [start, end] of [
      [0, 320],
      [354, last - 3 * Math.abs(7 - lane)],
    ]) {
      // Merge the classification tracks into the southern throat.
      const to = lane % 2 === 1 ? Math.min(end, 1780) : end
      for (let v = start; v <= to; v += 4) {
        const k = points.length / 3
        for (const side of [-2, 0, 2]) {
          const p = at(track(lane, v) + side, v)
          points.push(p.x, p.y + 0.064, p.z)
          uv.push(0.5 + side / 4, v / 8)
        }
        if (v > start)
          for (let i = k - 3; i < k - 1; i++) index.push(i, i + 3, i + 1, i + 1, i + 3, i + 4)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  const mesh = new T.Mesh(
    g,
    new T.MeshLambertMaterial({
      map: ballast(),
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  mesh.name = 'Classification tracks'
  mesh.userData.terrain = true
  return mesh
}

const paints = [
  0xaa5135, 0x9e3d29, 0x48738c, 0xb1a595, 0x823e35, 0xe5bd56, 0x6b705b, 0xe1ded4, 0xcdc2ae,
  0x805648,
]
// Parked cuts. Two locomotives at the head of each long block. Leave
// the main lines and the turnouts between blocks unoccupied.
const cuts = [
  [3, 138, 8],
  [10, 116, 10],
  [4, 435, 23],
  [11, 376, 29],
  [13, 718, 19],
  [1, 810, 10],
  [8, 938, 12],
  [5, 1246, 22],
  [2, 1306, 14],
  [7, 1220, 24],
  [9, 1388, 17],
  [13, 1310, 25],
  [0, 1360, 9],
  [11, 1550, 15],
]

// Surface parking on the 15th Avenue side, plus employee parking west
// of the sheds. Parked vehicles use the same wheel, shade and clearance
// system as the rest of Seattle. Aisles remain open between paired rows.
const bays = [
  [907, 1330, 19],
  [925, 1330, 19],
  [952, 1376, 18],
  [970, 1376, 18],
  [999, 1414, 17],
  [983, 1414, 17],
  [1034, 1506, 23],
  [1046, 1506, 23],
  [1085, 1642, 21],
  [1102, 1642, 21],
  [1110, 1642, 21],
  [1127, 1642, 21],
  [490, 1730, 22],
  [506, 1730, 22],
  [535, 1830, 26],
  [552, 1830, 26],
]
const stall = 2.76
export function interbayParking() {
  const rand = random(557)
  return bays.flatMap(([u, v, n], row) => {
    const slots = []
    for (let i = 0; i < n; i++) {
      if (rand() < (row < 4 ? 0.39 : 0.61)) continue
      const { x, z } = at(u, v + (i + 0.5) * stall)
      slots.push({ x, z, dx: Math.sqrt(0.75), dz: 0.5, sign: row % 2 === 0 ? 1 : -1 })
    }
    return slots
  })
}

// Surface grain and faded lane paint survive at pedestrian scale. Split
// along the same diagonals as the 10 m elevation tiles beneath the yard.
function hardstand() {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    colors: number[] = []
  const rand = random(551)
  for (const [west, north, east, south] of [
    [490, 1270, 740, 1850],
    [530, 1140, 720, 1270],
    [480, 1850, 560, 1950],
    [890, 1380, 1010, 1510],
    [890, 1340, 960, 1380],
    [900, 1510, 1140, 1730],
    [1050, 1450, 1130, 1510],
  ]) {
    for (let v = north; v < south; v += 10)
      for (let u = west; u < east; u += 10) {
        const k = pos.length / 3
        for (const [a, b] of [
          [u, v],
          [u + 10, v],
          [u, v + 10],
          [u + 10, v + 10],
        ]) {
          const p = at(a, b)
          const edge = Math.min(a - west, east - a, b - north, south - b)
          const tint = 1.12 + 0.08 * Math.sin(a * 0.24 + b * 0.13)
          const spill = Math.exp(
            -(((a - 604) / 22) ** 2 + (Math.min(Math.abs(b - 1190), Math.abs(b - 1373)) / 24) ** 2),
          )
          pos.push(p.x, p.y + 0.007, p.z)
          uv.push(a / 8, b / 8)
          colors.push(
            tint + 2.3 * spill,
            tint + 1.3 * spill,
            tint + 0.58 * spill,
            edge === 0 ? 0 : 0.92,
          )
        }
        idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
      }
  }
  const data = new Uint8Array(256 * 256 * 4)
  for (let i = 0; i < data.length; i += 4) {
    const x = (i / 4) % 256,
      y = Math.floor(i / 1024)
    const seam = x === 0 || y === 0 ? 22 : 0
    const value = 112 + rand() * 36 - seam + 6 * Math.cos(x * 0.14 + y * 0.11)
    data[i] = value * 0.96
    data[i + 1] = value * 0.97
    data[i + 2] = value
    data[i + 3] = 255
  }
  const texture = new T.DataTexture(data, 256, 256)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.needsUpdate = true
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh = new T.Mesh(
    g,
    new T.MeshLambertMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  mesh.name = 'Interbay freight apron'
  mesh.userData.terrain = true
  return mesh
}

export function balmerYard(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'Balmer Yard'
  scene.add(root)
  root.add(roadbed(), hardstand())
  const rng = random(2190)
  const unit = new T.BoxGeometry()
  const position: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  const details: T.Matrix4[] = [],
    tints: number[] = []
  const lights: T.Matrix4[] = []
  const matrix = new T.Matrix4(),
    frame = new T.Matrix4(),
    v = new T.Vector3()
  function box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    kind: 'body' | 'trim' | 'light' = 'trim',
  ) {
    matrix.makeScale(w, h, d).setPosition(x, y, z).premultiply(frame)
    if (kind === 'light') lights.push(matrix.clone())
    else if (kind === 'trim') {
      details.push(matrix.clone())
      tints.push(color)
    } else {
      // Only solid car bodies enter the triangle index used for flight
      // collisions. Wheel trucks, ribs and handrails are instanced.
      const rgb = new T.Color(color),
        offset = position.length / 3
      for (let i = 0; i < unit.attributes.position.count; i++) {
        v.fromBufferAttribute(unit.attributes.position, i).applyMatrix4(matrix)
        position.push(v.x, v.y, v.z)
        colors.push(rgb.r, rgb.g, rgb.b)
      }
      for (const n of unit.index!.array) indices.push(offset + n)
    }
  }
  function align(a: T.Vector3, b: T.Vector3) {
    const z = b.clone().sub(a).normalize()
    const x = new T.Vector3(z.z, 0, -z.x).normalize()
    frame.makeBasis(x, z.clone().cross(x), z).setPosition(a.lerp(b, 0.5))
  }
  function line(a: T.Vector3, b: T.Vector3, paint: number) {
    const size = a.distanceTo(b)
    align(a, b)
    box(paint, 0, 0.021, 0, 0.112, 0.012, size)
  }
  for (const [u, v, n] of bays) {
    for (let i = 0; i <= n; i++) {
      const row = v + i * stall
      line(at(u - 2.53, row), at(u + 2.53, row), 0xe6e1cb)
    }
  }
  for (const [lane, start, count] of cuts) {
    for (let i = 0; i < count; i++) {
      const center = start + pitch * i
      const point = (v: number) => at(track(lane, v), v)
      align(point(center - 6.05), point(center + 6.05))
      const locomotive = i < 2 && count >= 14
      const color = locomotive ? 0xe16c1c : paints[Math.floor(rng() * paints.length)]
      const high = !locomotive && (lane === 5 || lane === 11 || lane === 3) && rng() < 0.74
      const hatch = !high && !locomotive && rng() < 0.46
      const level = locomotive ? 4.2 : hatch ? 4.32 : 3.97
      box(ink, 0, 1.05, 0, 2.98, 0.44, 16.57)
      for (const z of [-6.05, 6.05]) box(ink, 0, 0.56, z, 2.65, 0.92, 3.05)
      box(
        color,
        0,
        (level + 1.15) / 2,
        0,
        locomotive ? 2.56 : 3,
        level - 1.15,
        locomotive ? 13.2 : 15.65,
        'body',
      )
      if (locomotive) {
        box(0xe88028, 0, 3.04, -5.92, 3.11, 3.22, 2.56, 'body')
        box(0x182d36, 0, 3.98, -5.92, 3.17, 0.83, 2.64)
        box(ink, 0, 4.65, -5.92, 3.25, 0.22, 2.85)
        box(amber, 0, 1.92, 0, 2.65, 0.23, 13.24)
        box(ink, 0, 4.25, 1, 2.61, 0.27, 11)
        for (let j = 0; j < 4; j++) box(0x202124, 0, 3.61, 2.5 + j * 0.89, 2.63, 1.02, 0.78)
        box(0x363634, 0, 1.68, -7.57, 2.52, 1.24, 1.05)
        box(0xffffff, 0, 2.06, -8.126, 0.34, 0.23, 0.1, 'light')
      } else if (high) {
        const top = paints[Math.floor(rng() * paints.length)]
        box(top, 0, level + 1.29, 0, 2.94, 2.57, 15.45, 'body')
        box(ink, 0, level, 0, 3.04, 0.114, 15.73)
      } else if (hatch) {
        box(0xb9b1a3, 0, level + 0.075, 0, 0.84, 0.15, 14.6)
      } else {
        box(steel, 0, level, 0, 3.03, 0.12, 15.7)
        box(0x57463d, 0, 2.54, 0, 3.11, 2.48, 3.26)
      }
      if (!locomotive)
        for (let z = -7.5; z <= 7.5; z += 1.5) box(color, 0, 2.54, z, 3.09, 2.78, 0.114)
    }
  }

  // The freight transfer apron west of the tracks, including docked
  // trailers and high mast lighting. Keep the warehouse drive aisles open.
  for (const [u, from, to] of [
    [625, 1130, 1370],
    [551, 1272, 1546],
    [612, 1569, 1770],
    [495, 1490, 1664],
    [563, 1667, 1790],
    [654, 1274, 1370],
  ]) {
    for (let z = from; z < to; z += 4.17) {
      if (rng() < 0.39) continue
      const x = u + rng() * 1.5
      line(at(u - 8, z - 2), at(u + 8, z - 2), 0xe0c16b)
      align(at(x - 7, z), at(x + 7, z))
      const color = rng() < 0.83 ? 0xe5e2db : 0xab4842
      box(color, 0, 2.61, 0, 2.56, 2.91, 15.5, 'body')
      box(ink, 0, 0.94, 0, 2.28, 0.54, 14)
      box(0x4b5055, 0, 2.61, 7.78, 2.42, 2.63, 0.09)
      box(ink, 0, 0.54, 5.2, 2.48, 1, 2.6)
      box(steel, 0, 0.54, -4.8, 2.1, 1, 0.31)
    }
  }
  for (const u of [604, 743, 867])
    for (let z = u === 604 ? 1190 : 511; z < 1745; z += 183) {
      if (u === 604 && z > 1500) continue
      align(at(u, z - 0.5), at(u, z + 0.5))
      box(0x858687, 0, 11, 0, 0.28, 22, 0.28)
      box(0x485157, 0, 22, 0, 4, 0.25, 0.52)
      for (const side of [-1, 1]) box(0xffffff, side * 1.52, 21.8, 0, 1.15, 0.19, 0.53, 'light')
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const bodies = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }))
  bodies.userData.campusSolid = true
  bodies.name = 'Freight cars and trailer bodies'
  root.add(bodies)
  const trim = new T.InstancedMesh(unit, new T.MeshLambertMaterial(), details.length)
  details.forEach((m, i) => {
    trim.setMatrixAt(i, m)
    trim.setColorAt(i, new T.Color(tints[i]))
  })
  trim.name = 'Wheel trucks and freight details'
  const lamps = new T.InstancedMesh(
    unit,
    new T.MeshBasicMaterial({ color: 0xffefd0, toneMapped: false }),
    lights.length,
  )
  lights.forEach((m, i) => lamps.setMatrixAt(i, m))
  lamps.name = 'Mast and locomotive lamps'
  root.add(trim, lamps)
  const bounds = new T.Box3().setFromObject(root)
  root.userData.updateTerrain = (eye: T.Vector3, quality: number) => {
    const dist = bounds.distanceToPoint(eye)
    root.visible = dist < [1250, 1700, 2350, 3200][quality]
    trim.visible = dist < [360, 500, 770, 1140][quality]
  }
  return root
}
