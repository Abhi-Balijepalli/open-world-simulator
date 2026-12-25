import { cappedBrick, type RoofBatch as Geometry, type Tint as RGB } from './roofBrick.ts'
import { nearby } from './streets.ts'
import { inside, random, type Point } from './world.ts'

export { pitchedRoof } from './houseRoof.ts'

export type RoofFixture = { base: number; h: number; ring: Point[] }
type Solid = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  gray: number,
  blue: number,
  hardware: boolean,
) => void
type Pad = Point & { w: number; d: number }

// A center test alone misses courtyards and re-entrant corners. Reject a pad
// if a roof edge intersects its clearance rectangle. The separating axes are
// the two pad axes and the normal to the tested segment.
export function fitsRoof(ring: Point[], pad: Pad, margin = 0.76) {
  if (!inside(ring, pad)) return false
  const w = pad.w / 2 + margin,
    d = pad.d / 2 + margin
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length]
    if (
      Math.min(a.x, b.x) > pad.x + w ||
      Math.max(a.x, b.x) < pad.x - w ||
      Math.min(a.z, b.z) > pad.z + d ||
      Math.max(a.z, b.z) < pad.z - d
    )
      continue
    const dx = b.x - a.x,
      dz = b.z - a.z
    const offset = Math.abs((a.x - pad.x) * dz - (a.z - pad.z) * dx)
    if (offset <= w * Math.abs(dz) + d * Math.abs(dx)) return false
  }
  return true
}

const membranes: RGB[] = [
  [0.38, 0.39, 0.42],
  [0.65, 0.62, 0.58],
  [0.98, 0.95, 0.91],
  [1.28, 1.33, 1.34],
  [1.84, 1.81, 1.67],
]

// Local axes follow the longest facade. Keep everything in the parent
// district's indexed buffers so damage, repair and culling stay in sync.
export function roofscape(
  g: Geometry,
  outline: Point[],
  x: number,
  z: number,
  top: number,
  h: number,
  style: number,
  seed: number,
  ux: number,
  uz: number,
  start: number | undefined,
  solid: Solid,
  fixtures?: RoofFixture[],
  roofTint?: RGB,
) {
  const rnd = random(seed ^ 0x3913f12b)
  const ring = outline.map((p) => ({
    x: (p.x - x) * ux + (p.z - z) * uz,
    z: (p.z - z) * ux - (p.x - x) * uz,
  }))
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity,
    area = 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length]
    x0 = Math.min(x0, a.x)
    x1 = Math.max(x1, a.x)
    z0 = Math.min(z0, a.z)
    z1 = Math.max(z1, a.z)
    area += a.x * b.z - b.x * a.z
  }
  const turn = Math.sign(area)
  area = Math.abs(area) * 0.5
  const near = x * x + z * z < 740 ** 2
  // Consume the same random values even on sampled roofs. Keep the layout
  // of vents, copings and their collision shapes independent of paint.
  const fallback = membranes[Math.floor(rnd() * membranes.length)]
  const variation = 0.86 + rnd() * 0.28
  const tone = roofTint ?? fallback
  const scale = roofTint ? 1 : variation
  const cross = rnd() < 0.37
  const pitch = 0.76 + rnd() * 0.9
  function membrane(index: number, u: number, v: number, light: number) {
    g.uv[index * 2] = (cross ? v : u) * pitch
    g.uv[index * 2 + 1] = cross ? -u : v
    for (let j = 0; j < 3; j++) g.colors[index * 3 + j] = tone[j] * scale * light
  }
  if (start !== undefined) {
    // Triangulation may reverse the input ring. Read the actual buffer order.
    for (let i = start; i < start + outline.length; i++) {
      const dx = g.positions[3 * i] - x,
        dz = g.positions[3 * i + 2] - z
      membrane(i, dx * ux + dz * uz, dz * ux - dx * uz, 0.9 + rnd() * 0.18)
    }
  }
  if (area < 52 || Math.min(x1 - x0, z1 - z0) < 4.5) return
  const occupied: Pad[] = []
  function reserve(w: number, d: number) {
    // Search the whole roof so L-shaped and U-shaped blocks can place units
    // on their wings. The last two trials prefer centered plant rooms.
    for (let i = 0; i < 12; i++) {
      const pad = {
        x: i === 11 ? 0 : x0 + w * 0.5 + (x1 - x0 - w) * (i === 10 ? 0.5 : 0.06 + 0.88 * rnd()),
        z: i === 11 ? 0 : z0 + d * 0.5 + (z1 - z0 - d) * (i === 10 ? 0.5 : 0.06 + 0.88 * rnd()),
        w,
        d,
      }
      if (
        occupied.some(
          (o) =>
            Math.abs(o.x - pad.x) < (w + o.w) * 0.5 + 1.25 &&
            Math.abs(o.z - pad.z) < (d + o.d) * 0.5 + 1.25,
        )
      )
        continue
      if (!fitsRoof(ring, pad)) continue
      occupied.push(pad)
      return pad
    }
  }
  function vertex(u: number, v: number, y: number, rgb: RGB, light = 1, material = 5) {
    const i = g.positions.length / 3
    g.positions.push(x + u * ux - v * uz, top + y, z + u * uz + v * ux)
    g.colors.push(rgb[0] * light, rgb[1] * light, rgb[2] * light)
    g.uv.push(0, 0)
    if (material === 4) membrane(i, u, v, light)
    return i
  }
  function box(
    u: number,
    v: number,
    y: number,
    w: number,
    d: number,
    height: number,
    gray: number,
    blue = 1,
  ) {
    solid(
      x + u * ux - v * uz,
      top + y + height * 0.5,
      z + u * uz + v * ux,
      w,
      height,
      d,
      gray,
      blue,
      true,
    )
  }
  const rect = [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ]
  // Several of Ballard's masonry storefronts carry a stepped centre cap.
  // Use the street-facing side, with the coping inside the 76 cm strip
  // already reserved around the equipment. The seeded decision is separate
  // from the one placing fans and access rooms.
  const mason = random(seed ^ 0x5705e6f3)
  if (style === 3 && h < 24 && area > 78 && mason() < 0.73) {
    let best = 5,
      front
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i],
        b = outline[(i + 1) % outline.length]
      const dx = b.x - a.x,
        dz = b.z - a.z,
        len = Math.hypot(dx, dz)
      if (len < 6.4) continue
      const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }
      const ix = (turn * -dz) / len,
        iz = (turn * dx) / len
      const { clearance } = nearby(mid.x - ix * 5, mid.z - iz * 5, 16)
      if (clearance >= best) continue
      const w = Math.min(len - 0.6, 26)
      const local = outline.map((p) => ({
        x: (p.x - mid.x) * iz - (p.z - mid.z) * ix,
        z: (p.x - mid.x) * ix + (p.z - mid.z) * iz,
      }))
      if (!fitsRoof(local, { x: 0, z: 0.305, w, d: 0.56 }, 0)) continue
      best = clearance
      front = { ix, iz, mid, w }
    }
    if (front) {
      const { ix, iz, mid, w } = front
      const stone: RGB = mason() < 0.35 ? [0.18, 0.22, 0.2] : [0.54, 0.48, 0.4]
      const brick: RGB = mason() < 0.7 ? [0.23, 0.095, 0.058] : [0.31, 0.211, 0.14]
      let rise = 0.31
      const levels = 2 + Math.floor(mason() * 2)
      for (let i = 0; i < levels; i++) {
        const width = w * (1 - (0.62 * i) / (levels - 1))
        const y = rise + 0.19 + mason() * 0.15
        const contact = cappedBrick(
          g,
          (u, v) => ({
            x: mid.x + u * iz + (0.305 + v) * ix,
            z: mid.z - u * ix + (0.305 + v) * iz,
          }),
          width - 0.14,
          0.35,
          top + rise,
          top + y + 0.1,
          brick,
          stone,
        )
        rise = y + 0.1
        fixtures?.push({ base: top, h: rise, ring: contact })
      }
    }
  }

  // Keep one simple contact volume per housing, aligned to the same
  // facade as its render vertices. Include the flashing at the top.
  function support(u: number, v: number, w: number, d: number, rise: number, base = 0) {
    fixtures?.push({
      base: top + base,
      h: rise - base,
      ring: rect.map(([a, b]) => {
        const rx = u + a * w * 0.5,
          rz = v + b * d * 0.5
        return { x: x + ux * rx - uz * rz, z: z + uz * rx + ux * rz }
      }),
    })
  }
  function panel(u: number, v: number, y: number, w: number, d: number, color: RGB) {
    const i = g.positions.length / 3
    for (const [a, b] of rect) vertex(u + a * w * 0.5, v + b * d * 0.5, y, color)
    g.faces[5].push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  function weather(p: Pad) {
    // Faded flashing and accumulated grime beneath equipment. The outer
    // loop shares the membrane's texture coordinates and base tint.
    const i = g.positions.length / 3
    for (const edge of [0, 0.61])
      for (const [a, b] of rect)
        vertex(
          p.x + a * (p.w * 0.5 + edge),
          p.z + b * (p.d * 0.5 + edge),
          0.019,
          tone,
          edge ? 1 : 0.29,
          4,
        )
    for (let k = 0; k < 4; k++) {
      const a = i + k,
        b = i + ((k + 1) % 4)
      g.faces[4].push(a, a + 4, b + 4, a, b + 4, b)
    }
    g.faces[4].push(i, i + 1, i + 2, i, i + 2, i + 3)
  }

  function plant(p: Pad) {
    const { x: u, z: v, w, d } = p
    const rise = h > 54 ? 4.1 : 2.25 + rnd() * 0.85
    support(u, v, w - 0.25, d - 0.25, rise + 0.14)
    const cladding = 0.14 + rnd() * 0.23
    box(u, v, 0.01, w - 0.25, d - 0.25, rise, cladding, 1.07)
    box(u, v, rise, w, d, 0.14, 0.39 + rnd() * 0.26)
    // Recessed louver and raised service door.
    box(u - w * 0.18, v - d * 0.5 + 0.1, 0.31, w * 0.44, 0.09, rise * 0.54, 0.053, 1.16)
    if (near) {
      box(u + w * 0.28, v - d * 0.5 + 0.1, 0.04, 1.04, 0.1, 2.06, 0.083)
      for (const t of [0.22, 0.5, 0.78])
        box(u - w * 0.18, v - d * 0.5 + 0.04, 0.31 + rise * 0.54 * t, w * 0.44, 0.11, 0.057, 0.27)
    }
    if (h > 45 || rnd() < 0.36) {
      support(u - w * 0.19, v, w * 0.42, d * 0.47, rise + 0.92, rise + 0.14)
      box(u - w * 0.19, v, rise + 0.14, w * 0.42, d * 0.47, 0.78, 0.18)
      if (h > 55 && rnd() < 0.45) box(u - w * 0.24, v, rise + 0.92, 0.14, 0.14, 4 + rnd() * 5, 0.25)
    }
  }

  function cooling(p: Pad, n: number) {
    const { x: u, z: v, w, d } = p
    const rise = 0.85 + rnd() * 0.65
    support(u, v - 0.39, w - 0.19, d - 1.02, rise + 0.22)
    support(u, v + d * 0.5 - 0.4, w - 0.33, 0.66, 0.71)
    // A common equipment curb, ribbed housing, circular exhaust wells and
    // a return-air trunk alongside the bank.
    box(u, v, 0.015, w, d, 0.19, 0.074)
    box(u, v - 0.39, 0.2, w - 0.19, d - 1.02, rise, 0.31 + rnd() * 0.22, 1.07)
    box(u, v + d * 0.5 - 0.4, 0.2, w - 0.33, 0.66, 0.51, 0.32)
    for (let k = 0; k < n; k++) {
      const a = u + w * ((k + 0.5) / n - 0.5),
        b = v - 0.39,
        y = rise + 0.22
      const j = g.positions.length / 3
      const sides = near ? 12 : 8
      for (let m = 0; m < sides; m++) {
        const theta = (m * Math.PI * 2) / sides
        vertex(a + Math.cos(theta) * 0.76, b - Math.sin(theta) * 0.76, y, [0.029, 0.038, 0.054])
        if (m > 1) g.faces[5].push(j, j + m - 1, j + m)
      }
      if (near) {
        panel(a, b, y + 0.013, 0.35, 0.35, [0.29, 0.32, 0.32])
        for (const s of [-1, 1]) panel(a + s * 0.37, b, y + 0.012, 0.046, 1.32, [0.18, 0.19, 0.2])
      }
      if (k > 0) panel(a - w / (2 * n), v + d * 0.5 - 0.4, 0.723, 0.095, 0.66, [0.56, 0.56, 0.53])
    }
  }

  function garden(p: Pad) {
    const foliage = random(seed ^ 0x48765)
    const { x: u, z: v, w, d } = p
    support(u, v, w, d, 0.245)
    box(u, v, 0.024, w, d, 0.21, 0.23, 0.7)
    panel(u, v, 0.245, w - 0.35, d - 0.36, [0.36, 0.26, 0.18])
    if (near)
      for (let k = -3; k <= 3; k++)
        panel(u + (w * k) / 8, v, 0.252, 0.043, d - 2.56, [0.09, 0.063, 0.038])
    for (const s of [-1, 1]) {
      const row = v + s * (d * 0.5 - 0.71)
      support(u, row, w - 0.54, 1.16, 0.7, 0.245)
      box(u, row, 0.25, w - 0.54, 1.16, 0.43, 0.18, 0.89)
      panel(u, row, 0.7, w - 0.72, 1.04, [0.082, 0.148, 0.043])
      // Clipped hedges. Each mound tapers to a brighter irregular crest.
      const count = Math.floor(w / 1.75)
      const step = (w - 0.9) / count
      for (let i = 0; i < count; i++) {
        const mid = u + (i - (count - 1) * 0.5) * step
        const leaf: RGB = foliage() < 0.28 ? [0.2, 0.21, 0.055] : [0.067, 0.159, 0.042]
        const tip = vertex(mid, row + foliage() * 0.25 - 0.125, 1.08 + foliage() * 0.62, leaf, 1.45)
        for (const [a, b] of rect)
          vertex(mid + a * step * 0.52, row + b * 0.48, 0.695, leaf, 0.45 + foliage() * 0.43)
        for (let j = 0; j < 4; j++) g.faces[5].push(tip, tip + 1 + j, tip + 1 + ((j + 1) % 4))
      }
    }
    for (const s of [-1, 1]) box(u + s * (w * 0.5 - 1), v, 0.25, 0.65, 2.3, 0.44, 0.41, 0.46)
  }

  function skylights(p: Pad) {
    const { x: u, z: v, w, d } = p
    box(u, v, 0.024, w, d, 0.32, 0.09, 1.2)
    const n = Math.max(2, Math.floor(w / 2.1))
    const ridge = 0.35 + d * 0.23
    // Approximate the pitched skylight with five strips, including the ridge.
    for (let j = -2; j <= 2; j++) {
      const eave = Math.max(0, Math.abs(j) - 0.5) * 0.4
      support(u, v + j * d * 0.2, w, d * 0.2, ridge + 0.045 - eave * (ridge - 0.34))
    }
    const glass: RGB = [0.12, 0.21, 0.29]
    // Two sloping glazed faces with raised aluminium mullions.
    function span(mid: number, width: number, tint: RGB, offset: number) {
      const j = g.positions.length / 3
      for (const dx of [-width * 0.5, width * 0.5]) {
        vertex(mid + dx, v - d * 0.48, 0.34 + offset, tint, 0.88)
        vertex(mid + dx, v, ridge + offset, tint, 1.31)
        vertex(mid + dx, v + d * 0.48, 0.34 + offset, tint, 0.69)
      }
      for (let k = j; k < j + 2; k++) g.faces[5].push(k, k + 1, k + 3, k + 3, k + 1, k + 4)
      if (offset === 0) g.faces[5].push(j, j + 2, j + 1, j + 3, j + 4, j + 5)
    }
    span(u, w - 0.18, glass, 0)
    for (let i = 0; i <= n; i++)
      span(u + (w - 0.27) * (i / n - 0.5), 0.092, [0.42, 0.45, 0.46], 0.018)
    box(u, v, ridge - 0.035, w, 0.12, 0.08, 0.46)
  }

  const length = Math.min(12, Math.max(4.3, Math.sqrt(area) * (0.19 + rnd() * 0.16)))
  if (area > 130 && (h > 24 || rnd() < 0.69)) {
    const p = reserve(length, Math.max(3.6, length * 0.62))
    if (p) {
      weather(p)
      plant(p)
    }
  }
  if (area > 340 && h > 10 && h < 65 && (style === 1 ? rnd() < 0.6 : rnd() < 0.16)) {
    const p = reserve(8 + rnd() * 6, 6.3 + rnd() * 2.5)
    if (p) {
      weather(p)
      garden(p)
    }
  }
  const bays = Math.min(4 - occupied.length, area > 1800 ? 3 : area > 860 ? 2 : 1)
  for (let i = 0; i < bays; i++) {
    const count = 1 + Math.floor(rnd() * Math.min(5, Math.sqrt(area) * 0.13))
    const monitor = area > 340 && h < 40 && (style === 3 || rnd() < 0.32)
    const p = monitor ? reserve(Math.max(4.5, count * 2.9), 3.85) : reserve(count * 2.2, 3.22)
    if (!p) continue
    weather(p)
    if (monitor) skylights(p)
    else cooling(p, count)
  }
}
