import * as T from 'three'
import { type Strike } from './structure.ts'
import { clamp, type Point } from './world.ts'

type Shell = { x: number; z: number; base: number; h: number; ring: Point[] }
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
  function panel(origin: T.Vector3, u: T.Vector3, v: T.Vector3, patches: Polygon[], roof = false) {
    const n = new T.Vector3().crossVectors(u, v)
    const world = (p: T.Vector2, depth = 0) =>
      origin.clone().addScaledVector(u, p.x).addScaledVector(v, p.y).addScaledVector(n, -depth)
    const add = (q: T.Vector3, st: T.Vector2, brightness: number) => {
      pos.push(q.x, q.y, q.z)
      colors.push(brightness, brightness, brightness)
      uv.push(st.x, roof ? -st.y : st.y)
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
      for (let i = 2; i < face.length; i++)
        groups[depth ? 2 : roof ? 1 : 0].push(j, j + i - 1, j + i)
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
    true,
  )
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i],
      q = ring[(i + 1) % ring.length],
      w = p.distanceTo(q)
    if (w < 0.001) continue
    // Separate floor bands buckle as the load path fails from the bottom up.
    const bands: Polygon[] = []
    for (let y = -6; y < b.h; y += 4) {
      const end = Math.min(y + 4, b.h)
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
  const ratio = Math.min(0.19, 6 / b.h)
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
