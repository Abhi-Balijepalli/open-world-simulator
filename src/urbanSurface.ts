import * as T from 'three'
import { pavementIndex } from './sidewalkContact.ts'
import { cos30, eastScale, southScale, grids } from './elevation'
import { type Corner, rampHeight, walkWidth } from './curbLayout.ts'
import { random, terrainHeight, type Point } from './world'
import { skyUniforms } from './climate'
import { pavementInputs, pavingProgram } from './pavementShader'
import { parkingRows, lotEast, stallWidth, type Road } from './urbanNetwork'
import { asphaltTexture, concreteTexture } from './streetTextures.ts'
import aggregate from '../assets/infrastructure/roads/asphalt_02_nor_gl_1k.jpg'
import roughness from '../assets/infrastructure/roads/asphalt_02_arm_1k.jpg'
import grit from '../assets/infrastructure/roads/concrete_floor_02_nor_gl_1k.jpg'

function surface(walk: boolean, field: T.DataTexture) {
  const loader = new T.TextureLoader()
  function tile(url: string) {
    const t = loader.load(url)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 16
    t.repeat.setScalar(walk ? 0.5 : 1 / 3)
    return t
  }
  const mat = new T.MeshStandardMaterial({
    map: walk ? concreteTexture() : asphaltTexture(),
    normalMap: tile(walk ? grit : aggregate),
    normalScale: new T.Vector2(0.42, 0.42),
    roughnessMap: walk ? null : tile(roughness),
    roughness: walk ? 0.87 : 0.93,
    side: T.DoubleSide,
  })
  // The native material adapter uses the same variation field and surface
  // classification as the WebGL material.
  mat.userData.pavingField = field
  mat.userData.walk = walk
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.pavingField = { value: field }
    shader.uniforms.pavingDetail = skyUniforms.highDetail
    shader.vertexShader =
      'attribute vec4 road;' +
      pavementInputs +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n indexRoad=road; roadCoord=vec4(uv,position.xz);',
      )
    shader.fragmentShader = pavingProgram(shader.fragmentShader, walk)
  }
  mat.customProgramCacheKey = () => (walk ? 'campus-sidewalk' : 'campus-asphalt')
  return mat
}

// Cut the road profile on the same grid lines *and diagonals* as the USGS
// mesh. A floating flat strip would clip through the bluff along Broad.
type Vertex = { u: number; v: number; along: number; side: number; y: number }
function clip(input: Vertex[], d: (p: Vertex) => number) {
  const output: Vertex[] = []
  let a = input.at(-1)!
  if (!a) return output
  let da = d(a)
  for (const b of input) {
    const db = d(b)
    if (da < 0 !== db < 0) {
      const k = da / (da - db)
      output.push({
        u: a.u + k * (b.u - a.u),
        v: a.v + k * (b.v - a.v),
        along: a.along + (b.along - a.along) * k,
        side: a.side + (b.side - a.side) * k,
        y: a.y + (b.y - a.y) * k,
      })
    }
    if (db >= 0) output.push(b)
    a = b
    da = db
  }
  return output
}
const grid = grids[0]
type SurfaceTag = Pick<Road, 'width' | 'length' | 'begin' | 'end'> & {
  apron?: boolean
  parking?: boolean
  walkLift?: number
}
class Batch {
  xyz: number[] = []
  uv: number[] = []
  meta: number[] = []
  indices: number[] = []
  constructor(public walk: boolean) {}
  emit(road: SurfaceTag, poly: Vertex[]) {
    if (poly.length < 3) return
    const base = this.xyz.length / 3
    for (const p of poly) {
      const e = (grid.x + p.u * grid.step) * eastScale,
        s = (grid.z + p.v * grid.step) * southScale
      const x = e * cos30 - s * 0.5,
        z = e * 0.5 + s * cos30
      this.xyz.push(x, terrainHeight(x, z) + p.y, z)
      this.uv.push(p.side, p.along)
      this.meta.push(
        road.width * 0.5,
        // Keep unmarked ends outside the 17 m approach stencil.
        road.begin.inset || -18,
        road.length - (road.end.inset || -18),
        road.apron ? 3 : road.parking ? 1 : road.walkLift ? 2 : 0,
      )
    }
    for (let j = 2; j < poly.length; j++) this.indices.push(base, base + j - 1, base + j)
  }
  patch(road: SurfaceTag, poly: Vertex[]) {
    const v = poly.map((p) => p.v)
    for (let j = Math.floor(Math.min(...v)); j < Math.max(...v); j++) {
      const row = clip(
        clip(poly, (p) => p.v - j),
        (p) => j + 1 - p.v,
      )
      if (!row.length) continue
      const u = row.map((p) => p.u)
      for (let i = Math.floor(Math.min(...u)); i < Math.max(...u); i++) {
        const cell = clip(
          clip(row, (p) => p.u - i),
          (p) => i + 1 - p.u,
        )
        this.emit(
          road,
          clip(cell, (p) => 1 + i + j - p.u - p.v),
        )
        this.emit(
          road,
          clip(cell, (p) => p.u + p.v - i - j - 1),
        )
      }
    }
  }
  forecourt() {
    // Infill between the storefront and back of the SDOT sidewalk.
    // Clip each terrace to the same terrain triangles as the curb ramps.
    const inset = { name: '', inset: 0 }
    const tag = { width: 24, length: 90, begin: inset, end: inset, walkLift: 0.12 }
    const at = (e: number, s: number) => ({
      u: (e / eastScale - grid.x) / grid.step,
      v: (s / southScale - grid.z) / grid.step,
      side: s - 94,
      along: e - 38,
      y: 0.126,
    })
    this.patch(tag, [at(37, 89.13), at(118, 89.52), at(118, 96), at(42, 96)])
    this.patch(tag, [at(37, 89.13), at(42, 96), at(47, 116), at(34, 106), at(29, 99.3)])
    this.patch(tag, [at(73, 72), at(118, 72), at(118, 79.7), at(73, 79.43)])
    this.patch(tag, [at(114, 96), at(118, 96), at(118, 177), at(111, 177)])
  }
  parking() {
    // Cover the drop-off drive and mark the stall divisions in one batch.
    const add = (
      center: number,
      north: number,
      south: number,
      west: number,
      east: number,
      count: number,
    ) => {
      const inset = { name: '', inset: 0 }
      const tag = {
        width: 2 * count * stallWidth,
        length: south - north,
        begin: inset,
        end: inset,
        parking: true,
      }
      const at = (e: number, s: number) => ({
        u: (e / eastScale - grid.x) / grid.step,
        v: (s / southScale - grid.z) / grid.step,
        side: lotEast - e,
        along: s - center,
        y: 0.032,
      })
      this.patch(tag, [at(east, north), at(west, north), at(west, south), at(east, south)])
    }
    for (const [i, row] of parkingRows.entries()) {
      const north = i ? (parkingRows[i - 1].south + row.south) / 2 : row.south - 3.35
      const south = i + 1 < parkingRows.length ? (parkingRows[i + 1].south + row.south) / 2 : 184.4
      add(row.south, north, south, lotEast - stallWidth * row.count - 1.5, 25, row.count)
    }
    add(181.4, 184.4, 207.8, 5.15, 25, 0)
  }
  corner(curve: Corner) {
    const end = { name: '', inset: 0 }
    const tag: SurfaceTag = {
      width: walkWidth * 2,
      length: curve.length,
      begin: end,
      end,
      apron: !this.walk,
    }
    const steps = Math.min(16, Math.max(3, Math.ceil(curve.length / 0.82)))
    const point = (p: Point, side: number, along: number, y: number) => {
      const { x, z } = p
      return {
        u: ((x * cos30 + z * 0.5) / eastScale - grid.x) / grid.step,
        v: ((z * cos30 - x * 0.5) / southScale - grid.z) / grid.step,
        along,
        side,
        y,
      }
    }
    const at = (t: number, v: number, y: number, side = v) =>
      point(curve.sample(t, v), side, t * curve.length, y)
    // The asphalt apron tucks under both existing road ends. Send every
    // piece through the terrain clipper so ramps conform to the street grade.
    for (let j = 0; j < steps; j++) {
      const l = j / steps,
        r = (j + 1) / steps
      if (!this.walk) {
        this.patch(tag, [
          point(curve.inside, curve.length * 0.3, curve.length * 0.5, 0.022),
          at(l, 0.05, 0.022),
          at(r, 0.05, 0.022),
        ])
        continue
      }
      const a = curve.height(l),
        b = curve.height(r)
      this.patch(tag, [at(l, 0, a), at(r, 0, b), at(r, walkWidth, b), at(l, walkWidth, a)])
      for (const v of [0, walkWidth]) {
        this.patch(tag, [
          at(l, v, -0.008, v - 0.008),
          at(l, v, a, v + a),
          at(r, v, b, v + b),
          at(r, v, -0.008, v - 0.008),
        ])
      }
    }
  }
  draw(road: Road) {
    for (const end of [road.begin, road.end]) if (end.corner) this.corner(end.corner)
    const h = road.width / 2
    const lift = 0.028 + road.width * 0.0004
    for (const [i, seg] of road.pieces.entries()) {
      const make = (t: number, v: number, y: number, sign: number) => {
        const lateral = sign ? sign * (h + v) : v
        // Offset along the miter at a bend, so adjacent profiles meet at
        // the same point even when their independently sampled grades differ.
        const other =
          t === seg.start ? road.pieces[i - 1] : t === seg.end ? road.pieces[i + 1] : undefined
        const factor = other
          ? lateral / Math.max(0.8, 1 + seg.dx * other.dx + seg.dz * other.dz)
          : lateral
        const x = seg.a.x + seg.dx * (t - seg.start) - (seg.dz + (other?.dz ?? 0)) * factor
        const z = seg.a.z + seg.dz * (t - seg.start) + (seg.dx + (other?.dx ?? 0)) * factor
        const u = ((x * cos30 + z * 0.5) / eastScale - grid.x) / grid.step
        const w = ((z * cos30 - x * 0.5) / southScale - grid.z) / grid.step
        return { u, v: w, side: v, along: t, y: y + lift }
      }
      function piece(
        t0: number,
        t1: number,
        v0: number,
        v1: number,
        y0: number,
        y1: number,
        sign: number,
      ) {
        return [
          make(t0, v0, y0, sign),
          make(t0, v1, y0, sign),
          make(t1, v1, y1, sign),
          make(t1, v0, y1, sign),
        ]
      }
      if (road.walkLift) {
        const y = road.walkLift - lift
        this.patch(road, piece(seg.start, seg.end, -h, h, y, y, 0))
        continue
      }
      if (!this.walk) {
        this.patch(road, piece(seg.start, seg.end, -h, h, 0, 0, 0))
        continue
      }
      const lo = road.begin.inset,
        hi = road.length - road.end.inset
      for (const sign of [-1, 1]) {
        // Measured from each junction outwards, the second edge is mirrored.
        const a = (sign === 1 ? road.begin.right : road.begin.left) ?? Math.max(0, lo - 1.35)
        const b =
          road.length -
          ((sign === 1 ? road.end.left : road.end.right) ?? Math.max(0, road.end.inset - 1.35))
        if (b <= a) continue
        const heights = [
          [a, rampHeight(lo - a)],
          [Math.max(a, lo - 1.42), rampHeight(Math.min(lo - a, 1.42))],
          [lo, 0.008],
          [lo + 2.9, 0.008],
          [lo + 4.2, 0.12],
          [hi - 4.2, 0.12],
          [hi - 2.9, 0.008],
          [hi, 0.008],
          [Math.min(b, hi + 1.42), rampHeight(Math.min(b - hi, 1.42))],
          [b, rampHeight(b - hi)],
        ]
        if (hi - lo < 9) heights.splice(1, heights.length - 2)
        for (let j = 1; j < heights.length; j++) {
          const [from, ya] = heights[j - 1],
            [to, yb] = heights[j],
            l = Math.max(from, seg.start),
            r = Math.min(to, seg.end)
          if (l >= r) continue
          const y0 = ya + ((yb - ya) * (l - from)) / (to - from),
            y1 = ya + ((yb - ya) * (r - from)) / (to - from)
          const top = piece(l, r, 0, walkWidth, y0, y1, sign)
          this.patch(road, sign === 1 ? top : top.reverse())
          for (const side of [0, walkWidth]) {
            const wall = [
              make(l, side, -0.04, sign),
              make(l, side, y0, sign),
              make(r, side, y1, sign),
              make(r, side, -0.04, sign),
            ]
            // Give curb faces vertical UV span as well as hard edges. A
            // constant lateral UV here smears each aggregate grain into a stripe.
            for (const v of wall) v.side += v.y - lift
            this.patch(road, wall)
          }
        }
      }
    }
  }
  mesh(field: T.DataTexture) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('road', new T.Float32BufferAttribute(this.meta, 4))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const m = new T.Mesh(geo, surface(this.walk, field))
    m.receiveShadow = true
    m.name = this.walk ? 'Campus concrete walks' : 'SDOT street grades'
    return m
  }
}
let contacts: ReturnType<typeof pavementIndex>[] = []
type PavingKind = 'asphalt' | 'concrete' | 'ground'
// Emitters often request both the impact height and the material for the same
// footprint. Keep one result and invalidate it whenever geometry is rebuilt.
const last = { x: NaN, z: NaN, height: 0, kind: 'ground' as PavingKind }

/** Top of the rendered paving in the same local meter frame as terrainHeight. */
export function pavementHeight(x: number, z: number) {
  if (last.x === x && last.z === z) return last.height
  const ground = terrainHeight(x, z)
  const street = contacts[0]?.(x, z, ground) ?? ground
  const walk = contacts[1]?.(x, z, street) ?? street
  last.x = x
  last.z = z
  last.height = walk
  last.kind = walk > street ? 'concrete' : street > ground ? 'asphalt' : 'ground'
  return walk
}

/** Highest supporting material. Terrain-only streets have no separate mesh. */
export function pavementKind(x: number, z: number): PavingKind {
  pavementHeight(x, z)
  return last.kind
}

export function pavement(scene: T.Scene, roads: Road[], walks: Road[]) {
  const next: ReturnType<typeof pavementIndex>[] = []
  const rand = random(479)
  const field = new T.DataTexture(
    Uint8Array.from({ length: 128 * 128 }, () => 256 * rand()),
    128,
    128,
    T.RedFormat,
  )
  field.wrapS = field.wrapT = T.RepeatWrapping
  field.magFilter = T.LinearFilter
  field.minFilter = T.LinearMipMapLinearFilter
  field.generateMipmaps = field.needsUpdate = true
  for (const walk of [false, true]) {
    const batch = new Batch(walk)
    for (const r of roads) batch.draw(r)
    if (!walk) batch.parking()
    else {
      batch.forecourt()
      for (const path of walks) batch.draw(path)
    }
    const mesh = batch.mesh(field)
    next.push(pavementIndex(mesh.geometry))
    scene.add(mesh)
  }
  contacts = next
  last.x = NaN
}
