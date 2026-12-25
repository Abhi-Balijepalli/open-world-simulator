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
  passage?: { underside: number; supports: Point[][] }
}
type Polygon = T.Vector2[]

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
  const groups: number[][] = [[], [], [], []]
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
  ) {
    // Keep the surviving windows on their original jambs and floor grid.
    const style = b.wall?.userData.facade?.style ?? 0
    const bay = 16 / bayCounts[style],
      pitch = floorPitch(style)
    const horizontal = material === 0 ? patches[0]?.[1]?.x : 0
    const seed = Math.abs(Math.floor(b.x * 253447 + b.z * 12413))
    const offset = ((seed + edge * 7) % 37) * bay
    const sill = b.passage?.underside ?? b.base
    const vertical = Math.max(0.01, top - sill)
    const scaleY = (Math.max(1, Math.round(vertical / pitch)) * pitch) / vertical
    const scaleX = horizontal ? wallWidth(horizontal, bay) / horizontal : 1
    const n = new T.Vector3().crossVectors(u, v)
    const world = (p: T.Vector2, depth = 0) =>
      origin.clone().addScaledVector(u, p.x).addScaledVector(v, p.y).addScaledVector(n, -depth)
    const add = (q: T.Vector3, st: T.Vector2, brightness: number) => {
      pos.push(q.x, q.y, q.z)
      colors.push(brightness, brightness, brightness)
      if (!material) uv.push(offset + st.x * scaleX, (st.y + b.base - sill) * scaleY)
      else uv.push(st.x, material === 1 ? -st.y : st.y)
    }
    const patch = (face: Polygon, depth = 0) => {
      const j = pos.length / 3
      for (const p of face) {
        const q = world(p, depth)
        let light = 1
        for (const h of hits) {
          const d = Math.hypot(h.x - q.x, h.y - q.y, h.z - q.z) / fractureRadius(h.joules, h.charge)
          light = Math.min(light, clamp(0.24 + (d - 1) * 1.6, 0.24, 1))
        }
        add(q, p, depth ? 0.057 : light)
      }
      for (let i = 2; i < face.length; i++) groups[depth ? 2 : material].push(j, j + i - 1, j + i)
    }
    for (const h of ordered) {
      const rel = new T.Vector3(h.x, h.y, h.z).sub(origin)
      const r = fractureRadius(h.joules, h.charge)
      const d = rel.dot(n)
      if (Math.abs(d) >= r) continue
      const radius = Math.sqrt(r * r - d * d)
      const cx = rel.dot(u),
        cy = rel.dot(v)
      const punch = Array.from({ length: 16 }, (_, i) => {
        const a = ((i + 0.2 * Math.sin(i * 4.3 + cx)) * Math.PI * 2) / 16
        return new T.Vector2(cx + radius * Math.cos(a), cy + radius * Math.sin(a))
      })
      // Keep a scorched annulus around the cut. Without this second clip
      // the dark rim would interpolate across an entire undamaged wall.
      const halo = punch.map((p) => new T.Vector2(cx + (p.x - cx) * 1.22, cy + (p.y - cy) * 1.22))
      const remainder: Polygon[] = []
      const charged = h.charge !== undefined
      const rand = random(Math.round((cx * 751 + cy * 51 + radius) * 100))
      const depth = Math.min(material === 2 ? 1.4 : charged ? 7.2 : 1.4, radius * 0.63, b.h * 0.57)
      const wall = v.y === 1 && material === 0
      const width = wall ? Math.max(...patches.flat().map((p) => p.x)) : 0
      function face(vertices: T.Vector3[], light: number, index = 2) {
        const offset = pos.length / 3
        for (const p of vertices) add(p, new T.Vector2(), light)
        for (let k = 2; k < vertices.length; k++)
          groups[index].push(offset, offset + k - 1, offset + k)
      }
      for (const f of patches) {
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
          const mid = p.clone().lerp(q, 0.5)
          const atRim = Math.hypot(mid.x - cx, mid.y - cy) >= 0.89 * radius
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
      // Separate floor bands buckle as the load path fails from the bottom up.
      const bands: Polygon[] = []
      const bottom = low ?? Math.min(b.base, terrainHeight(p.x, p.y), terrainHeight(q.x, q.y)) - 2
      for (let y = bottom - b.base; y < high - b.base; y += 4) {
        const end = Math.min(y + 4, high - b.base)
        bands.push([
          new T.Vector2(0, y),
          new T.Vector2(w, y),
          new T.Vector2(w, end),
          new T.Vector2(0, end),
        ])
      }
      panel(
        new T.Vector3(p.x, b.base, p.y),
        new T.Vector3(q.x - p.x, 0, q.y - p.y).normalize(),
        new T.Vector3(0, 1, 0),
        bands,
        material,
        i,
      )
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
    if (settled) {
      g.computeVertexNormals()
      g.computeBoundingSphere()
    }
    return settled
  }
}

// The surviving mass falls under gravity. Crushed lower bands stop successively
// in a compressed stack. Keep the collision roof in sync with the visible stack.
export function crush(b: Shell, g: T.BufferGeometry, hit?: Strike) {
  const axis = hit ? impactNormal(b, hit) : new T.Vector3()
  const pos = g.getAttribute('position'),
    col = g.getAttribute('color')
  const initial = pos.array.slice(),
    initialColor = col.array.slice()
  const ratio = rubbleHeight(b) / b.h
  const drop = b.h * (1 - ratio)
  return (seconds: number) => {
    const displacement = Math.min(drop, 4.905 * seconds ** 2)
    const progress = displacement / drop
    const sway = Math.min(b.h * 0.044, 3.2) * Math.sin(progress * Math.PI)
    for (let i = 0; i < pos.count; i++) {
      const x = initial[i * 3],
        y = initial[i * 3 + 1] - b.base,
        z = initial[i * 3 + 2]
      if (y <= 0) continue
      const rest = y * ratio
      const shift = clamp((displacement + 3 - y + rest) / 3, 0, 1)
      const fold = shift * Math.min(1, rest * 0.85)
      const kick = sway * (y / b.h)
      const burst = hit
        ? Math.min(1, displacement * 0.6) *
          Math.max(0, 1 - progress) *
          Math.max(0, 1 - Math.abs(b.base + y - hit.y) / 8)
        : 0
      pos.setXYZ(
        i,
        x + axis.x * kick + (fold + burst) * Math.sin(y * 2.1 + z),
        b.base + Math.max(rest, y - displacement),
        z + axis.z * kick + (fold + burst) * Math.cos(y * 3.4 + x),
      )
      const light = (1 - 0.63 * shift) * initialColor[i * 3]
      col.setXYZ(i, light, light, light)
    }
    col.needsUpdate = pos.needsUpdate = true
    if (displacement === drop) g.computeVertexNormals()
    return { height: b.h - displacement, settled: displacement === drop }
  }
}

export function rubbleHeight(b: Shell) {
  return Math.min(0.19 * b.h, 6)
}

// Replace the moving floor stack with a single static mesh. Split the existing
// roof triangulation along its longest edges, so slabs stay within concave lots.
export function rubbleGeometry(b: Shell) {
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
    const base = top - Math.min(0.5, lift * 0.9)
    const bottom = [a, b, c].map((v) => new T.Vector3(v.x, base, -v.y))
    const surface = bottom.map(
      (v) => new T.Vector3(v.x, top + Math.min(0.38, lift * 0.6) * (rand() - 0.57), v.z),
    )
    triangle(surface[0], surface[1], surface[2], 0.3 + rand() * 0.95)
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
    let foot = at(0, 0, bottom),
      peak = at(0, 0, top)
    for (let j = 1; j <= width; j++) {
      const nextFoot = at(j, j === width ? 0 : rand() * Math.min(3, lift), bottom)
      const nextPeak = at(j, 0, top)
      triangle(foot, peak, nextPeak, 0.36 + rand() * 0.45)
      triangle(foot, nextFoot, nextPeak, 0.15 + rand() * 0.35)
      foot = nextFoot
      peak = nextPeak
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geometry.computeVertexNormals()
  return geometry
}
