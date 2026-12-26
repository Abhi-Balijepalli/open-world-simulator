// Venue-local axes in metres east, NAVD88 up, south. Each batch is one
// indexed draw, even when it contains hundreds of repeated steel members.
import * as T from 'three'

export type Plan = [number, number]
export type XYZ = [number, number, number]
export const up = ([x, z]: Plan, y: number): XYZ => [x, y, z]
export const mix = (a: Plan, b: Plan, t: number): Plan => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
]
export const span = (a: Plan, b: Plan) => Math.hypot(b[0] - a[0], b[1] - a[1])
export const steel = 0x405265,
  stone = 0xcac5b9,
  iron = 0x233239,
  brick = 0xa15746,
  white = 0xedece5
const sides = { side: T.DoubleSide, vertexColors: true }
const paint = new T.MeshStandardMaterial({ ...sides, roughness: 0.68, metalness: 0.08 })
const glass = new T.MeshStandardMaterial({
  ...sides,
  roughness: 0.19,
  metalness: 0.47,
  envMapIntensity: 1.3,
})
const bright = new T.MeshBasicMaterial({ ...sides, toneMapped: false })
const color = new T.Color()
const panel = [0, 0, 1, 1]

export class Batch {
  positions: number[] = []
  colors: number[] = []
  index: number[] = []
  uv: number[] = []
  quad(c: number, a: XYZ, b: XYZ, d: XYZ, e: XYZ, [u, v, s, t] = panel) {
    const n = this.positions.length / 3
    color.setHex(c)
    this.positions.push(...a, ...b, ...d, ...e)
    for (let i = 0; i < 4; i++) this.colors.push(color.r, color.g, color.b)
    this.index.push(n, n + 1, n + 2, n, n + 2, n + 3)
    this.uv.push(u, 1 - v, s, 1 - v, s, 1 - t, u, 1 - t)
  }
  wall(c: number, a: Plan, b: Plan, low: number, high: number) {
    this.quad(c, up(a, high), up(b, high), up(b, low), up(a, low))
  }
  join(c: number, p: XYZ[], q: XYZ[]) {
    this.quad(c, p[0], p[3], p[2], p[1])
    this.quad(c, q[0], q[1], q[2], q[3])
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.quad(c, p[i], p[j], q[j], q[i])
    }
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const end = (q: number): XYZ[] => [
      [x - w / 2, y - h / 2, q],
      [x + w / 2, y - h / 2, q],
      [x + w / 2, y + h / 2, q],
      [x - w / 2, y + h / 2, q],
    ]
    this.join(c, end(z - d / 2), end(z + d / 2))
  }
  beam(c: number, a: XYZ, b: XYZ, w: number, h = w) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2]
    const plan = Math.hypot(x, z),
      length = Math.hypot(plan, y)
    const u = plan ? x / plan : 1,
      v = plan ? z / plan : 0
    const slope = ((h / 2) * y) / length,
      vertical = ((h / 2) * plan) / length
    const end = ([x, y, z]: XYZ) => {
      const p = (m: number, n: number): XYZ => [
        x + ((v * w) / 2) * m - u * slope * n,
        y + vertical * n,
        z - ((u * w) / 2) * m - v * slope * n,
      ]
      return [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)]
    }
    this.join(c, end(a), end(b))
  }
  add(parent: T.Group, name: string, material: T.Material, solid = false, fine = false) {
    if (!this.index.length) return
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    if (material !== paint && material !== glass && material !== bright)
      geometry.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geometry.setIndex(this.index)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    const mesh = new T.Mesh(geometry, material)
    mesh.name = parent.name + ' ' + name
    mesh.userData.campusSolid = solid
    mesh.userData.stadiumDetail = fine
    mesh.receiveShadow = mesh.castShadow = solid
    parent.add(mesh)
  }
}

// Grain at grass blade scale breaks the otherwise unbroken fill of each
// mower stripe. The same seed keeps replays and both renderers consistent.
export function turfGrain(c: CanvasRenderingContext2D) {
  c.save()
  c.resetTransform()
  let seed = 12083
  for (let i = 0; i < 53000; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    c.fillStyle = seed & 1 ? '#ffed9d25' : '#0e1c133a'
    c.fillRect(seed >>> 22, (seed >>> 12) & 1023, 1, 1.55)
  }
  c.restore()
}

type Draw = (ctx: CanvasRenderingContext2D) => void
function texture(w: number, h: number, draw: Draw) {
  // Headless geography and collision checks can construct the same meshes.
  if (typeof document === 'undefined') return null
  const sheet = document.createElement('canvas')
  sheet.width = w
  sheet.height = h
  draw(sheet.getContext('2d')!)
  const map = new T.CanvasTexture(sheet)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

const signs = [
  ['LUMEN', '#e8edf1'],
  ['FIELD', '#68ccff'],
  ['LUMEN FIELD', '#c8ebfc'],
  ['EVENT CENTER', '#fbf7e7'],
  ['T-MOBILE PARK', '#ff5399'],
  ['SEATTLE', '#fcf7ef'],
  ['SEATTLE    7      0    04:32', '#f0ffdd'],
  ['SEATTLE   •   3     1    •    8TH', '#d9ffff'],
  ['HOME PLATE GATE', '#fcf7dc'],
  ['LEFT FIELD GATE', '#fcf7dc'],
  ['MARINERS', '#bde2df'],
  ['SEAHAWKS', '#adde53'],
  ['NORTH GATE', '#eef7de'],
  ['THE PEN', '#f3f8bc'],
  ['TICKETS', '#fffcea'],
  ['1   2   3   4   5   6   7   8   9    R H E', '#dbf6e8'],
] as const
type Sign = (typeof signs)[number][0]

const words = new T.MeshBasicMaterial({
  ...sides,
  toneMapped: false,
  alphaTest: 0.38,
  map: texture(1024, 64 * signs.length, (ctx) => {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 52px sans-serif'
    signs.forEach(([label, c], i) => {
      ctx.fillStyle = c
      ctx.save()
      ctx.translate(512, i * 64 + 32)
      ctx.scale(985 / ctx.measureText(label).width, 1)
      ctx.fillText(label, 0, 1)
      ctx.restore()
    })
  }),
})

// One repeated bay. Rows remain legible when the player drops onto the
// pitch, with independent seat backs, cast shade and aisle breaks.
const seatMap = texture(128, 128, (ctx) => {
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const dye = (x * 13 + y * 7) % 17
      const rect = (s: number, t: number, w: number, h: number, c: number) => {
        const value = c + dye
        ctx.fillStyle = 'rgb(' + [value, value, value].join(',') + ')'
        ctx.fillRect(x * 16 + s, y * 16 + t, w, h)
      }
      rect(0, 0, 16, 16, 82)
      rect(1, 1, 14, 10, 204)
      rect(1, 1, 14, 2, 236)
      rect(2, 11, 12, 3, 171)
    }
})
if (seatMap) seatMap.wrapS = seatMap.wrapT = T.RepeatWrapping
const seatMaterial = new T.MeshStandardMaterial({
  ...sides,
  map: seatMap,
  roughness: 0.84,
  emissiveMap: seatMap,
  emissive: 0x8eabbd,
  emissiveIntensity: 0.116,
})

export class Venue {
  solid = new Batch()
  trim = new Batch()
  glass = new Batch()
  seats = new Batch()
  paint = new Batch()
  lamps = new Batch()
  labels = new Batch()
  field = new Batch()

  // The roof inscription wraps a curved roof in segments. s,t are fractions
  // of the full label, so adjacent strips share their edge coordinates.
  sign(label: Sign, a: XYZ, b: XYZ, c: XYZ, d: XYZ, s = 0, t = 1) {
    const i = signs.findIndex(([text]) => text === label)
    this.labels.quad(0xffffff, a, b, c, d, [
      s,
      (i + 0.02) / signs.length,
      t,
      (i + 0.98) / signs.length,
    ])
  }
  // Place an aisle between each pair of seating blocks. The section is a
  // single contact plane even where painted stairs interrupt the seat rows.
  bank(c: number, a: Plan, b: Plan, backA: Plan, backB: Plan, y: number, top: number) {
    const n = Math.max(1, Math.round(span(backA, backB) / 14))
    this.seats.quad(c, up(backA, top), up(backB, top), up(b, y), up(a, y), [
      0,
      0,
      Math.max(1, Math.round((span(backA, backB) + span(a, b)) / 8.4)),
      Math.round(span(a, backA) / 6),
    ])
    // Terraced seat backs lift the row edges out of the sloped contact
    // surface. Leave the stairways clear and omit this batch at distance.
    const rows = Math.ceil(span(a, backA) / 0.92)
    for (let j = 1; j < rows; j++) {
      const t = j / rows,
        h = y + (top - y) * t
      const l = mix(a, backA, t),
        r = mix(b, backB, t)
      const p = (k: number, height: number) => up(mix(l, r, k), height)
      for (let i = 0; i <= n; i++) {
        const lo = Math.max(0, (i - 0.41) / n),
          hi = Math.min(1, (i + 0.41) / n)
        this.trim.quad(
          j % 2 ? 0x3b616c : 0x456879,
          p(lo, h + 0.06),
          p(hi, h + 0.06),
          p(hi, h + 0.32),
          p(lo, h + 0.32),
        )
      }
    }
    for (let i = 0; i < n; i++) {
      const width = 0.55 / span(backA, backB)
      const s = (i + 0.5) / n
      const corners = (v: number) => [
        up(mix(a, b, v), y + 0.05),
        up(mix(backA, backB, v), top + 0.05),
      ]
      const [l, r] = corners(s - width),
        [p, q] = corners(s + width)
      this.paint.quad(0xb4aea2, l, p, q, r)
    }
    this.solid.wall(iron, a, b, y - 1.5, y)
    this.lamps.wall(0x89c8e6, a, b, y, y + 0.28)
    if (y < 14) return
    const length = span(a, b)
    for (let i = 0; i < n; i++) {
      const l = mix(a, b, (i + 0.12) / n),
        r = mix(a, b, (i + 0.88) / n)
      const p = up(l, y - 0.8),
        q = up(r, y - 0.8)
      if (length > 5) this.lamps.beam(i % 2 === 0 ? 0xe2c18c : 0x647b96, p, q, 0.12, 0.42)
    }
  }
  finish(parent: T.Group, draw: Draw) {
    this.solid.add(parent, 'shell', paint, true)
    this.glass.add(parent, 'glass', glass)
    this.trim.add(parent, 'steelwork', paint, false, true)
    this.seats.add(parent, 'seating', seatMaterial, true)
    this.paint.add(parent, 'finish', paint)
    this.lamps.add(parent, 'lamps', bright)
    this.labels.add(parent, 'signs', words)
    const turf = texture(1024, 1024, draw)
    this.field.add(
      parent,
      'turf',
      new T.MeshStandardMaterial({
        ...sides,
        map: turf,
        roughness: 1,
        emissive: 0xffffff,
        emissiveMap: turf,
        emissiveIntensity: 0.12,
      }),
      true,
    )
  }
}
