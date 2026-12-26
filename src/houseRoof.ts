import type { RoofFixture } from './roofscape.ts'
import { inside, random, type Point } from './world.ts'
import { cappedBrick, type RoofBatch, type Tint } from './roofBrick.ts'

const shingles: Tint[] = [
  [0.39, 0.39, 0.42],
  [0.44, 0.49, 0.54],
  [0.43, 0.39, 0.37],
  [0.31, 0.34, 0.36],
  [0.62, 0.6, 0.58],
  [0.5, 0.41, 0.34],
]

// Fit the dominant rectangular room within stepped footprints. The wall
// coordinates include a little survey noise, so keep ten cm off the sides.
// Reject courtyards, narrow garages, big blocks and strongly skew lots.
function room(outline: Point[], x: number, z: number) {
  if (outline.length < 4 || outline.length > 20) return
  let area = 0,
    longest = 4.5,
    ux = 1,
    uz = 0
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length]
    area += a.x * b.z - a.z * b.x
    const d = Math.hypot(b.x - a.x, b.z - a.z)
    if (d > longest) {
      longest = d
      ux = (b.x - a.x) / d
      uz = (b.z - a.z) / d
    }
  }
  area = Math.abs(area) * 0.5
  if (area < 39 || area > 220) return
  const ring = outline.map((p) => ({
    x: (p.x - x) * ux + (p.z - z) * uz,
    z: (p.z - z) * ux - (p.x - x) * uz,
  }))
  const xs = ring.map((p) => p.x),
    zs = ring.map((p) => p.z)
  const left = Math.min(...xs),
    right = Math.max(...xs),
    north = Math.min(...zs),
    south = Math.max(...zs)
  if (area < (right - left) * (south - north) * 0.69 || !inside(ring, { x: 0, z: 0 })) return
  let best = area * 0.63,
    span
  // Scan x intervals with endpoints on opposing walls. Each edge crossing
  // the interval clips the northern or southern limit of the clear span.
  const sides = xs.sort((a, b) => a - b).filter((a, i) => !i || a - xs[i - 1] > 0.08)
  for (const l of sides) {
    if (l > -0.18 * (right - left)) break
    for (const r of sides) {
      const a = l + 0.1,
        b = r - 0.1
      if (r < 0.18 * (right - left) || (b - a) * (south - north) < best) continue
      let low = north,
        high = south
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i],
          q = ring[(i + 1) % ring.length]
        if (Math.max(p.x, q.x) <= a || Math.min(p.x, q.x) >= b) continue
        const dx = q.x - p.x,
          dz = q.z - p.z
        const y1 = dx === 0 ? p.z : p.z + Math.max(0, Math.min(1, (a - p.x) / dx)) * dz
        const y2 = dx === 0 ? q.z : p.z + Math.max(0, Math.min(1, (b - p.x) / dx)) * dz
        if (y1 * y2 <= 0) {
          high = low
          break
        }
        if (y1 < 0) low = Math.max(low, y1, y2)
        else high = Math.min(high, y1, y2)
      }
      const w = b - a,
        d = high - low - 0.2
      if (w * d <= best || Math.min(w, d) < 4.25 || Math.max(w, d) > 22) continue
      best = w * d
      span = { w, d, u: (a + b) * 0.5, v: (low + high) * 0.5 }
    }
  }
  if (!span) return
  const cx = x + span.u * ux - span.v * uz,
    cz = z + span.u * uz + span.v * ux
  return { cx, cz, ux, uz, w: span.w, d: span.d }
}

// The mapped building and damage key keep their height. The raised roof
// works like the skylights on a larger building and shares its district mesh.
export function pitchedRoof(
  g: RoofBatch,
  outline: Point[],
  x: number,
  z: number,
  top: number,
  h: number,
  seed: number,
  start?: number,
  fixtures?: RoofFixture[],
  roofTint?: Tint,
  shape?: string,
) {
  if (h < 3.3 || h >= 11 || shape === 'flat') return false
  const rng = random(seed ^ 0x51fc3871)
  if (rng() < (h > 8.9 ? 0.46 : 0.105) && !shape) return false
  const fit = room(outline, x, z)
  if (!fit) return false
  const { cx, cz } = fit
  const rotate = rng() < 0.17 ? fit.w >= fit.d : fit.w < fit.d
  const ux = rotate ? -fit.uz : fit.ux,
    uz = rotate ? fit.ux : fit.uz,
    w = rotate ? fit.d : fit.w,
    d = rotate ? fit.w : fit.d
  function world(u: number, v: number) {
    return { x: cx + u * ux - v * uz, z: cz + v * ux + u * uz }
  }
  const fallback = shingles[Math.floor(shingles.length * rng())]
  const roof = roofTint ?? fallback
  const hip = shape ? shape === 'hipped' : rng() < (w < d ? 0.17 : 0.37)
  const rise = Math.min(2.16, h * 0.39, d * (0.169 + rng() * 0.11))
  const a = w / 2 + 0.43,
    b = d / 2 + 0.46,
    inset = hip ? Math.min(a * 0.78, b * 0.93) : 0
  const r = a - inset,
    eave = 0.015
  const slope = (rise - eave) / b
  const brick: Tint = [0.203, 0.088, 0.055],
    trim: Tint = rng() < 0.53 ? [0.57, 0.54, 0.47] : [0.121, 0.12, 0.126]
  const gable: Tint = rng() < 0.3 ? [0.68, 0.79, 0.8] : [1.33, 1.18, 0.94]
  const step = 5.6 + rng() * 3
  // A roof UV spans 24 m. Grey Roof 01 spans 8 m with rows parallel to the eave.
  function vertex(
    u: number,
    v: number,
    y: number,
    tone: Tint,
    shade: number,
    across = 0,
    along = 0,
  ) {
    const p = world(u, v)
    g.positions.push(p.x, top + y, p.z)
    g.colors.push(tone[0] * shade, tone[1] * shade, tone[2] * shade)
    if (tone === roof) g.uv.push(along * 3, -across * 3)
    else g.uv.push(across * step, along * 2)
  }
  if (start !== undefined)
    for (let i = start; i < start + outline.length; i++) {
      const dx = g.positions[i * 3] - cx,
        dz = g.positions[i * 3 + 2] - cz
      g.uv[i * 2] = (dz * ux - dx * uz) * step
      g.uv[i * 2 + 1] = (dx * ux + dz * uz) * 2
      for (let j = 0; j < 3; j++) g.colors[i * 3 + j] = roof[j] * 0.7
    }
  const shell = g.faces[4],
    detail = g.faces[5],
    ends: number[] = []
  for (const s of [-1, 1]) {
    // Duplicate vertices at the ridge and hip breaks for crisp normals.
    const k = g.positions.length / 3
    vertex(-s * a, s * b, eave, roof, 0.84, b, -a)
    vertex(s * a, s * b, eave, roof, 1, b, a)
    vertex(s * r, 0, rise, roof, 1.12, 0, r)
    vertex(-s * r, 0, rise, roof, 1.03, 0, -r)
    shell.push(k, k + 1, k + 2, k, k + 2, k + 3)
    const end = hip ? a : a - 0.24,
      face = hip ? roof : gable
    vertex(s * end, s * b, eave, face, 0.92, hip ? a : 0, b)
    vertex(s * end, -s * b, eave, face, 0.84, hip ? a : 0, -b)
    vertex(s * (hip ? r : end), 0, rise, face, hip ? 1.1 : 0.6, hip ? r : rise, 0)
    shell.push(k + 4, k + 5, k + 6)
    ends.push(k + 4)
    if (!hip && rise > 1.4 && rng() < 0.41) {
      // Small recessed attic vents sit just below the rake boards.
      const m = k + 7
      for (const t of [1, -1]) {
        vertex(s * (end + 0.016), s * 0.46 * t, rise * 0.34, trim, 0.31)
        vertex(s * (end + 0.016), s * 0.46 * t, rise * 0.58, trim, 0.067)
      }
      detail.push(m, m + 2, m + 1, m + 1, m + 2, m + 3)
    }
  }
  // A single perimeter strip joins the rake and fascia boards. Its lower
  // corners also close the dark soffit below the overhanging eaves.
  const k = g.positions.length / 3
  const count = hip ? 4 : 6
  for (const s of [-1, 1])
    for (const t of [1, 0, -1]) {
      if (hip && !t) continue
      const y = t ? eave : rise
      vertex(s * a, s * b * t, y, trim, 1)
      vertex(s * a, s * b * t, y - 0.185, trim, 0.55)
    }
  for (let i = 0; i < count; i++) {
    const j = k + 2 * i,
      l = k + 2 * ((i + 1) % count)
    detail.push(j, j + 1, l, l, j + 1, l + 1)
  }
  const j = k + 1
  detail.push(j, j + count, j + count - 2, j, j + 2 * count - 2, j + count)
  if (!hip) {
    // Return each gable wall to the underside of its projecting fascia.
    // The sloping rake strip alone leaves a slot visible from street level.
    for (let end = 0; end < 2; end++) {
      const sill = j + end * count,
        wall = ends[1 - end]
      detail.push(sill, sill + 4, wall, wall, sill + 4, wall + 1)
    }
  }
  const corners = [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ]
  // Nested footprints approximate the sloped contact surface. Bounds at
  // each tier lie inside the source outline even under a broad eave.
  function support(u: number, v: number, du: number, dv: number, y: number) {
    fixtures?.push({
      base: top,
      h: y,
      ring: corners.map(([i, j]) => world(u + i * du, v + j * dv)),
    })
  }
  const tiers = Math.ceil(rise / 0.47)
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers
    support(
      0,
      0,
      Math.min(w / 2, a - inset * t),
      Math.min(d / 2, b * (1 - t)),
      eave + ((rise - eave) * (i + 0.5)) / tiers,
    )
  }
  if (w > 6 && d > 5 && rng() < 0.29) {
    const u = (rng() - 0.5) * w * 0.48,
      v = (rng() > 0.5 ? 1 : -1) * d * 0.24
    const y = rise - slope * Math.abs(v)
    const apex = Math.max(rise + 0.31, y + 1.23)
    const ring = cappedBrick(
      g,
      (du, dv) => world(u + du, v + dv),
      0.84,
      0.64,
      top + y - 0.27,
      top + apex,
      brick,
      trim,
    )
    fixtures?.push({ base: top, h: apex, ring })
  }
  return true
}
