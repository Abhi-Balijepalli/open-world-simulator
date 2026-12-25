import type { SplitWall, WallSection } from './buildingFinishes.ts'
import type { Tint } from './roofBrick.ts'
import * as T from 'three'
import { type Strike } from './structure.ts'
import { bayCounts, floorPitch, wallWidth } from './wallLayout.ts'
import { clamp, random, terrainHeight, type Point } from './world.ts'

type Shell = {
  x: number
  z: number
  base: number
  h: number
  ring: Point[]
  foundationBottom?: number
  wall?: T.Material
  splitWall?: SplitWall
  wallTint?: Tint
  roofTint?: Tint
  passage?: { underside: number; supports: Point[][] }
}
type Polygon = T.Vector2[]

// Separate indices let individual facade panels hinge away from the backing
// when a floor shears. Keep the temporary rig off the serialized geometry.
type Leaf = { start: number; end: number; low: number; high: number; nx: number; nz: number }
const leaves = new WeakMap<T.BufferGeometry, Leaf[]>()
function updateBounds(g: T.BufferGeometry) {
  g.computeBoundingBox()
  // Include corner rays even when squaring the radius rounds down.
  const bounds = g.boundingBox!.getBoundingSphere((g.boundingSphere ??= new T.Sphere()))
  bounds.radius += 0.0001
}

// Partition a convex patch against the sides of a convex punch. Every outside
// slice is final, while the remaining interior goes to the next clipping plane.
export function cutFace(patch: Polygon, punch: Polygon) {
  const pieces: Polygon[] = []
  let center = patch
  for (let k = 0; k < punch.length; k++) {
    const a = punch[k],
      b = punch[(k + 1) % punch.length]
    const line = (p: T.Vector2) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
    const keep: Polygon = [],
      outside: Polygon = []
    for (let i = 0; i < center.length; i++) {
      const p = center[i],
        q = center[(i + 1) % center.length]
      const dp = line(p),
        dq = line(q)
      ;(dp < 0 ? outside : keep).push(p)
      if (dp < 0 !== dq < 0) {
        const crossing = p.clone().lerp(q, dp / (dp - dq))
        outside.push(crossing)
        keep.push(crossing)
      }
    }
    if (keep.length < 3) return { pieces: [patch], center: [] }
    if (outside.length >= 3) pieces.push(outside)
    center = keep
  }
  return { pieces, center }
}

export function fractureRadius(joules: number, charge?: number) {
  if (charge !== undefined) return 4.5 + 9 * charge
  return clamp(3.35 * Math.sqrt(joules / 450000), 0.65, 8)
}

// Pulse, secondary impact and collision events are stored as points.
// Recover the closest supporting face, including the underside of a span.
export function impactNormal(b: Shell, h: Strike) {
  const normal = new T.Vector3(0, 1, 0)
  let gap = Math.abs(h.y - b.base - b.h)
  if (b.passage && Math.abs(h.y - b.passage.underside) < gap) {
    gap = Math.abs(h.y - b.passage.underside)
    normal.y = -1
  }
  const rings = b.passage && h.y < b.passage.underside ? b.passage.supports : [b.ring]
  for (const ring of rings) {
    let area = 0
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        q = ring[(i + 1) % ring.length]
      area += a.x * q.z - a.z * q.x
    }
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        q = ring[(i + 1) % ring.length]
      const dx = q.x - a.x,
        dz = q.z - a.z,
        len = dx * dx + dz * dz
      if (len < 1e-8) continue
      const u = clamp(((h.x - a.x) * dx + (h.z - a.z) * dz) / len, 0, 1)
      const d = Math.hypot(h.x - a.x - u * dx, h.z - a.z - u * dz)
      if (d >= gap) continue
      gap = d
      normal.set(dz, 0, -dx).multiplyScalar((area < 0 ? -1 : 1) / Math.sqrt(len))
    }
  }
  return normal
}

// Only struck buildings leave the undamaged district batch. Keep the existing
// facade/roof materials and meter UVs, then inset the exposed concrete core.
export function shellGeometry(b: Shell, hits: Strike[]) {
  const pos: number[] = [],
    colors: number[] = [],
    uv: number[] = []
  // Extra intact wall styles follow exterior, roof, fracture core and heat.
  const groups: number[][] = [[], [], [], [], [], [], [], []]
  const skin: Leaf[] = []
  const ring = b.ring.map((p) => new T.Vector2(p.x, p.z))
  if (!T.ShapeUtils.isClockWise(ring)) ring.reverse()
  const ordered = hits
    .slice()
    .sort((a, b) => fractureRadius(b.joules, b.charge) - fractureRadius(a.joules, a.charge))
  const top = b.base + b.h
  function panel(
    origin: T.Vector3,
    u: T.Vector3,
    v: T.Vector3,
    patches: Polygon[],
    material = 0,
    edge = 0,
    horizontal = 0,
    section?: WallSection,
  ) {
    // Keep the surviving windows on their original jambs and floor grid.
    const mainStyle = b.wall?.userData.facade?.style ?? 0
    const style = section?.style ?? mainStyle
    const outer = style === mainStyle ? material : 4 + style
    const bay = 16 / bayCounts[style],
      pitch = floorPitch(style)
    const seed = Math.abs(Math.floor(b.x * 253447 + b.z * 12413))
    const offset = ((seed + edge * 7) % 37) * bay
    const sill = b.passage?.underside ?? b.base
    const vertical = Math.max(0.01, top - sill)
    const scaleY = (Math.max(1, Math.round(vertical / pitch)) * pitch) / vertical
    const scaleX = horizontal ? wallWidth(horizontal, bay) / horizontal : 1
    const n = new T.Vector3().crossVectors(u, v)
    const world = (p: T.Vector2, depth = 0) =>
      origin.clone().addScaledVector(u, p.x).addScaledVector(v, p.y).addScaledVector(n, -depth)
    const add = (q: T.Vector3, st: T.Vector2, brightness: number, finish?: Tint) => {
      pos.push(q.x, q.y, q.z)
      if (finish)
        colors.push(brightness * finish[0], brightness * finish[1], brightness * finish[2])
      else colors.push(brightness, brightness, brightness)
      if (!material) uv.push(offset + st.x * scaleX, (st.y + b.base - sill) * scaleY)
      else uv.push(st.x, material === 1 ? -st.y : st.y)
    }
    const tint =
      section?.tint ?? (material === 0 ? b.wallTint : material === 1 ? b.roofTint : undefined)
    const patch = (face: Polygon, depth = 0) => {
      const j = pos.length / 3
      for (const p of face) {
        const q = world(p, depth)
        let light = 1
        for (const h of hits) {
          const d = Math.hypot(h.x - q.x, h.y - q.y, h.z - q.z) / fractureRadius(h.joules, h.charge)
          light = Math.min(light, clamp(0.24 + (d - 1) * 1.6, 0.24, 1))
        }
        add(q, p, depth ? 0.057 : light, depth ? undefined : tint)
      }
      for (let i = 2; i < face.length; i++) groups[depth ? 2 : outer].push(j, j + i - 1, j + i)
      if (!material && !depth) {
        const low = Math.min(...face.map((p) => p.y)),
          high = Math.max(...face.map((p) => p.y))
        if (high > 0 && high - low > 0.12) {
          skin.push({ start: j, end: j + face.length, low, high, nx: n.x, nz: n.z })
          // Charred inner wall behind the cladding, cut to the same opening.
          patch(face, 0.18)
        }
      }
    }
    for (const h of ordered) {
      const rel = new T.Vector3(h.x, h.y, h.z).sub(origin)
      const r = fractureRadius(h.joules, h.charge)
      const d = rel.dot(n)
      if (Math.abs(d) >= r) continue
      const radius = Math.sqrt(r * r - d * d)
      const cx = rel.dot(u),
        cy = rel.dot(v)
      // Brittle impact breaks out larger facets than a beam. Keep the
      // minimum radius above maxRadius*cos(step) so all cuts stay convex.
      const outline = random(Math.round(cx * 2357 + cy * 775 + radius * 101))
      const phase = outline() * Math.PI,
        sides = h.charge === undefined ? 10 : 16
      const punch = Array.from({ length: sides }, (_, i) => {
        const a = phase + (i * Math.PI * 2) / sides
        const r = radius * (1 + (outline() - 0.5) * (sides === 10 ? 0.16 : 0.06))
        return new T.Vector2(cx + r * Math.cos(a), cy + r * Math.sin(a))
      })
      // Keep a scorched annulus around the cut. Without this second clip
      // the dark rim would interpolate across an entire undamaged wall.
      const halo = punch.map((p) => new T.Vector2(cx + (p.x - cx) * 1.22, cy + (p.y - cy) * 1.22))
      const remainder: Polygon[] = []
      const charged = h.charge !== undefined
      const rand = random(Math.round((cx * 751 + cy * 51 + radius) * 100))
      // As an opening grows the impacts can reach further into the same bay.
      // Keep the inset shallow on slender passage supports.
      const limit = material === 2 ? 1.4 : charged ? 7.2 : 1.4 + Math.max(0, radius - 3.35) * 0.48
      const depth = Math.min(limit, radius * 0.63, b.h * 0.57)
      const wall = v.y === 1 && material === 0
      const width = horizontal
      function face(vertices: T.Vector3[], light: number, index = 2) {
        const offset = pos.length / 3
        for (const p of vertices) add(p, new T.Vector2(), light)
        for (let k = 2; k < vertices.length; k++)
          groups[index].push(offset, offset + k - 1, offset + k)
      }
      for (const f of patches) {
        const reach = radius * 1.33
        if (
          f.every((p) => p.x < cx - reach) ||
          f.every((p) => p.x > cx + reach) ||
          f.every((p) => p.y < cy - reach) ||
          f.every((p) => p.y > cy + reach)
        ) {
          remainder.push(f)
          continue
        }
        const haloCut = cutFace(f, halo)
        remainder.push(...haloCut.pieces)
        if (!haloCut.center.length) continue
        const { pieces, center } = cutFace(haloCut.center, punch)
        remainder.push(...pieces)
        if (!center.length) continue
        patch(center, depth)
        if (wall && depth > 0.8) {
          // Deep vertical supports visible through several storeys. Clip
          // their faces to the same punch so they cannot cross the facade.
          for (let x = Math.ceil((cx - radius) / 4.25) * 4.25; x < cx + radius; x += 4.25) {
            const strip = [
              new T.Vector2(x - 0.21, cy - radius),
              new T.Vector2(x + 0.21, cy - radius),
              new T.Vector2(x + 0.21, cy + radius),
              new T.Vector2(x - 0.21, cy + radius),
            ]
            const core = cutFace(center, strip).center
            if (core.length)
              face(
                core.map((p) => world(p, depth * 0.67)),
                0.25,
              )
          }
        }
        for (let j = 0; j < center.length; j++) {
          const p = center[j],
            q = center[(j + 1) % center.length]
          const len = p.distanceTo(q)
          if (len < 0.015) continue
          // Only an edge lying on the actual punch is a broken jamb.
          // Adjacent bays can otherwise grow bright seams through the void.
          const atRim = punch.some((a, k) => {
            const b = punch[(k + 1) % punch.length]
            const on = (s: T.Vector2) =>
              Math.abs((s.x - a.x) * (b.y - a.y) - (s.y - a.y) * (b.x - a.x)) < 1e-5
            return on(p) && on(q)
          })
          // Floor edges break back by different distances. Give the
          // snapped slab a top, a dark underside and a torn aggregate face.
          if (wall && !atRim && Math.abs(p.y - q.y) < 0.001 && p.x < q.x && depth > 0.4) {
            const count = Math.max(2, Math.ceil(len / 1.32))
            let left = p,
              edge = depth * (0.13 + 0.51 * rand())
            for (let k = 1; k <= count; k++) {
              const right = p.clone().lerp(q, k / count)
              const next = depth * (0.07 + 0.47 * rand())
              const a = world(left, edge),
                c = world(right, next)
              const low = a.clone(),
                other = c.clone()
              low.y -= 0.24
              other.y -= 0.24
              const backL = world(left, depth),
                backR = world(right, depth)
              face([a, c, backR, backL], 0.55)
              face([low, other, backR, backL], 0.15)
              face([a, c, other, low], 0.65 + 0.53 * rand())
              // Exposed reinforcement droops where the floor has sheared.
              if (rand() < 0.69) {
                const start = a.clone().lerp(c, 0.35),
                  end = start.clone().addScaledVector(n, edge * 0.68)
                end.y -= 0.32 + rand() * 1.46
                face(
                  [
                    start,
                    end,
                    end.clone().addScaledVector(u, 0.046),
                    start.clone().addScaledVector(u, 0.046),
                  ],
                  0.35,
                )
              }
              left = right
              edge = next
            }
          }
          // No vertical seams along interior floor or roof triangulation.
          if (!atRim) continue
          const count = Math.ceil(len / 1.15)
          let a = p
          for (let k = 1; k <= count; k++) {
            const c = p.clone().lerp(q, k / count)
            const t = Math.min(depth * 0.41, 0.17 + rand() * 0.48)
            face([world(a), world(c), world(c, t), world(a, t)], 0.62 + rand() * 0.67)
            face([world(a, t), world(c, t), world(c, depth), world(a, depth)], 0.19 + rand() * 0.12)
            if (charged && rand() < 0.82) {
              const inner = (p: T.Vector2) =>
                p.clone().lerp(new T.Vector2(cx, cy), 0.008 + rand() * 0.027)
              face([world(a), world(c), world(inner(c), t * 0.27), world(inner(a), t * 0.27)], 1, 3)
            }
            if (wall && rand() < 0.47) {
              const delta = new T.Vector2(a.x - cx, a.y - cy)
              const tip = a.clone().addScaledVector(delta, 0.08 + rand() * 0.48)
              tip.x = clamp(tip.x, 0, width)
              tip.y = clamp(tip.y, (b.passage?.underside ?? b.base) - b.base, b.h)
              const kink = a
                .clone()
                .lerp(tip, 0.52)
                .addScaledVector(new T.Vector2(-delta.y, delta.x), 0.048 * (rand() - 0.5))
              const wide = kink.clone().addScaledVector(new T.Vector2(-delta.y, delta.x), 0.006)
              face(
                [
                  world(a, -0.009),
                  world(a.clone().lerp(c, 0.134), -0.009),
                  world(wide, -0.009),
                  world(kink, -0.009),
                ],
                0.038,
              )
              face([world(kink, -0.009), world(wide, -0.009), world(tip, -0.009)], 0.04)
            }
            a = c
          }
        }
      }
      patches = remainder
    }
    for (const f of patches) patch(f)
  }
  const plan = ring.map((p) => new T.Vector2(p.x, -p.y))
  panel(
    new T.Vector3(0, top, 0),
    new T.Vector3(1, 0, 0),
    new T.Vector3(0, 0, -1),
    T.ShapeUtils.triangulateShape(plan, []).map((face) => face.map((i) => plan[i])),
    1,
  )
  function walls(points: Polygon, low: number | undefined, high: number, material: number) {
    if (!T.ShapeUtils.isClockWise(points)) points.reverse()
    for (let i = 0; i < points.length; i++) {
      const p = points[i],
        q = points[(i + 1) % points.length],
        w = p.distanceTo(q)
      if (w < 0.001) continue
      // Preserve complete window rows and align slab fractures with the
      // actual facade grid. Only subdivide struck buildings.
      const sections =
        material === 0 && b.splitWall?.edge === i ? b.splitWall.sections : [undefined]
      const along = new T.Vector3(q.x - p.x, 0, q.y - p.y).normalize()
      for (const section of sections) {
        const width = section ? w * (section.to - section.from) : w
        const bands: Polygon[] = []
        const bottom = low ?? Math.min(b.base, terrainHeight(p.x, p.y), terrainHeight(q.x, q.y)) - 2
        const style = section?.style ?? b.wall?.userData.facade?.style ?? 0
        const sill = low ?? b.base
        const rows = Math.max(1, Math.round((high - sill) / floorPitch(style)))
        const step = (high - sill) / rows
        const cols = material ? 1 : clamp(Math.round(width / 4.4), 1, 28)
        for (let row = bottom < sill ? -1 : 0; row < rows; row++) {
          const y = (row < 0 ? bottom : sill + row * step) - b.base
          const end = sill + (row + 1) * step - b.base
          for (let j = 0; j < cols; j++) {
            const left = (width * j) / cols,
              right = (width * (j + 1)) / cols
            bands.push([
              new T.Vector2(left, y),
              new T.Vector2(right, y),
              new T.Vector2(right, end),
              new T.Vector2(left, end),
            ])
          }
        }
        panel(
          new T.Vector3(p.x, b.base, p.y).addScaledVector(along, (section?.from ?? 0) * w),
          along,
          new T.Vector3(0, 1, 0),
          bands,
          material,
          i,
          width,
          section,
        )
      }
    }
  }
  walls(ring, b.passage?.underside, top, 0)
  // The load-bearing walls remain below the bridge until it actually falls.
  // A shot from the street recesses the soffit upward into the slab.
  if (b.passage) {
    const y = b.passage.underside
    panel(
      new T.Vector3(0, y, 0),
      new T.Vector3(1, 0, 0),
      new T.Vector3(0, 0, 1),
      T.ShapeUtils.triangulateShape(ring, []).map((face) => face.map((i) => ring[i])),
      2,
    )
    for (const support of b.passage.supports)
      walls(
        support.map((p) => new T.Vector2(p.x, p.z)),
        b.foundationBottom ?? b.base - 5,
        y,
        2,
      )
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  let start = 0
  groups.forEach((indices, i) => {
    if (indices.length) g.addGroup(start, indices.length, i)
    start += indices.length
  })
  g.setIndex(groups.flat())
  leaves.set(g, skin)
  g.computeVertexNormals()
  return g
}

// The curtain wall and exposed floor lips can fail locally while the
// remaining columns still carry the roof. Store only vertices in the
// affected bays. Restoring the journal jumps straight to the same rest pose.
export function buckle(b: Shell, g: T.BufferGeometry, hit: Strike) {
  const pos = g.getAttribute('position')
  const radius = fractureRadius(hit.joules, hit.charge)
  const normal = impactNormal(b, hit)
  const low = b.passage?.underside ?? b.base
  // Keep the skin intact outside the opening. Only the damaged interior
  // panels sag, so UVs and seams between adjacent bays remain watertight.
  const inside = new Uint8Array(pos.count)
  const ids = g.getIndex()!
  for (const group of g.groups)
    if (group.materialIndex === 2)
      for (let i = group.start; i < group.start + group.count; i++) inside[ids.getX(i)] = 1
  const affected: { i: number; x: number; y: number; z: number; drop: number; wait: number }[] = []
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    if (!inside[i] || y <= low || y >= b.base + b.h - 0.01) continue
    const d = Math.hypot(x - hit.x, y - hit.y, z - hit.z) / radius
    if (d >= 1.23) continue
    const recessed = (hit.x - x) * normal.x + (hit.y - y) * normal.y + (hit.z - z) * normal.z
    const weight = clamp((1.23 - d) / 0.34, 0, 1) * clamp(recessed / 0.68, 0, 1)
    const drop = Math.min(
      y - low,
      weight * radius * (0.073 + 0.097 * (0.5 + 0.5 * Math.sin(x * 0.69 + z * 0.47 + y * 1.6))),
    )
    const wait = 0.07 * Math.max(0, (y - hit.y) / 4) + 0.15 * d
    affected.push({ i, x, y, z, drop, wait })
  }
  return (seconds: number) => {
    let settled = true
    for (const p of affected) {
      const d = Math.min(p.drop, 4.905 * Math.max(0, seconds - p.wait) ** 2)
      if (d < p.drop) settled = false
      pos.setXYZ(p.i, p.x - normal.x * d * 0.4, p.y - d, p.z - normal.z * d * 0.4)
    }
    pos.needsUpdate = true
    if (settled) g.computeVertexNormals()
    updateBounds(g)
    return settled
  }
}

// Concentrated failures initiate at the most heavily damaged storey.
// Nearby hits reinforce it, while an unrelated roof strike cannot drag the
// failure plane into an intact storey halfway between two openings.
type Mass = Pick<Shell, 'base' | 'h' | 'ring'>
export function failureZone(b: Mass, hits: readonly Strike[] = []) {
  let pivot = 0,
    score = 0,
    weight = 0,
    x = 0,
    z = 0
  const floors = new Map<number, number>()
  for (const h of hits) {
    const w = fractureRadius(h.joules, h.charge) ** 2
    const row = Math.floor((h.y - b.base) / 4)
    floors.set(row, (floors.get(row) ?? 0) + w)
    weight += w
    x += h.x * w
    z += h.z * w
  }
  for (const h of hits) {
    const row = Math.floor((h.y - b.base) / 4)
    const local =
      floors.get(row)! + 0.36 * ((floors.get(row - 1) ?? 0) + (floors.get(row + 1) ?? 0))
    if (local >= score) {
      pivot = clamp(h.y - b.base - 1.8, 0, Math.max(0, b.h - 3.2))
      score = local
    }
  }
  const point = weight ? { x: x / weight, z: z / weight } : undefined
  return {
    point,
    interval(height: number) {
      const span = clamp((b.h - height) / (1 - rubbleHeight(b) / b.h), 0, b.h)
      const low = clamp(pivot - 0.62 * span, 0, b.h - span)
      return { low, high: low + span }
    },
  }
}

// Still-supported storeys stay rigid. The free upper block drops onto a
// widening compression band, and failed wall leaves rotate about their
// floor edge. All distances are sampled from rest rather than accumulated.
export function crush(b: Shell, g: T.BufferGeometry, strikes: Strike | readonly Strike[] = []) {
  const zone = failureZone(b, 'joules' in strikes ? [strikes] : strikes)
  const pos = g.getAttribute('position'),
    col = g.getAttribute('color')
  const initial = pos.array.slice(),
    shade = col.array.slice()
  const ratio = rubbleHeight(b) / b.h,
    drop = b.h * (1 - ratio)
  const axis = new T.Vector2(
    zone.point ? zone.point.x - b.x : 0,
    zone.point ? zone.point.z - b.z : 0,
  )
  const reach = axis.length()
  axis.normalize()
  const projection = (x: number, z: number) => (x - b.x) * axis.x + (z - b.z) * axis.y
  let near = 0,
    far = 0
  for (const q of b.ring) {
    const d = projection(q.x, q.z)
    near = Math.max(near, d)
    far = Math.min(far, d)
  }
  const span = Math.max(0.1, near - far)
  const lean = Math.min(3.1, b.h * 0.067, span * 0.19, reach * 0.38)
  const pieces = leaves.get(g) ?? []
  const rand = random(Math.round(b.x * 491 + b.z * 31))
  const hinges = pieces.map((q) => ({
    ...q,
    side: (rand() < 0.31 ? -0.56 : 0.85) * (0.54 + rand() * 0.58),
  }))
  let previous = -1
  return (seconds: number) => {
    const displacement = Math.min(drop, 4.905 * seconds ** 2)
    const height = b.h - displacement,
      settled = displacement === drop
    const { low, high } = zone.interval(height)
    const sway = lean * Math.sin((Math.PI * displacement) / drop)
    for (let i = 0; i < pos.count; i++) {
      const x = initial[3 * i],
        y = initial[3 * i + 1] - b.base,
        z = initial[3 * i + 2]
      if (y <= 0) continue
      const fallen = clamp(y - low, 0, high - low) * (1 - ratio)
      const lift = clamp((y - low) / Math.max(1, b.h - low), 0, 1)
      const tilt = clamp((projection(x, z) - far) / span, 0, 1)
      const shift = sway * lift
      pos.setXYZ(
        i,
        x + axis.x * shift,
        b.base + y - fallen - shift * tilt * 0.72,
        z + axis.y * shift,
      )
      const crushed =
        clamp((Math.min(high - y, y - low) + 1.4) / 1.4, 0, 1) * Math.min(1, displacement)
      const light = shade[i * 3] * (1 - 0.72 * crushed)
      col.setXYZ(i, light, light, light)
    }
    for (const tile of hinges) {
      const amount = clamp(
        (Math.min(high, tile.high) - Math.max(low, tile.low)) / (tile.high - tile.low),
        0,
        1,
      )
      if (!amount) continue
      const rise = 1 - amount * (1 - ratio)
      const fold = tile.side * Math.sqrt(1 - rise * rise)
      for (let j = tile.start; j < tile.end; j++) {
        const arm = fold * Math.max(0, initial[3 * j + 1] - b.base - tile.low)
        pos.setX(j, pos.getX(j) + arm * tile.nx)
        pos.setZ(j, pos.getZ(j) + arm * tile.nz)
      }
    }
    col.needsUpdate = pos.needsUpdate = true
    updateBounds(g)
    if (settled || Math.abs(displacement - previous) > 0.32) {
      g.computeVertexNormals()
      previous = displacement
    }
    return { height, settled }
  }
}

export function rubbleHeight(b: Pick<Shell, 'h'>) {
  return Math.min(0.19 * b.h, 6)
}

// Replace the moving floor stack with a single static mesh. Split the existing
// roof triangulation along its longest edges, so slabs stay within concave lots.
export function rubbleGeometry(b: Shell, hits: readonly Strike[] = []) {
  const focus = failureZone(b, hits).point
  const damage = (x: number, z: number) =>
    focus ? Math.max(0, 1 - Math.hypot(x - focus.x, z - focus.z) / 12) : 0
  const rand = random(Math.round(b.x * 577 + b.z * 47))
  const ring = b.ring.map((p) => new T.Vector2(p.x, -p.z))
  const lift = rubbleHeight(b),
    top = b.base + lift
  const positions: number[] = [],
    colors: number[] = []
  const triangle = (a: T.Vector3, b: T.Vector3, c: T.Vector3, shade: number) => {
    for (const p of [a, b, c]) {
      positions.push(p.x, p.y, p.z)
      colors.push(shade, shade, shade)
    }
  }
  function slab(a: T.Vector2, b: T.Vector2, c: T.Vector2, depth: number) {
    const ab = a.distanceToSquared(b),
      bc = b.distanceToSquared(c),
      ca = c.distanceToSquared(a)
    const longest = Math.max(ab, bc, ca)
    if (longest > 27 && depth < 10 && positions.length < 16800) {
      const [p, q, r] = longest === ab ? [a, b, c] : longest === bc ? [b, c, a] : [c, a, b]
      const m = p.clone().lerp(q, 0.37 + rand() * 0.26)
      slab(p, m, r, depth + 1)
      slab(m, q, r, depth + 1)
      return
    }
    const char = damage((a.x + b.x + c.x) / 3, -(a.y + b.y + c.y) / 3)
    const base = top - Math.min(0.94, lift * 0.9)
    const bottom = [a, b, c].map((v) => new T.Vector3(v.x, base, -v.y))
    const surface = bottom.map(
      (v) =>
        new T.Vector3(v.x, top + Math.min(0.52, lift * 0.56) * (rand() - 0.65 - 0.44 * char), v.z),
    )
    triangle(surface[0], surface[1], surface[2], (0.38 + rand() * 0.79) * (1 - 0.68 * char))
    // Fractured lengths of reinforcement sit within the broken slab,
    // catching light where the darker aggregate has been torn away.
    if (longest > 3 && rand() < 0.32) {
      const [a, b, c] = surface
      const line = (u: number, v: number) => a.clone().lerp(b, u).lerp(c, v)
      const off = Math.min(0.08, 0.085 / Math.sqrt(longest))
      const start = line(0.08, 0.23),
        stop = line(0.89, 0.23)
      const ridge = start.clone().lerp(stop, 0.62)
      ridge.y = Math.min(top + 0.18, ridge.y + 0.18)
      const cross = c.clone().sub(a).multiplyScalar(off)
      const skew = ridge.clone().add(cross)
      triangle(start, ridge, skew, 0.21)
      triangle(start, skew, start.clone().add(cross), 0.33)
      triangle(stop, ridge, skew, 0.16)
      triangle(stop, skew, stop.clone().add(cross), 0.25)
    }
    for (let j = 0; j < 3; j++) {
      const k = (j + 1) % 3
      triangle(bottom[j], surface[j], surface[k], 0.22)
      triangle(bottom[j], surface[k], bottom[k], 0.29)
    }
  }
  for (const [a, b, c] of T.ShapeUtils.triangulateShape(ring, []))
    slab(ring[a], ring[b], ring[c], 0)
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      c = ring[(i + 1) % ring.length]
    const width = Math.max(1, Math.ceil(a.distanceTo(c) / 2.2))
    const bottom = Math.min(b.base, terrainHeight(a.x, -a.y), terrainHeight(c.x, -c.y)) - 2
    const offset = new T.Vector2(c.y - a.y, a.x - c.x)
      .normalize()
      .multiplyScalar(T.ShapeUtils.isClockWise(ring) ? -1 : 1)
    const at = (j: number, spread: number, y: number) => {
      const point = a
        .clone()
        .lerp(c, j / width)
        .addScaledVector(offset, spread)
      return new T.Vector3(point.x, y, -point.y)
    }
    // A steep skirt of piled masonry with slumped panels poking out.
    // The support height stays tied to the original collision footprint.
    const spread = Math.min(1.85, lift * 0.47)
    let foot = at(0, 0, bottom),
      shoulder = at(0, 0, b.base + lift * 0.42),
      peak = at(0, 0, top)
    for (let j = 1; j <= width; j++) {
      const q = at(j, 0, top)
      const char = damage(q.x, q.z)
      const toe = j === width ? 0 : spread * (0.44 + 0.56 * rand() + char * 0.35)
      const nextFoot = at(j, toe, bottom)
      const nextShoulder = at(
        j,
        toe * (0.52 + 0.61 * rand()),
        b.base + lift * (j === width ? 0.42 : 0.21 + 0.6 * rand()),
      )
      const nextPeak = at(j, 0, top - (j === width ? 0 : Math.min(0.24, lift * 0.13) * rand()))
      const tone = 1 - 0.47 * char
      triangle(foot, shoulder, nextFoot, tone * (0.19 + rand() * 0.27))
      triangle(nextFoot, shoulder, nextShoulder, tone * (0.38 + rand() * 0.25))
      triangle(shoulder, peak, nextPeak, tone * (0.43 + rand() * 0.42))
      triangle(shoulder, nextShoulder, nextPeak, tone * (0.25 + rand() * 0.51))
      if (rand() < 0.65 && lift > 1) {
        const a = shoulder.clone().lerp(peak, rand() * 0.55)
        const c = nextShoulder.clone().lerp(nextPeak, rand() * 0.75)
        const edge = new T.Vector3(offset.x, 0.15, -offset.y).multiplyScalar(0.17 + 0.51 * rand())
        const exposed = a.clone().add(edge),
          broken = c.clone().add(edge)
        triangle(a, c, exposed, 0.8 * tone)
        triangle(c, exposed, broken, 0.73 * tone)
        const low = exposed.clone()
        low.y -= 0.27
        triangle(exposed, broken, low, 0.33 * tone)
      }
      foot = nextFoot
      shoulder = nextShoulder
      peak = nextPeak
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}
