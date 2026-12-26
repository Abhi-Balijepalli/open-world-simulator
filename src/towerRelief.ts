import { Vector3 } from 'three'
import type { RoofBatch, Tint } from './roofBrick.ts'
import type { Point } from './world.ts'

// Sweep a folded face from p to q. Across, depth and shade are measured in
// the plane of the member, out from its wall and relative to its finish.
// The district trim shader supplies flat normals on the shared folds.
type Profile = [number, number, number][]
function sweep(
  g: RoofBatch,
  p: Vector3,
  q: Vector3,
  normal: Vector3,
  tint: Tint,
  profile: Profile,
) {
  const edge = q.clone().sub(p).cross(normal).normalize()
  const start = g.positions.length / 3
  let j = start
  for (const [across, depth, light] of profile) {
    for (const v of [p, q]) {
      g.positions.push(
        v.x + edge.x * across + normal.x * depth,
        v.y + edge.y * across + normal.y * depth,
        v.z + edge.z * across + normal.z * depth,
      )
      g.colors.push(tint[0] * light, tint[1] * light, tint[2] * light)
      g.uv.push(0, 0)
    }
    if (j > start) {
      // Each segment uses the previous pair and the current pair.
      g.faces[5].push(j - 2, j, j + 1, j - 2, j + 1, j - 1)
    }
    j += 2
  }
}

const steel: Tint = [0.64, 0.66, 0.67]
const frame: Tint = [0.12, 0.16, 0.2]
const plate: Profile = [
  [-0.52, -0.045, 0.11],
  [-0.52, 0.156, 0.18],
  [-0.41, 0.195, 0.36],
  [-0.38, 0.269, 1.2],
  [0.38, 0.269, 0.93],
  [0.41, 0.195, 0.26],
  [0.52, 0.156, 0.18],
  [0.52, -0.045, 0.11],
]
const cap: Profile = [
  [-0.039, -0.01, 0.46],
  [-0.032, 0.079, 1.13],
  [0.032, 0.079, 0.91],
  [0.039, -0.01, 0.37],
]
const fin: Profile = [
  [-0.072, -0.02, 0.49],
  [-0.043, 0.47, 1.2],
  [0.043, 0.47, 1.04],
  [0.072, -0.02, 0.46],
]
const sill: Profile = [
  [-0.095, -0.01, 0.48],
  [-0.052, 0.079, 1.04],
  [0.044, 0.079, 0.78],
  [0.053, -0.01, 0.31],
]

// The Mark's braces zigzag, meeting in pairs at the corners. Each half of
// a face is a separate plane. Split the glazing, pressure caps and sill
// flashings at the same diagonal so they follow the fold all the way up.
export function markFacade(
  g: RoofBatch,
  corners: Vector3[],
  base: number,
  tier: number,
  wall: number,
  glass: Tint,
) {
  const [a, b, c, d] = corners
  const reverse = (tier + wall) % 2 === 1
  const span = 24
  const pitch = 4.115
  const fold = reverse ? [b, d] : [a, c]
  const facets = reverse
    ? [
        [0, 1, 3],
        [1, 2, 3],
      ]
    : [
        [0, 1, 2],
        [0, 2, 3],
      ]
  const normals = facets.map(([a, b, c]) => {
    const i = g.positions.length / 3
    for (const n of [a, b, c]) {
      const v = corners[n]
      g.positions.push(v.x, v.y, v.z)
      g.colors.push(...glass)
      g.uv.push((wall + (n === 1 || n === 2 ? 1 : 0)) * span * 1.6, ((v.y - base) * 4) / pitch)
    }
    g.faces[0].push(i, i + 1, i + 2)
    return corners[b].clone().sub(corners[a]).cross(corners[c].clone().sub(corners[a])).normalize()
  })
  const front = normals[0].clone().add(normals[1]).normalize()
  if (tier) sweep(g, fold[0], fold[1], front, steel, plate)
  for (let i = 1; i < span; i++) {
    const t = i / span
    const foot = a.clone().lerp(b, t)
    const crown = d.clone().lerp(c, t)
    if (!tier) {
      sweep(g, foot, crown, front, steel, fin)
      continue
    }
    const middle = fold[0].clone().lerp(fold[1], reverse ? 1 - t : t)
    sweep(g, foot, middle, normals[0], frame, cap)
    sweep(g, middle, crown, normals[1], frame, cap)
  }
  // A sloping roof cuts the uppermost rows short. Intersect each face
  // independently so the flashings remain level across that transition.
  for (let i = 0; i < facets.length; i++) {
    const face = facets[i].map((v) => corners[v])
    const top = Math.max(...face.map((v) => v.y))
    const start = Math.max(0, Math.ceil((a.y - base) / pitch - 0.2))
    for (let y = base + (start + 0.2) * pitch; y < top; y += pitch) {
      let left: Vector3 | undefined, right: Vector3 | undefined
      for (let e = 0; e < 3; e++) {
        const p = face[e],
          q = face[(e + 1) % 3]
        if (y < Math.min(p.y, q.y) || y >= Math.max(p.y, q.y)) continue
        const point = p.clone().lerp(q, (y - p.y) / (q.y - p.y))
        if (q.y > p.y) right = point
        else left = point
      }
      if (left && right && left.distanceToSquared(right) > 0.001)
        sweep(g, left, right, normals[i], frame, sill)
    }
  }
}

const porcelain: Tint = [0.77, 0.736, 0.665]
const granite: Tint = [0.435, 0.414, 0.37]
const bronze: Tint = [0.105, 0.076, 0.053]
const bronzeSash: Profile = [
  [-0.047, 0.002, 0.7],
  [-0.036, 0.06, 1.4],
  [0.036, 0.06, 0.82],
  [0.047, 0.002, 0.6],
]

// Smith's three adjacent sashes share one recessed opening, framed by
// continuous, roll-moulded piers. The granite base has two taller floors.
// Keep the shaft skin behind the broad office block for partial collapses.
export function smithFacade(
  g: RoofBatch,
  loop: Point[],
  base: number,
  bottom: number,
  shaft: boolean,
) {
  const y0 = base + (shaft ? 75 : 0)
  const end = base + (shaft ? 117 : 75)
  const lower = base + 8
  const rows = shaft ? 11 : 24
  const level = (i: number) =>
    shaft ? y0 + (i * 42) / rows : i < 2 ? base + i * 4 : lower + ((i - 2) * 67) / (rows - 2)
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i],
      b = loop[(i + 1) % loop.length]
    const width = Math.hypot(b.x - a.x, b.z - a.z)
    if (width < 0.01) continue
    const dx = (b.x - a.x) / width,
      dz = (b.z - a.z) / width
    const face = new Vector3(-dz, 0, dx)
    const at = (u: number, y: number) => new Vector3(a.x + dx * u, y, a.z + dz * u)
    const bays = Math.round(width / 4.62)
    function panel(lo: number, hi: number, start: number, count: number, mat: number, tint: Tint) {
      const j = g.positions.length / 3
      g.positions.push(a.x, lo, a.z, b.x, lo, b.z, b.x, hi, b.z, a.x, hi, a.z)
      const u = i * 6,
        v = u + bays * 6,
        s = start * 4,
        t = s + count * 4
      g.uv.push(u, s, v, s, v, t, u, t)
      for (let k = 0; k < 4; k++) g.colors.push(...tint)
      g.faces[mat].push(j, j + 1, j + 2, j, j + 2, j + 3)
    }
    if (width < 3.1 || !bays) {
      panel(bottom, end, 0, 1, 5, porcelain)
      continue
    }
    const sill = (y: number, tint: Tint, profile: Profile) =>
      sweep(g, at(0, y), at(width, y), face, tint, profile)
    const terra: Tint = [1.5, 1.49, 1.43]
    if (shaft) {
      panel(bottom, y0, 0, 24, 2, terra)
      panel(y0, end, 0, rows, 2, terra)
    } else {
      panel(bottom, base, 0, 1, 5, granite)
      panel(base, lower, 0, 2, 2, [0.74, 0.69, 0.6])
      panel(lower, end, 2, rows - 2, 2, terra)
    }
    const pitch = width / bays
    for (let j = 0; j <= bays; j++) {
      const u = pitch * j
      const half = Math.min(0.54, pitch * 0.122)
      const pier: Profile = [
        [-half, -0.012, 0.36],
        [-half, 0.208, 0.74],
        [-half + 0.093, 0.285, 1.04],
        [-half + 0.155, 0.31, 1.12],
        [-half + 0.222, 0.254, 0.71],
        [half - 0.222, 0.254, 0.71],
        [half - 0.155, 0.31, 1.12],
        [half - 0.093, 0.285, 1.04],
        [half, 0.208, 0.74],
        [half, -0.012, 0.36],
      ]
      // Terminal half piers stay inside the edge of the source polygon.
      if (!j) pier.splice(0, 5, [0, 0, 0.54], [0, 0.254, 0.8])
      if (j === bays) pier.splice(5, 5, [0, 0.254, 0.8], [0, 0, 0.54])
      if (!shaft) sweep(g, at(u, bottom), at(u, lower), face, granite, pier)
      sweep(g, at(u, shaft ? y0 : lower), at(u, end - 0.28), face, porcelain, pier)
      // Paired relief medallions on the most visible pier courses near
      // the granite transition and immediately below each cornice.
      if (j > 0 && j < bays) {
        const rowsAt = shaft ? [8, 9] : [2, 3, 4, 22, 23]
        for (const row of rowsAt) {
          for (const dy of [-0.24, 0.32]) {
            const mid = at(u, level(row) + dy)
            const first = g.positions.length / 3
            for (let n = 0; n <= 8; n++) {
              const angle = (n * Math.PI) / 4
              const off = n ? Math.cos(angle) * 0.169 : 0
              const depth = n ? 0.26 : 0.36
              g.positions.push(
                mid.x + dx * off - dz * depth,
                mid.y + Math.sin(angle) * 0.169,
                mid.z + dz * off + dx * depth,
              )
              g.colors.push(...(n ? granite : porcelain))
              g.uv.push(0, 0)
              if (n) g.faces[5].push(first, first + n, first + 1 + (n % 8))
            }
          }
        }
      }
      if (j === bays) continue
      for (const column of [1, 2]) {
        const m = u + (column * pitch) / 3
        sweep(g, at(m, y0), at(m, end - 0.3), face, bronze, bronzeSash)
      }
    }
    // Solid ledges, with the shaded soffit rolled under the sill. The
    // fluted piers stand proud of these courses. Only the sash crosses
    // the opening at half-height, behind both the cladding and the piers.
    for (let row = 0; row < rows; row++) {
      const y = level(row),
        step = level(row + 1) - y
      const stone = !shaft && row < 2 ? granite : porcelain
      sill(y, stone, [
        [-0.233 * step, 0.005, 0.62],
        [-0.214 * step, 0.221, 1.15],
        [-0.165 * step, 0.221, 0.92],
        [-0.151 * step, 0.145, 0.58],
        [0.05 * step, 0.145, 0.94],
        [0.082 * step, 0.194, 1.09],
        [0.139 * step, 0.194, 0.89],
        [0.14 * step, -0.007, 0.42],
      ])
      sill(y + step * 0.53, bronze, bronzeSash)
    }
    if (!shaft)
      sill(lower, granite, [
        [-0.37, 0.05, 0.57],
        [-0.23, 0.51, 1.25],
        [0.21, 0.51, 0.91],
        [0.39, 0.17, 0.44],
      ])
  }
}

// Three diminishing tiers of gabled dormers on the four long faces of the
// pyramid. The side cheeks extend through the slope, including its taper.
export function smithDormers(g: RoofBatch, loop: Point[], x: number, z: number, bottom: number) {
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i],
      b = loop[(i + 1) % loop.length]
    const width = Math.hypot(b.x - a.x, b.z - a.z)
    if (width < 10) continue
    const dx = (b.x - a.x) / width,
      dz = (b.z - a.z) / width
    for (let tier = 0; tier < 3; tier++) {
      const rise = 3.1 + tier * 4.34
      const taper = 1.03 - (0.925 * rise) / 21
      for (let j = 0; j < 3 - tier; j++) {
        const u = (j - 1 + tier / 2) * 2.7
        const cx = x + ((a.x + b.x) / 2 - x) * taper + dx * u
        const cz = z + ((a.z + b.z) / 2 - z) * taper + dz * u
        const first = g.positions.length / 3
        for (const [w, h] of [
          [-0.52, 0],
          [0.52, 0],
          [0.52, 1.04],
          [0, 1.76],
          [-0.52, 1.04],
        ]) {
          for (const [r, d, tint] of [
            [0.8, 0.11, bronze],
            [1, 0.2, porcelain],
            [1, -1.15, granite],
          ] as const) {
            g.positions.push(
              cx + dx * w * r - dz * d,
              bottom + rise + h * r,
              cz + dz * w * r + dx * d,
            )
            g.colors.push(...tint)
            g.uv.push(0, 0)
          }
        }
        for (const m of [1, 2, 3]) g.faces[5].push(first, first + 3 * m, first + 3 * (m + 1))
        for (let p = 0; p < 5; p++) {
          const a = first + p * 3,
            b = first + ((p + 1) % 5) * 3
          for (const k of [0, 1])
            g.faces[5].push(a + k, b + k + 1, b + k, a + k, a + k + 1, b + k + 1)
        }
      }
    }
  }
}
