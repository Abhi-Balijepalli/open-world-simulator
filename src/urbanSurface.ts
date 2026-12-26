import { worldTextures } from './worldTextures.ts'
import * as T from 'three'
import { sharedStreetProfiles, streetKind } from './streetProfiles.ts'
import { roadbeds } from './distantStreets.ts'
import { promenadeName } from './aquariumPromenade.ts'
import { pavementIndex } from './sidewalkContact.ts'
import { cos30, eastScale, southScale, grids } from './elevation'
import { type Corner, rampHeight, walkWidth } from './curbLayout.ts'
import { random, terrainHeight, type Point } from './world'
import { skyUniforms } from './climate'
import { fixtureSpan, pavementInputs, pavingProgram } from './pavementShader'
import { surfaceWear } from './pavementWear.ts'
import { parkingRows, lotEast, stallWidth, type Road } from './urbanNetwork'
import { asphaltTexture, concreteTexture } from './streetTextures.ts'
import aggregate from '../assets/infrastructure/roads/asphalt_02_nor_gl_1k.jpg'
import roughness from '../assets/infrastructure/roads/asphalt_02_arm_1k.jpg'
import grit from '../assets/infrastructure/roads/concrete_floor_02_nor_gl_1k.jpg'

// Half widths of the fixture bases in urbanFixtures. A single radius models a
// round plinth. A second dimension specifies a box along the local Z axis.
const bases = new Map<string, [number, number?]>([
  ['Streetlights', [0.155]],
  ['Traffic and pedestrian signals', [0.205]],
  ['Street name posts', [0.04]],
  ['Campus walkway bollards', [0.085]],
  ['Hydrants', [0.19]],
  ['Parking kiosks', [0.18, 0.14]],
  ['Utility cabinets', [0.356, 0.49]],
  ['Litter baskets', [0.29]],
  ['Wood slat benches', [0.22, 0.038]],
  ['Transit shelters', [0.042, 0.042]],
  ['Root shade', [0.5]],
])

// Rasterize nearby contacts into the paving material itself. Projecting on
// the rendered surface keeps the shadows attached on sloped or stepped walks.
// The window moves by whole texels, only after several meters of travel.
function fixtureContacts() {
  const n = 512,
    scale = n / fixtureSpan,
    step = fixtureSpan / 4
  const bytes = new Uint8Array(n * n)
  const map = new T.DataTexture(bytes, n, n, T.RedFormat)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const origin = new T.Vector2(1e5, 1e5)
  const sources: T.InstancedMesh[] = []
  const stamp = (
    cx: number,
    cz: number,
    dx: number,
    dz: number,
    rx: number,
    rz?: number,
    strength = 0.89,
  ) => {
    const radius = Math.ceil((1 + rx + (rz ?? 0)) * scale)
    const i0 = Math.max(0, Math.floor(cx) - radius),
      i1 = Math.min(n, Math.ceil(cx) + radius)
    const j0 = Math.max(0, Math.floor(cz) - radius),
      j1 = Math.min(n, Math.ceil(cz) + radius)
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const u = (i + 0.5 - cx) / scale,
          v = (j + 0.5 - cz) / scale
        let d2
        if (rz === undefined) d2 = Math.max(0, Math.sqrt(u * u + v * v) - rx) ** 2
        else
          d2 =
            Math.max(0, Math.abs(dx * u + dz * v) - rx) ** 2 +
            Math.max(0, Math.abs(dx * v - dz * u) - rz) ** 2
        if (d2 >= 1) continue
        const k = j * n + i
        bytes[k] = Math.max(bytes[k], (255 * strength * (1 - d2) ** 2) / (1 + 16 * d2))
      }
  }
  const update: T.Mesh['onBeforeRender'] = (_, scene, camera) => {
    const { x, y, z } = camera.position
    const east = Math.round(x / step) * step,
      south = Math.round(z / step) * step
    if ((origin.x === east && origin.y === south) || Math.abs(y - terrainHeight(x, z)) > 23) return
    // The scene creates fixtures after paving. Read just their compact
    // visible transforms, also shared by the native WebGPU renderer.
    if (!sources.length)
      scene.traverse((obj) => {
        if (obj instanceof T.InstancedMesh && bases.has(obj.name)) sources.push(obj)
      })
    origin.set(east, south)
    bytes.fill(0)
    for (const mesh of sources) {
      const a = mesh.instanceMatrix.array
      const [rx, rz] = bases.get(mesh.name)!
      for (let i = 0; i < mesh.count * 16; i += 16) {
        const u = a[i + 12] - east,
          v = a[i + 14] - south
        if (Math.abs(u) > fixtureSpan / 2 + 3 || Math.abs(v) > fixtureSpan / 2 + 3) continue
        const px = n / 2 + scale * u,
          pz = n / 2 + scale * v,
          dx = a[i],
          dz = a[i + 2]
        if (mesh.name === 'Root shade') {
          // Vegetation supplies a broad shadow on the terrain. Only stamp
          // the exposed roots where that terrain meets a raised walk.
          stamp(px, pz, 1, 0, Math.min(0.43, dx * 0.085), undefined, 0.79)
        } else if (mesh.name === 'Wood slat benches') {
          stamp(px, pz, dx, dz, 0.26, 0.84, 0.34)
          for (const s of [-0.65, 0.65])
            stamp(px - s * dz * scale, pz + s * dx * scale, dx, dz, rx, rz)
        } else if (mesh.name === 'Transit shelters') {
          stamp(px, pz, dx, dz, 0.86, 1.91, 0.21)
          for (const l of [-0.72, 0.72])
            for (const s of [-1.83, 1.83])
              stamp(px + (l * dx - s * dz) * scale, pz + (l * dz + s * dx) * scale, dx, dz, rx, rz)
        } else stamp(px, pz, dx, dz, rx, rz)
      }
    }
    map.needsUpdate = true
  }
  return { map, origin, update }
}

function surface(walk: boolean, field: T.DataTexture) {
  function tile(url: string) {
    const t = worldTextures.load(url)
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
  const contacts = walk ? fixtureContacts() : undefined
  if (contacts) mat.userData.pavingOcclusion = contacts
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.pavingField = { value: field }
    shader.uniforms.surfaceWear = { value: surfaceWear }
    shader.uniforms.pavingDetail = skyUniforms.highDetail
    if (contacts) {
      shader.uniforms.fixtureMap = { value: contacts.map }
      shader.uniforms.fixtureOrigin = { value: contacts.origin }
    }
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
  name?: string
  apron?: boolean
  parking?: boolean
  walkLift?: number
}
// SDOT fid 19717 crosses the SR 99 cut. OpenMapTiles features 2437383062
// and 2437383082 are layer-1 bridges. Bare earth here is ~9 m below
// the deck. Fit only this link to 104 USGS King County 2021 class-17
// points within 8 m of its centerline (4.4 cm RMS). The plane excludes
// the 3.16 cm paving lift. Blend into the measured approach at each end.
export function auroraBridge(road: SurfaceTag) {
  return road.name === 'AURORA AVE N' && road.begin.name === 'HARRISON ST'
}
function deckGrade(x: number, z: number, ground: number) {
  const plane = 24.516 - 0.0292 * (x - 463) - 0.0175 * (z + 7)
  const weight = Math.max(0, Math.min(1, (31 - z) / 10, (z + 60) / 26))
  return ground + weight * Math.max(0, plane - ground)
}

// A pair of close one-way links can share most of the carriageway. A curb
// generated independently on each side would run through the opposite
// lanes. The same problem occurs at acute forks or at a campus boundary
// where the adjoining road is painted directly on the DEM.
function carriageways(roads: Road[]) {
  const strips: {
    road?: Road
    left: number
    right: number
    top: number
    bottom: number
    edges: ((p: Vertex) => number)[]
  }[] = []
  const scaleU = grid.step * eastScale,
    scaleV = grid.step * southScale
  function add(a: Point, dx: number, dz: number, length: number, width: number, road?: Road) {
    if (length < 1e-5) return
    const u = ((a.x * cos30 + a.z * 0.5) / eastScale - grid.x) / grid.step
    const v = ((a.z * cos30 - a.x * 0.5) / southScale - grid.z) / grid.step
    const du = dx * cos30 + dz * 0.5,
      dv = dz * cos30 - dx * 0.5
    const u1 = u + (length * du) / scaleU,
      v1 = v + (length * dv) / scaleV
    const half = width * 0.5
    const left = Math.min(u, u1) - half / scaleU,
      right = Math.max(u, u1) + half / scaleU
    const top = Math.min(v, v1) - half / scaleV,
      bottom = Math.max(v, v1) + half / scaleV
    if (left > grid.cols + 2 || right < -2 || top > grid.rows + 2 || bottom < -2) return
    const along = (p: Vertex) => (p.u - u) * scaleU * du + (p.v - v) * scaleV * dv
    const across = (p: Vertex) => (p.v - v) * scaleV * du - (p.u - u) * scaleU * dv
    strips.push({
      road,
      left,
      right,
      top,
      bottom,
      edges: [(p) => half + across(p), (p) => half - across(p), along, (p) => length - along(p)],
    })
  }
  for (const road of roads)
    for (const s of road.pieces) add(s.a, s.dx, s.dz, s.end - s.start, road.width, road)
  for (const { points, width } of roadbeds)
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      const dx = b.x - a.x,
        dz = b.z - a.z,
        length = Math.hypot(dx, dz)
      if (length > 0) add(a, dx / length, dz / length, length, width)
    }

  return (road: SurfaceTag, poly: Vertex[]) => {
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity
    for (const p of poly) {
      left = Math.min(left, p.u)
      right = Math.max(right, p.u)
      top = Math.min(top, p.v)
      bottom = Math.max(bottom, p.v)
    }
    let parts = [poly]
    for (const strip of strips) {
      if (
        road === strip.road ||
        left >= strip.right ||
        right <= strip.left ||
        top >= strip.bottom ||
        bottom <= strip.top
      )
        continue
      const { edges } = strip
      const kept: Vertex[][] = []
      for (const part of parts) {
        // Only split patches with nonzero overlap. A coincident edge
        // must retain its existing vertical curb face.
        if (edges.some((edge) => part.every((p) => edge(p) < 1e-6))) {
          kept.push(part)
          continue
        }
        let inner = part
        for (const edge of edges) {
          const outside = clip(inner, (p) => -edge(p))
          if (outside.length >= 3) kept.push(outside)
          inner = clip(inner, edge)
          if (inner.length < 3) break
        }
        if (inner.length < 3 || part.some((p) => p.y < 0)) continue
        // Close the new exposed face down to grade. Clip it against any
        // subsequent carriageways just like the original curb walls.
        const foot = (p: Vertex) => ({ ...p, side: p.side - p.y - 0.008, y: -0.008 })
        for (let i = 0; i < inner.length; i++) {
          const a = inner[i],
            b = inner[(i + 1) % inner.length]
          if (Math.abs(a.u - b.u) + Math.abs(a.v - b.v) < 1e-6) continue
          if (edges.some((edge) => Math.abs(edge(a)) < 1e-6 && Math.abs(edge(b)) < 1e-6))
            kept.push([a, b, foot(b), foot(a)])
        }
      }
      parts = kept
      if (!parts.length) break
    }
    return parts
  }
}

class Batch {
  xyz: number[] = []
  uv: number[] = []
  meta: number[] = []
  indices: number[] = []
  constructor(
    public walk: boolean,
    private trim?: ReturnType<typeof carriageways>,
  ) {}
  emit(road: SurfaceTag, poly: Vertex[]) {
    if (poly.length < 3) return
    const base = this.xyz.length / 3
    const deck = auroraBridge(road)
    for (const p of poly) {
      const e = (grid.x + p.u * grid.step) * eastScale,
        s = (grid.z + p.v * grid.step) * southScale
      const x = e * cos30 - s * 0.5,
        z = e * 0.5 + s * cos30
      const ground = terrainHeight(x, z)
      this.xyz.push(x, (deck ? deckGrade(x, z, ground) : ground) + p.y, z)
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
    if (!this.trim || road.walkLift) return this.project(road, poly)
    for (const part of this.trim(road, poly)) this.project(road, part)
  }
  project(road: SurfaceTag, poly: Vertex[]) {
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
  draw(road: Road, opposite?: Road | false) {
    for (const end of [road.begin, road.end]) if (end.corner) this.corner(end.corner)
    if (opposite === false) return
    const h = road.width / 2
    const lift = 0.028 + road.width * 0.0004
    // The two Seventh Avenue links describe opposing directions with
    // shared endpoints. Span both outer curb lines with one set of stripes.
    const surface = opposite
      ? {
          ...road,
          width:
            road.width +
            Math.max(
              ...road.pieces.map(({ a }, i) => {
                const b = opposite.pieces[i].a
                return Math.hypot(a.x - b.x, a.z - b.z)
              }),
            ),
        }
      : road
    for (const [i, seg] of road.pieces.entries()) {
      const make = (t: number, v: number, y: number, sign: number) => {
        const lateral = sign ? sign * (h + v) : v
        // Offset along the miter at a bend, so adjacent profiles meet at
        // the same point even when their independently sampled grades differ.
        const pieces = opposite && v < 0 ? opposite.pieces : road.pieces
        const line = pieces[i]
        const other = t === seg.start ? pieces[i - 1] : t === seg.end ? pieces[i + 1] : undefined
        const factor = other
          ? lateral / Math.max(0.8, 1 + line.dx * other.dx + line.dz * other.dz)
          : lateral
        const d = t === seg.end ? line.end - line.start : t - seg.start
        const x = line.a.x + line.dx * d - (line.dz + (other?.dz ?? 0)) * factor
        const z = line.a.z + line.dz * d + (line.dx + (other?.dx ?? 0)) * factor
        const u = ((x * cos30 + z * 0.5) / eastScale - grid.x) / grid.step
        const w = ((z * cos30 - x * 0.5) / southScale - grid.z) / grid.step
        return {
          u,
          v: w,
          side: opposite ? (v * surface.width) / road.width : v,
          along: t,
          y: y + lift,
        }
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
        this.patch(surface, piece(seg.start, seg.end, -h, h, 0, 0, 0))
        continue
      }
      if (auroraBridge(road)) {
        // Return the concrete fascia under both sidewalks. The underside
        // and low parapets use the existing batch, UVs and mitered edges.
        const first = 39,
          last = 111
        const a = Math.max(first, seg.start),
          b = Math.min(last, seg.end)
        // A small overhang keeps the fascia clear of the sidewalk edge.
        const edge = walkWidth + 0.02,
          rim = h + edge
        if (b > a) {
          this.project(road, piece(a, b, -rim, rim, -1.2, -1.2, 0))
          for (const side of [-1, 1]) {
            const at = (t: number, inset: number, height: number) => {
              const p = make(t, edge - inset, height, side)
              p.side += height
              return p
            }
            for (const [inset, y] of [
              [0, -1.2],
              [0.24, 0.12],
            ]) {
              this.project(road, [
                at(a, inset, y),
                at(b, inset, y),
                at(b, inset, 0.89),
                at(a, inset, 0.89),
              ])
            }
            this.project(road, piece(a, b, edge - 0.24, edge, 0.89, 0.89, side))
            for (const t of [a, b]) {
              if (t === first || t === last)
                this.project(road, [
                  at(t, 0, 0.12),
                  at(t, 0, 0.89),
                  at(t, 0.24, 0.89),
                  at(t, 0.24, 0.12),
                ])
            }
          }
        }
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
    if (this.walk) m.onBeforeRender = m.material.userData.pavingOcclusion.update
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
  const sidewalk = contacts[1]?.(x, z, street) ?? street
  const walk = contacts[2]?.(x, z, sidewalk) ?? sidewalk
  last.x = x
  last.z = z
  last.height = walk
  last.kind = walk > street ? 'concrete' : street > ground ? 'asphalt' : 'ground'
  return walk
}

/** Highest supporting material. Terrain-only streets have no separate mesh. */
export function pavementKind(x: number, z: number): PavingKind {
  pavementHeight(x, z)
  return last.kind === 'ground' ? streetKind(sharedStreetProfiles(), x, z) : last.kind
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
  const opposite = new Map<Road, Road | false>()
  for (const r of roads) {
    if (r.name !== '7TH NB AVE N') continue
    const south = roads.find(
      (q) =>
        q.name === '7TH SB AVE N' &&
        r.begin.name === q.begin.name &&
        r.end.name === q.end.name &&
        q.pieces.length === r.pieces.length &&
        r.width === q.width,
    )
    if (south) {
      opposite.set(r, south)
      opposite.set(south, false)
    }
  }
  for (const walk of [false, true]) {
    const batch = new Batch(walk, walk ? carriageways(roads) : undefined)
    for (const r of roads) batch.draw(r, walk ? undefined : opposite.get(r))
    if (!walk) batch.parking()
    else {
      batch.forecourt()
      for (const path of walks) batch.draw(path)
    }
    const mesh = batch.mesh(field)
    next.push(pavementIndex(mesh.geometry))
    scene.add(mesh)
  }
  // The promenade bridges a low section of the old seawall between the piers.
  // Use the rendered triangles for walking, landing and footfall emitters.
  const deck = scene.getObjectByName(promenadeName)
  if (deck instanceof T.Mesh) next.push(pavementIndex(deck.geometry))
  contacts = next
  last.x = NaN
}
