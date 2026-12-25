import { random, terrainHeight, type Point } from './world.ts'
import { nearby } from './streets.ts'
import { roofscape, type RoofFixture } from './roofscape.ts'

// A rectilinear detail is expanded directly into its district buffer. This
// keeps parapets and plant rooms on the same damage and culling boundaries as
// their roof, without thousands of scene nodes or one draw per building.
type Geometry = { positions: number[]; uv: number[]; colors: number[]; faces: number[][] }
const surfaces = [
  [0, 3, 2, 1],
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [3, 7, 6, 2],
  [0, 4, 7, 3],
  [1, 2, 6, 5],
]
const corners = [
  [-1, -1, -1],
  [1, -1, -1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, -1, 1],
  [1, -1, 1],
  [1, 1, 1],
  [-1, 1, 1],
]

export function details(
  g: Geometry,
  ring: Point[],
  x: number,
  z: number,
  base: number,
  h: number,
  style: number,
  seed: number,
  roofStart?: number,
  fixtures?: RoofFixture[],
  retail = false,
) {
  const range = x * x + z * z
  if (!retail && range > 1700 ** 2 && h < 48) return
  const close = retail || range < 740 ** 2
  const rand = random(seed)
  const top = base + h
  let ux = 1,
    uz = 0
  function solid(
    cx: number,
    y: number,
    cz: number,
    w: number,
    height: number,
    depth: number,
    gray: number,
    blue = 1,
    hardware = false,
  ) {
    const t = g.positions.length / 3
    // Eight vertices for small hardware. Flat normals come from screen
    // derivatives, preserving hard edges even when corners are shared.
    for (const [a, b, c] of corners) {
      g.positions.push(
        cx + (ux * w * a - uz * depth * c) * 0.5,
        y + height * b * 0.5,
        cz + (uz * w * a + ux * depth * c) * 0.5,
      )
      // Falloff under the raised plant and the ventilation curbs.
      const light = hardware && b < 0 ? gray * 0.58 : gray
      g.colors.push(light, light * (0.65 + 0.35 * blue), light * blue)
      g.uv.push(0, 0)
    }
    for (let i = 0; i < surfaces.length; i++) {
      if (hardware && i === 2) continue
      const [a, b, c, d] = surfaces[i]
      g.faces[5].push(t + a, t + b, t + c, t + a, t + c, t + d)
    }
  }

  let longest = 3
  let directionX = 1,
    directionZ = 0
  const edgeLight = 0.25 + rand() * 0.37
  const styleBand = style === 0 ? 0.12 : edgeLight
  const clock =
    ring.reduce((area, a, i) => {
      const b = ring[(i + 1) % ring.length]
      return area + a.x * b.z - a.z * b.x
    }, 0) < 0
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length]
    const w = Math.hypot(b.x - a.x, b.z - a.z)
    if (w < 1.2) continue
    ux = (b.x - a.x) / w
    uz = (b.z - a.z) / w
    if (w > longest) {
      longest = w
      directionX = ux
      directionZ = uz
    }
    const mx = (a.x + b.x) * 0.5,
      mz = (a.z + b.z) * 0.5
    const ox = clock ? -uz : uz,
      oz = clock ? ux : -ux
    solid(mx, top + 0.12, mz, w + 0.12, 0.44, 0.32, styleBand, 1.03)
    if (!close || w < 4) continue
    // Skip storefronts on party walls and behind the block.
    if (retail && nearby(mx + ox * 5, mz + oz * 5, 18).clearance > 3) continue
    solid(mx, top - 0.41, mz, w + 0.08, 0.42, 0.5, 0.13)
    solid(mx, top - 0.23, mz, w + 0.18, 0.13, 0.58, edgeLight)
    const floor = style === 1 ? 3.2 : 4
    const floors = retail ? h / Math.max(1, Math.round(h / floor)) : floor
    if (h > 6 && w > 6) {
      const step = style === 3 ? floors * 2 : floors
      for (let y = step; y < h - 0.9; y += step) {
        solid(mx, base + y, mz, w + 0.08, 0.16, style === 1 ? 0.48 : 0.28, styleBand, 0.99)
      }
      if (style !== 3) {
        const pitch = style === 0 ? 3.2 : 4
        for (let t = 0.14; t < w; t += pitch) {
          solid(a.x + ux * t, base + h * 0.5, a.z + uz * t, 0.13, h, 0.3, styleBand, 1.1)
        }
      }
    }
    if (h < 4 || (retail ? w < 7 : w < 12 || rand() > 0.66)) continue
    const ground = terrainHeight(mx, mz)
    if (top - ground < 3.9) continue
    // Recessed shop-front band with entry reveal, door lights, overhead
    // canopy, metal jambs, transom, handle and an inset threshold.
    const local = (
      dx: number,
      y: number,
      dz: number,
      w: number,
      h: number,
      d: number,
      l: number,
      c = 1,
    ) => solid(mx + ux * dx + ox * dz, ground + y, mz + uz * dx + oz * dz, w, h, d, l, c)
    local(0, 1.53, 0.09, 4.6, 3.32, 0.24, 0.045)
    local(0, 1.5, 0.245, 4.18, 3, 0.12, 0.032, 2.15)
    for (const dx of [-2.09, -0.99, 0, 0.99, 2.09])
      local(dx, 1.49, 0.326, 0.074, 3, 0.085, 0.32, 1.08)
    local(0, 2.42, 0.33, 4.18, 0.077, 0.08, 0.19)
    local(0, 0.065, 0.41, 4.59, 0.18, 0.71, 0.31)
    local(0, 3.27, 0.9, 5.41, 0.24, 1.99, 0.078)
    local(0, 3.39, 0.9, 5.5, 0.063, 2, 0.42)
    for (const s of [-1, 1]) {
      local(s * 0.12, 1.26, 0.398, 0.032, 0.52, 0.06, 0.48)
      local(s * 2.21, 1.55, 0.28, 0.2, 3.23, 0.34, 0.3)
    }
  }
  if (longest < 6) return
  ux = directionX
  uz = directionZ
  roofscape(g, ring, x, z, top, h, style, seed, ux, uz, roofStart, solid, fixtures)
}
