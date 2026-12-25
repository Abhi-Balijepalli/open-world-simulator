import type { Tint } from './roofBrick.ts'
import type { SplitWall } from './buildingFinishes.ts'
import { random, type Point } from './world.ts'
import { storefronts, streetFront } from './storefronts.ts'
import { pitchedRoof, roofscape, type RoofFixture } from './roofscape.ts'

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
  roofTint?: Tint,
  wallTint?: Tint,
  splitWall?: SplitWall,
) {
  const range = x * x + z * z
  const pitched =
    !retail &&
    style === 1 &&
    h < 11 &&
    pitchedRoof(g, ring, x, z, base + h, h, seed, roofStart, fixtures, roofTint)
  const detailedRoof = !pitched && (retail || range <= 1700 ** 2 || h >= 48)
  const east = x * Math.sqrt(0.75) + z * 0.5
  const commercial =
    retail ||
    (x > -680 && x < 1330 && z > -560 && z < 2480) ||
    (z < -1700 && east > -3400 && east < -1740)
  if (!detailedRoof && !pitched && !commercial) return
  let houseDoor = false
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
    const dx = clock ? ux : -ux,
      dz = clock ? uz : -uz
    let shops = false
    if (g.faces[7] && (pitched ? !houseDoor && w >= 4 : commercial && w > 7)) {
      const curb = streetFront(mx, mz, dx, dz, pitched)
      if (curb !== undefined) {
        // Batch.add draws clockwise walls. If the input ring ran the
        // opposite way, its last edge is still the closing edge.
        const edge = clock || i === ring.length - 1 ? i : ring.length - 2 - i
        shops = storefronts(
          g,
          mx,
          mz,
          dx,
          dz,
          w,
          top,
          seed ^ Math.imul(i, 220389),
          curb,
          pitched ? 'house' : 'store',
          {
            style,
            tint: wallTint,
            sections: splitWall?.edge === edge ? splitWall.sections : undefined,
          },
        )
        houseDoor ||= shops
      }
    }
    if (!detailedRoof) continue
    solid(mx, top + 0.12, mz, w + 0.12, 0.44, 0.32, styleBand, 1.03)
    if (!close || w < 4 || (retail && !shops)) continue
    solid(mx, top - 0.41, mz, w + 0.08, 0.42, 0.5, 0.13)
    solid(mx, top - 0.23, mz, w + 0.18, 0.13, 0.58, edgeLight)
    const floor = style === 1 ? 3.2 : 4
    const floors = h / Math.max(1, Math.round(h / floor))
    if (h > 6 && w > 6) {
      const step = style === 3 ? floors * 2 : floors
      for (let y = step; y < h - 0.9; y += step) {
        solid(mx, base + y, mz, w + 0.08, 0.16, style === 1 ? 0.48 : 0.28, styleBand, 0.99)
      }
      if (style !== 3) {
        // Match whole bays on the underlying material. Start above the
        // commercial entry to keep the recess and glass unobstructed.
        const count = Math.max(1, Math.round(w / [1.6, 4, 2][style]))
        const height = h - (shops ? floors : 0)
        for (let k = 0; k < count; k += style === 1 ? 1 : 2) {
          const t = (w * k) / count
          solid(a.x + ux * t, top - height * 0.5, a.z + uz * t, 0.13, height, 0.3, styleBand, 1.1)
        }
      }
    }
  }
  if (!detailedRoof || longest < 6) return
  ux = directionX
  uz = directionZ
  roofscape(g, ring, x, z, top, h, style, seed, ux, uz, roofStart, solid, fixtures, roofTint)
}
