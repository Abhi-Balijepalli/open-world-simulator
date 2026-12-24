import * as T from 'three'
import { pavementIndex } from './sidewalkContact.ts'
import { cos30, eastScale, southScale, grids } from './elevation'
import { terrainHeight } from './world'
import { parkingRows, lotEast, stallWidth, type Road } from './urbanNetwork'
import asphalt from '../assets/infrastructure/roads/asphalt_02_diff_1k.jpg'
import aggregate from '../assets/infrastructure/roads/asphalt_02_nor_gl_1k.jpg'
import roughness from '../assets/infrastructure/roads/asphalt_02_arm_1k.jpg'
import concrete from '../assets/infrastructure/roads/concrete_floor_02_diff_1k.jpg'
import grit from '../assets/infrastructure/roads/concrete_floor_02_nor_gl_1k.jpg'

function surface(walk: boolean) {
  const loader = new T.TextureLoader()
  function tile(url: string) {
    const t = loader.load(url)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 8
    t.repeat.setScalar(walk ? 0.5 : 1 / 3)
    return t
  }
  const map = tile(walk ? concrete : asphalt)
  map.colorSpace = T.SRGBColorSpace
  const mat = new T.MeshStandardMaterial({
    map,
    normalMap: tile(walk ? grit : aggregate),
    normalScale: new T.Vector2(0.42, 0.42),
    roughnessMap: walk ? null : tile(roughness),
    roughness: walk ? 0.87 : 0.93,
    side: T.DoubleSide,
  })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec4 road; varying vec4 indexRoad; varying vec2 st;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n indexRoad=road; st=uv;',
      )
    shader.fragmentShader =
      `varying vec4 indexRoad;
      varying vec2 st;
      float band(float x, float w) {
        float delta=max(.0001,fwidth(x)*.56);
        return 1.-smoothstep(w-delta,w+delta,abs(x));
      }
      ` +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float raw = diffuseColor.g;

        float edge=abs(st.x), halfWidth=indexRoad.x;
        float start=st.y-indexRoad.y, finish=indexRoad.z-st.y;
        float dist=min(start,finish);
        vec3 ivory=vec3(.69,.68,.59);
        vec3 amber=vec3(.86,.44,.036);
        ` +
          (walk
            ? `
          float joint=band(fract(st.y/1.85+.5)-.5,.008);
          float border=band(edge-.24,.011);
          float kerb=1.-smoothstep(.235,.24,edge);
          float v=raw*.61+.18+kerb*.05;
          float marker=band(dist-1.66,1.25)*band(edge-.58,.34);
          float stud=band(length(fract(st*16.)-.5),.25);
          vec3 base=mix(vec3(v,v*.97,v*.93),amber*(.68+stud*.29),marker);
          base*=1.-.64*border-.34*joint*(1.-kerb);
          if(indexRoad.w>1.5){
            // Running bond with a soldier course along each side.
            float trim=step(halfWidth-.224,edge);
            vec2 block=mix(st,st.yx,trim)/vec2(.46,.232);
            block.x+=mod(floor(block.y),2.)*.5;
            vec2 grout=fract(block+.5)-.5;
            float joint=max(band(grout.x,.008),band(grout.y,.017));
            float variation=fract(sin(dot(floor(block),vec2(82.13,15.812)))*6239.);
            vec3 brick=mix(vec3(.89,.8,.7),vec3(.64,.54,.479),trim);
            base=brick*v*(.89+.17*variation)*(1.-.39*joint);
          }
          diffuseColor.rgb=base;
        `
            : `
          float wear=clamp(.25+raw*3.5,.38,.98);
          float tracks=abs(fract(edge/3.35)-.5)*3.35;
          float strip=mix(.88,1.,smoothstep(.03,.55,abs(tracks-.8)));
          float edgeLine=band(halfWidth-edge-.48,.055);
          float yellow=band(edge-.12,.054);
          float lane=band(edge-3.36,.068)*step(6.35,halfWidth)*step(6.,mod(st.y,10.));
          float zebra=band(dist-1.65,1.43)*band(fract(st.x*.84+.5)-.5,.21);
          float stop=band(dist-4.3,.20)*step(0.,(finish<start?1.:-1.)*st.x);
          float open=step(4.8,dist);
          float center=yellow*open*step(4.8,halfWidth);
          float white=max(max(lane,edgeLine)*open,max(zebra,stop));
          vec3 base=vec3(raw*.89,raw*.9,raw*.93)*strip;
          base*=.84+.49*texture2D(map,st*.047).r;
          base*=1.-.5*band(halfWidth-edge,.17);
          if(indexRoad.w>0.5){
             center=0.;
             white=band(fract(st.x/${stallWidth}+.5)-.5,.016)*step(abs(st.y),2.55)*step(0.,st.x)*step(st.x,halfWidth);
             base*=.75;
          }
          base=mix(base,ivory,white*wear);
          diffuseColor.rgb=mix(base,amber,center*wear);
        `) +
          `

      `,
      )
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
        road.begin.inset || -10,
        road.length - (road.end.inset || -10),
        road.parking ? 1 : road.walkLift ? 2 : 0,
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
  draw(road: Road) {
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
      if (hi - lo < 12) continue
      const heights = [
        [Math.max(0, lo - 1.35), 0.008],
        [lo + 2.9, 0.008],
        [lo + 4.2, 0.12],
        [hi - 4.2, 0.12],
        [hi - 2.9, 0.008],
        [Math.min(road.length, hi + 1.35), 0.008],
      ]
      for (let j = 1; j < heights.length; j++) {
        const [a, ya] = heights[j - 1],
          [b, yb] = heights[j],
          l = Math.max(a, seg.start),
          r = Math.min(b, seg.end)
        if (l >= r) continue
        const y0 = ya + ((yb - ya) * (l - a)) / (b - a),
          y1 = ya + ((yb - ya) * (r - a)) / (b - a)
        for (const sign of [-1, 1]) {
          const top = piece(l, r, 0, 3.1, y0, y1, sign)
          this.patch(road, sign === 1 ? top : top.reverse())
          for (const side of [0, 3.1]) {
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
  mesh() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('road', new T.Float32BufferAttribute(this.meta, 4))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const m = new T.Mesh(geo, surface(this.walk))
    m.receiveShadow = true
    m.name = this.walk ? 'Campus concrete walks' : 'SDOT street grades'
    return m
  }
}
let contacts: ReturnType<typeof pavementIndex>[] = []

/** Top of the rendered paving in the same local meter frame as terrainHeight. */
export function pavementHeight(x: number, z: number) {
  let y = terrainHeight(x, z)
  for (let i = 0; i < contacts.length; i++) y = contacts[i](x, z, y)
  return y
}

export function pavement(scene: T.Scene, roads: Road[], walks: Road[]) {
  const next: ReturnType<typeof pavementIndex>[] = []
  for (const walk of [false, true]) {
    const batch = new Batch(walk)
    for (const r of roads) batch.draw(r)
    if (!walk) batch.parking()
    else {
      batch.forecourt()
      for (const path of walks) batch.draw(path)
    }
    const mesh = batch.mesh()
    next.push(pavementIndex(mesh.geometry))
    scene.add(mesh)
  }
  contacts = next
}
