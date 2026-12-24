import { atriumRoof, finishExterior } from './campus-roofs.ts'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Fabric, V, tau, enamel, glass, graphite, metal, stone, lettering } from './campus-kit.ts'
import { campus } from './campus-sites.ts'
import { random } from './world.ts'

/** Hyperbolic roof quadrants fitted to the coarse USGS roof profile.
 *  Four compression trusses run from the tripods to the central crown. */
export function arena(scene: T.Scene) {
  const g = new Fabric(scene, campus.arena)
  const rise = (u: number, v: number) => 8.9 + 3.55 * (u + v) + 19.9 * u * v
  g.box(0x27474d, 0, 1.78, 0, 116, 13.56, 116, 'pane')
  g.box(graphite, 0, 1, 0, 116.4, 2.4, 116.4)
  g.box(0x36413d, 0, -2, 0, 116.6, 4, 116.6)
  for (let j = 0; j < 4; j++) {
    const a = (j * tau) / 4,
      c = Math.cos(a),
      s = Math.sin(a)
    const at = (x: number, y: number, z: number) => V(c * x - s * z, y, s * x + c * z)
    const roof = (u: number, v: number) => at(61 * (1 - u), rise(u, v), 61 * (1 - v))
    g.skin(0xe2e0d8, 20, 20, roof, 'paint')
    for (let i = 0; i <= 16; i++) {
      const u = i / 16
      const color = i === 0 ? enamel : 0xb5b4ac
      g.beam(color, roof(u, 0), roof(u, 1), i === 0 ? 0.52 : 0.055)
      g.beam(color, roof(0, u), roof(1, u), i === 0 ? 0.52 : 0.055)
    }
    for (let k = 0; k < 2; k++) {
      const left = roof(0, k),
        right = roof(1, k)
      const along = right.clone().sub(left)
      const center = left.clone().lerp(right, 0.5)
      g.box(
        k === 0 ? enamel : 0x74878d,
        center.x,
        center.y + (k === 0 ? -0.3 : 0.46),
        center.z,
        along.length(),
        k === 0 ? 1.15 : 1.32,
        k === 0 ? 1.75 : 3.34,
        'paint',
        -a,
        0,
        -Math.atan2(along.y, 61),
      )
    }
    const atWall = (
      x: number,
      y: number,
      d: number,
      w: number,
      h: number,
      b: number,
      col: number,
      finish: 'pane' | 'paint' | 'alloy' = 'paint',
    ) => {
      const p = at(x, y, d)
      g.box(col, p.x, p.y, p.z, w, h, b, finish, -a)
    }
    for (let i = -28; i <= 28; i++) {
      const h = rise(1 - Math.abs(i) / 30, 0)
      atWall(i * 2, h / 2 - 2, 58.16, 0.12, h + 3, 0.28, metal, 'alloy')
      if (i % 2 === 0) atWall(i * 2, (h + 8) / 2, 58, 4, h - 8, 0.22, glass, 'pane')
    }
    for (const y of [2.38, 4.2, 6.25, 8.32]) atWall(0, y, 58.3, 116, 0.16, 0.18, metal, 'alloy')
    for (let i = -2; i <= 2; i++) {
      const x = i * 23.3
      g.beam(enamel, at(x, -5, 58.6), at(x, 5.1, 58.6), 0.75)
      for (const side of [-1, 1]) {
        g.beam(
          enamel,
          at(x, 4.7, 58.6),
          at(x + side * 8.8, rise(1 - Math.abs(x + side * 8.8) / 61, 0) - 0.48, 60),
          0.61,
        )
      }
    }
    for (const x of [-15, 15]) g.beam(0xd3d4d2, at(0, 12.4, 60.6), at(x, -5, 61.8), 1.31)
    g.beam(stone, at(0, 12.67, 60), at(0, -4, 78), 1.78)
    g.beam(enamel, at(0, 13.2, 60.8), at(0, -3.2, 78), 1.06)
  }
  g.ring(0x94a7a7, 35.48, 5.1, 6.2, 2, 'alloy', 0, 0, 12)
  for (const dir of [-1, 1]) g.box(enamel, dir * 3, 37.34, 0, 2.3, 2.2, 3.8)
  // Extended southern lobby below the original 1962 roof.
  g.box(0x558179, 1, 0.45, 72, 107, 13, 24, 'pane')
  for (let i = -26; i <= 26; i++) g.box(0x7a8982, 2 * i, 1.84, 84.16, 0.15, 10.2, 0.25)
  g.box(0x708380, 0, 6.82, 72, 110, 0.88, 25.6, 'alloy')
  for (const x of [-41, 41]) g.box(enamel, x, 3.6, 84.6, 17, 0.34, 6)
  g.box(0x234032, 0, 5.33, 84.35, 35, 2.37, 0.26)
  lettering(g.root, 'CLIMATE PLEDGE ARENA', 0, 5.33, 84.5, 31, 2.4)
  atriumRoof(g)
  finishExterior(g)
}

// The museum's rolled sheet-metal shells are lofted through changing elliptical
// sections, with a nonlinear rotation and different radii at each station.
type Section = [y: number, rx: number, rz: number, dx: number, dz: number, rot: number]
export function museum(scene: T.Scene) {
  const g = new Fabric(scene, campus.museum)
  const sheets: T.BufferGeometry[] = []
  const randomHue = random(29)
  function cladding(c: number, x: number, z: number, rows: Section[], amount: number) {
    const cols = 60,
      steps = 28
    const geom = new T.BufferGeometry()
    const points: number[] = [],
      rgb: number[] = [],
      indices: number[] = [],
      uv: number[] = []
    const tint = new T.Color(c)
    const loft = rows[0].map(
      (_, j) =>
        new T.CatmullRomCurve3(
          rows.map((r, i) => V(i, r[j], 0)),
          false,
          'catmullrom',
        ),
    )
    for (let r = 0; r <= steps; r++) {
      const t = r / steps
      const [y, rx, rz, dx, dz, angle] = loft.map((line) => line.getPoint(t).y)
      for (let j = 0; j <= cols; j++) {
        const u = j / cols,
          a = u * tau
        const f = 1 + amount * Math.sin(a * 3 + 3 * t) + amount * 0.61 * Math.cos(a * 5 - 1.9 * t)
        const e = f * rx * Math.cos(a),
          s = f * rz * Math.sin(a)
        const height =
          y + Math.sin(Math.PI * t) * (Math.sin(a + t * 2) * 3 + Math.cos(a * 3 + 1.1 * t) * 1.74)
        points.push(
          x + dx + e * Math.cos(angle) - s * Math.sin(angle),
          height,
          z + dz + s * Math.cos(angle) + e * Math.sin(angle),
        )
        uv.push(u * 9, t * 4)
        const variation = 0.87 + randomHue() * 0.22
        rgb.push(tint.r * variation, tint.g * variation, tint.b * variation)
        if (j === cols || r === steps) continue
        const i = r * (cols + 1) + j
        indices.push(i, i + cols + 1, i + 1, i + 1, i + cols + 1, i + cols + 2)
      }
    }
    geom.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geom.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
    geom.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geom.setIndex(indices)
    geom.computeVertexNormals()
    sheets.push(geom)
  }
  // The roof and the lower galleries straddle a passage for the ALWEG line.
  cladding(
    0x888fab,
    11,
    -30,
    [
      [-5, 19, 21, 0, 0, 0],
      [4, 20, 24, 1, -2, 0.43],
      [13, 23, 21, 0, -3, 0.88],
      [19, 20, 11, 0, -1, 0.94],
      [25, 9, 7, -2, 1, 1.13],
      [26, 0.02, 0.02, -2, 3, 1.1],
    ],
    0.12,
  )
  cladding(
    0xe6d8bd,
    -20,
    -31,
    [
      [-4, 12, 9, 3, 3, 0],
      [3, 12, 12, 1, 4, 0.34],
      [14, 16, 13, 2, 4, 0.47],
      [23, 16, 11, -1, 0.5, 0.42],
      [25, 8, 6, -3, 0, -0.07],
      [25.5, 0.02, 0.02, -6, 0, 0],
    ],
    0.09,
  )
  cladding(
    0xb6334b,
    16,
    -1,
    [
      [-5, 15, 16, -2, -7, -0.35],
      [3, 17, 18, 0, -8, -0.65],
      [13, 16, 28, -1, -8, 0.44],
      [19, 14, 31, -2, -0.2, 0.58],
      [23, 9, 24, -2, -1, 0.88],
      [25, 3, 13, -4, -1.4, 0.85],
      [25.5, 0.02, 0.02, -6, 0, 0.82],
    ],
    0.12,
  )
  cladding(
    0x3f6884,
    17,
    16,
    [
      [16.8, 7, 19, 0, 1, 0.38],
      [18.7, 11, 24, 2, -4, 0.33],
      [21, 11, 29, 3, 0, 0.54],
      [25, 6, 21, 0, 1, 0.64],
      [27, 0.02, 0.02, 2, 3, 0.7],
    ],
    0.115,
  )
  cladding(
    0xa7b5c8,
    -9,
    36,
    [
      [-5, 13, 10, -2, 6, 0.28],
      [4, 16, 9, -5, 5, 0.29],
      [15, 17, 8, -6, 7, 0.65],
      [21, 24, 11, -4, 3, 0.64],
      [26, 25, 9, -2, -1, 0.71],
      [27, 16, 7, -1, -1, 0.74],
      [27.5, 0.02, 0.02, 0, 0, 0.74],
    ],
    0.12,
  )
  cladding(
    0x51414b,
    -16,
    2,
    [
      [-4, 14, 15, 0, 0, 0],
      [8, 16, 16, 0, 0, 0.12],
      [22, 15, 17, -1, 0, 0.1],
      [27, 14, 17, 1, -1, 0.25],
      [28, 12, 15, 0, 0, 0.3],
      [28, 0.02, 0.02, 0, 0, 0.3],
    ],
    0.035,
  )
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 256
  const c = sheet.getContext('2d')!
  for (let i = 0; i < 8; i++)
    for (let j = -1; j < 4; j++) {
      const n = 195 + Math.floor(60 * randomHue())
      c.fillStyle = 'rgb(' + n + ',' + n + ',' + n + ')'
      c.fillRect(32 * i, 64 * j + (i % 2) * 32, 31.1, 63.2)
    }
  const panels = new T.CanvasTexture(sheet)
  panels.wrapS = panels.wrapT = T.RepeatWrapping
  panels.anisotropy = 8
  const roof = new T.Mesh(
    mergeGeometries(sheets),
    new T.MeshPhysicalMaterial({
      map: panels,
      bumpMap: panels,
      bumpScale: 0.034,
      roughness: 0.34,
      metalness: 0.52,
      clearcoat: 0.45,
      clearcoatRoughness: 0.23,
      vertexColors: true,
      side: T.DoubleSide,
      envMapIntensity: 1.55,
    }),
  )
  roof.name = 'Museum folded cladding'
  roof.userData.campusSolid = true
  g.root.add(roof)
  // Sky Church roof plant, glazed approach and metal-edged entrance canopy.
  g.box(graphite, -16, 28.17, 1, 9.1, 0.35, 10)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      g.box(0xbfc4c1, i * 2.8 - 18.8, 28.85, j * 3 - 2, 1.92, 1.14, 2.3, 'alloy')
  g.box(glass, -22, 4, -15, 17, 18, 24, 'pane')
  g.box(glass, 12, 1.2, -17, 44, 16, 19, 'pane')
  // A glazed wall beneath the curving metalwork faces Fifth Avenue.
  for (let i = 0; i < 16; i++) {
    const z = -29 + i * 1.72
    g.box(metal, 34.25, 2.45, z, 0.25, 11.4, 0.13, 'alloy')
  }
  for (let i = 0; i < 7; i++) g.box(metal, 34.26, -2 + i * 1.59, -17, 0.28, 0.09, 19.62)
  g.box(0x777b7a, 34.74, 7.3, -17, 1.85, 0.38, 21)
  for (let i = 0; i < 11; i++) g.box(stone, 3.41, 3.11, 40 + i * 0.91, 0.26, 12.24, 0.13)
  for (let i = 0; i < 8; i++) g.box(metal, 3.45, -1.32 + i * 1.33, 45.1, 0.29, 0.11, 9.1)
  g.box(glass, -11, 3.4, 45, 28.6, 16, 9.2, 'pane')
  g.box(graphite, -10, 8, 50.5, 31, 0.65, 6)
  g.box(0x252c32, -10, 6.12, 50.32, 19.3, 3.17, 0.48)
  for (let j = -6; j <= 6; j++) g.box(metal, -11 + j * 2.6, 0.7, 49.67, 0.14, 12, 0.23)
  // Splayed columns carry the projecting blue canopy clear of the guideway.
  for (const [x, z] of [
    [-2, 22],
    [4, 39],
    [29, 13],
  ]) {
    const lower = V(x, -3, z)
    for (const side of [-1, 1]) g.beam(metal, lower, V(x + side * 2.2, 19, z - 1.8), 0.37, 'alloy')
  }
  lettering(g.root, 'MoPOP', -10, 6.23, 50.57, 17, 3.35)
  g.finish()
}
