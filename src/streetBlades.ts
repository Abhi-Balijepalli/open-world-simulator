import * as T from 'three'
import { terrainHeight, type Point } from './world.ts'
import { roadbeds } from './distantStreets.ts'
import { districtRoads, type Road } from './urbanNetwork.ts'

type Axis = { dx: number; dz: number }
type Arm = Axis & { name: string; width: number }

// Remove the survey's split-carriageway tags but retain actual neighborhood
// prefixes and suffixes. Use one tile for both directions of a divided road.
export function bladeLabel(name: string) {
  return name
    .replace(/ (?:EAST RDWY |(?:[NSEW](?:R|B)? )+)(?=(?:AVE|WAY|ST|PL)\b)/g, ' ')
    .replace(/ BR(?: WB)?$/, ' BRIDGE')
    .replace(/ AV ET\b/, ' AVE EXT')
    .replace(/ AL\b/, ' ALLEY')
    .replace(/\d+(?:ST|ND|RD|TH)\b|[A-Z]+/g, (w) => {
      if (/^[NS]?[EW]$|^[NS]$/.test(w)) return w
      if (w.startsWith('MC')) return 'Mc' + w[2] + w.slice(3).toLowerCase()
      return w[0] + w.slice(1).toLowerCase()
    })
}

export const junction = (p: Point) => Math.round(p.x * 2) * 65536 + Math.round(p.z * 2)

// Use the same endpoint cells and 30-degree crossing threshold as the
// roadbed painter. A bend or carriageway split is not a named cross street.
export function signJunctions(roads: Road[] = districtRoads()) {
  const nodes = new Map<number, Arm[]>()
  const streets = new Map<string, (Point & Axis)[]>()
  function add(name: string, width: number, p: Point, a: number, b: number) {
    const k = junction(p)
    const length = Math.hypot(a, b)
    if (length < 0.01) return
    const list = nodes.get(k) ?? []
    const direction = { dx: a / length, dz: b / length }
    list.push({ name, width, ...direction })
    nodes.set(k, list)
    let ends = streets.get(name)
    if (!ends) streets.set(name, (ends = []))
    ends.push({ x: p.x, z: p.z, ...direction })
  }
  for (const { name, width, points: q } of roadbeds) {
    const p = q[0],
      r = q.at(-1)!,
      s = q.at(-2)!
    add(name, width, p, q[1].x - p.x, q[1].z - p.z)
    add(name, width, r, s.x - r.x, s.z - r.z)
  }
  for (const { name, width, length, frame } of roads) {
    for (const at of [0, length]) {
      const p = frame(at, 0)
      add(name, width, p, p.dx, p.dz)
    }
  }
  function crossing(point: Point, name: string, axis: Axis) {
    let best: Arm | undefined
    for (const arm of nodes.get(junction(point)) ?? []) {
      if (arm.name === name || Math.abs(arm.dx * axis.dz - arm.dz * axis.dx) <= 0.5) continue
      if ((!best || arm.width > best.width) && bladeLabel(arm.name) !== bladeLabel(name)) best = arm
    }
    return best
  }
  // Share the sign bearings and names with the HUD. A second nearest
  // centerline could be a parallel road or an elevated span.
  function nearest(street: string, p: Point, radius = 120) {
    let name = ''
    for (const q of streets.get(street) ?? []) {
      const d = Math.hypot(q.x - p.x, q.z - p.z)
      if (d >= radius) continue
      const arm = crossing(q, street, q)
      if (arm) {
        name = arm.name
        radius = d
      }
    }
    if (name) return { name, distance: Math.round(radius) }
  }
  return Object.assign(crossing, { nearest })
}

export const streetCorners = signJunctions()

type Tile = { u: number; v: number; w: number; h: number; meters: number }

// Pack labels by actual typeset width. A gutter around each tile keeps
// distant mip levels from sampling the next street's white border.
const size = 3840
function atlas(names: string[]) {
  const c = document.createElement('canvas')
  const pitch = 76,
    pad = 4,
    height = pitch - 2 * pad
  const ctx = c.getContext('2d')!
  const font = 'bold 52px Arial, sans-serif'
  ctx.font = font
  const labels = new Map(names.map((name) => [name, bladeLabel(name)]))
  const entries = [...new Set(labels.values())].map((text) => ({
    text,
    width: Math.round(T.MathUtils.clamp(ctx.measureText(text).width * 0.93 + 38, 244, 448)),
    x: 0,
    y: 0,
  }))
  let x = pad,
    y = pad
  for (const entry of entries) {
    if (x + entry.width + pad > size) {
      x = pad
      y += pitch
    }
    entry.x = x
    entry.y = y
    x += entry.width + 2 * pad
  }
  const rows = y - pad + pitch
  c.width = size
  c.height = Math.min(3584, rows)
  ctx.scale(1, c.height / rows)
  ctx.fillStyle = '#006847'
  ctx.fillRect(0, 0, size, rows)
  ctx.font = font
  ctx.textAlign = 'center'
  ctx.lineWidth = 1.8
  ctx.strokeStyle = '#d7ebdf'
  const tiles = new Map<string, Tile>()
  for (const { text, width, x, y } of entries) {
    ctx.beginPath()
    ctx.roundRect(x + 3.5, y + 3.5, width - 7, height - 7, 5.5)
    ctx.stroke()
    ctx.fillStyle = '#f9fff9'
    ctx.fillText(text, x + width / 2, y + 50, width - 36)
    for (const u of [x + 10, x + width - 10]) {
      ctx.fillStyle = '#173a31'
      ctx.beginPath()
      ctx.arc(u, y + height / 2 + 1, 2.9, 0, 2 * Math.PI)
      ctx.fill()
      ctx.fillStyle = '#c8d6d3'
      ctx.beginPath()
      ctx.arc(u, y + height / 2, 2.2, 0, 2 * Math.PI)
      ctx.fill()
    }
    tiles.set(text, {
      u: x / size,
      v: 1 - (y + height) / rows,
      w: width / size,
      h: height / rows,
      meters: width * 0.0052,
    })
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 16
  const byName = new Map([...labels].map(([name, text]) => [name, tiles.get(text)!]))
  return { tex, byName }
}

// Opposing faces have independent UVs and normals. The four edge strips
// share vertices and sample the trim for a thin weathered aluminum edge.
const order = [0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]
for (const [a, b] of [
  [0, 1],
  [1, 3],
  [3, 2],
  [2, 0],
]) {
  const c = 8 + a,
    d = 8 + b,
    e = 12 + (a ^ 1),
    f = 12 + (b ^ 1)
  order.push(c, e, d, d, e, f)
}

type Site = Point & Axis & { name: string; sign: number }
export function streetBlades(scene: T.Scene) {
  const pairs: { p: Site; other: string; across: Axis; signal: boolean }[] = []
  const g = new T.BufferGeometry()
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      emissive: 0x838383,
      roughness: 0.56,
    }),
  )
  mesh.name = 'Street signs'
  scene.add(mesh)
  const xyz: number[] = [],
    uv: number[] = [],
    centers: T.Vector3[] = []
  function blade(tile: Tile, axis: Axis, post: T.Vector3, y: number, extension: number) {
    const width = tile.meters * (extension ? 1.13 : 1)
    const half = 0.011
    for (const edge of [false, true])
      for (const face of [1, -1])
        for (const b of [0, 1])
          for (const a of [0, 1]) {
            const along = extension * (width / 2 + 0.114) + face * (a - 0.5) * width
            xyz.push(
              post.x + axis.dx * along - axis.dz * face * half,
              post.y + y + (b - 0.5) * (extension ? 0.39 : 0.354),
              post.z + axis.dz * along + axis.dx * face * half,
            )
            uv.push(tile.u + (edge ? 3.5 / size : a * tile.w), tile.v + (edge ? 0.5 : b) * tile.h)
          }
  }
  const prev = new T.Vector3(Infinity, 0, 0)
  let detail = -1
  return {
    add(p: Site, other: string, across: Axis, lift = 0, signal = false) {
      const center = new T.Vector3(p.x, terrainHeight(p.x, p.z) + lift, p.z)
      centers.push(center)
      pairs.push({ p, other, across, signal })
    },
    finish() {
      const { tex, byName } = atlas([...new Set(pairs.flatMap(({ p, other }) => [p.name, other]))])
      mesh.material.map = mesh.material.emissiveMap = tex
      pairs.forEach(({ p, other, across, signal }, i) => {
        const center = centers[i]
        // Cantilever from a signal mast toward the intersection. A center
        // mount on the tall pole would hide half the lettering on its back.
        const towardRoad = (across.dx * p.dz - across.dz * p.dx) * p.sign
        blade(byName.get(other)!, across, center, 3.19, signal ? Math.sign(towardRoad) : 0)
        blade(byName.get(p.name)!, p, center, 3.62, signal ? p.sign : 0)
      })
      pairs.length = 0
      g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      const indices = new Uint32Array(centers.length * 2 * order.length)
      for (let i = 0; i < indices.length; i++)
        indices[i] = Math.floor(i / order.length) * 16 + order[i % order.length]
      // DynamicDrawUsage forces WebGPU to upload the whole buffer even
      // when stationary. Only the visible prefix changes after travel.
      g.setIndex(new T.BufferAttribute(indices, 1))
      g.computeVertexNormals()
      g.computeBoundingSphere()
      mesh.visible = false
      xyz.length = uv.length = 0
    },
    refresh(camera: T.Camera, quality: number) {
      if (detail === quality && prev.distanceToSquared(camera.position) < 625) return
      prev.copy(camera.position)
      detail = quality
      const radius = 390 * [0.5, 0.75, 1, 1.45][quality]
      const index = g.index!
      let n = 0
      for (let i = 0; i < centers.length; i++) {
        // Match Fleet's vertical falloff so posts and blades cull together.
        const p = centers[i]
        if (
          (p.x - prev.x) ** 2 + (p.z - prev.z) ** 2 + (0.65 * (p.y - prev.y)) ** 2 >=
          radius * radius
        )
          continue
        for (let base = i * 32; base < i * 32 + 32; base += 16)
          for (const k of order) index.array[n++] = base + k
      }
      mesh.visible = n > 0
      g.setDrawRange(0, n)
      if (n) {
        index.clearUpdateRanges()
        index.addUpdateRange(0, n)
        index.needsUpdate = true
      }
    },
  }
}
