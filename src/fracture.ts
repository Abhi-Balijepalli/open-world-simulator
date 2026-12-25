import * as T from 'three'
import { type Strike } from './structure.ts'
import { clamp, random, terrainHeight, type Point } from './world.ts'

type Shell = {
  x: number
  z: number
  base: number
  h: number
  ring: Point[]
  foundationBottom?: number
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

export function fractureRadius(joules: number) {
  return clamp(3.35 * Math.sqrt(joules / 450000), 0.65, 8)
}

// Only struck buildings leave the undamaged district batch. Keep the existing
// facade/roof materials and meter UVs, then inset the exposed concrete core.
export function shellGeometry(b: Shell, hits: Strike[]) {
  const pos: number[] = [],
    colors: number[] = [],
    uv: number[] = []
  const groups: number[][] = [[], [], []]
  const ring = b.ring.map((p) => new T.Vector2(p.x, p.z))
  if (!T.ShapeUtils.isClockWise(ring)) ring.reverse()
  const top = b.base + b.h
  function panel(origin: T.Vector3, u: T.Vector3, v: T.Vector3, patches: Polygon[], material = 0) {
    const n = new T.Vector3().crossVectors(u, v)
    const world = (p: T.Vector2, depth = 0) =>
      origin.clone().addScaledVector(u, p.x).addScaledVector(v, p.y).addScaledVector(n, -depth)
    const add = (q: T.Vector3, st: T.Vector2, brightness: number) => {
      pos.push(q.x, q.y, q.z)
      colors.push(brightness, brightness, brightness)
      uv.push(st.x, material === 1 ? -st.y : st.y)
    }
    const patch = (face: Polygon, depth = 0) => {
      const j = pos.length / 3
      for (const p of face) {
        const q = world(p, depth)
        let light = 1
        for (const h of hits) {
          const d = Math.hypot(h.x - q.x, h.y - q.y, h.z - q.z) / fractureRadius(h.joules)
          light = Math.min(light, clamp(0.24 + (d - 1) * 1.6, 0.24, 1))
        }
        add(q, p, depth ? 0.057 : light)
      }
      for (let i = 2; i < face.length; i++) groups[depth ? 2 : material].push(j, j + i - 1, j + i)
    }
    for (const h of hits) {
      const rel = new T.Vector3(h.x, h.y, h.z).sub(origin)
      const r = fractureRadius(h.joules)
      const d = rel.dot(n)
      if (Math.abs(d) >= r) continue
      const radius = Math.sqrt(r * r - d * d)
      const cx = rel.dot(u),
        cy = rel.dot(v)
      const punch = Array.from({ length: 11 }, (_, i) => {
        const a = ((i + 0.2 * Math.sin(i * 4.3 + cx)) * Math.PI * 2) / 11
        return new T.Vector2(cx + radius * Math.cos(a), cy + radius * Math.sin(a))
      })
      const remainder: Polygon[] = []
      for (const f of patches) {
        const { pieces, center } = cutFace(f, punch)
        remainder.push(...pieces)
        if (!center.length) continue
        const depth = Math.min(1.4, radius * 0.6)
        patch(center, depth)
        for (let j = 0; j < center.length; j++) {
          const p = center[j],
            q = center[(j + 1) % center.length]
          // Do not build seams down an internal roof triangulation edge.
          const mid = p.clone().lerp(q, 0.5)
          if (Math.hypot(mid.x - cx, mid.y - cy) < 0.9 * radius) continue
          const i = pos.length / 3
          add(world(p), p, 0.85)
          add(world(q), q, 0.78)
          add(world(q, depth), q, 0.16)
          add(world(p, depth), p, 0.24)
          groups[2].push(i, i + 1, i + 2, i, i + 2, i + 3)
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

// The surviving mass falls under gravity. Crushed lower bands stop successively
// in a compressed stack. Keep the collision roof in sync with the visible stack.
export function crush(b: Shell, g: T.BufferGeometry) {
  const pos = g.getAttribute('position'),
    col = g.getAttribute('color')
  const initial = pos.array.slice(),
    initialColor = col.array.slice()
  const ratio = rubbleHeight(b) / b.h
  const drop = b.h * (1 - ratio)
  return (seconds: number) => {
    const displacement = Math.min(drop, 4.905 * seconds ** 2)
    for (let i = 0; i < pos.count; i++) {
      const x = initial[i * 3],
        y = initial[i * 3 + 1] - b.base,
        z = initial[i * 3 + 2]
      if (y <= 0) continue
      const rest = y * ratio
      const shift = clamp((displacement + 3 - y + rest) / 3, 0, 1)
      const fold = shift * Math.min(1, rest * 0.85)
      pos.setXYZ(
        i,
        x + fold * Math.sin(y * 2.1 + z),
        b.base + Math.max(rest, y - displacement),
        z + fold * Math.cos(y * 3.4 + x),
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
