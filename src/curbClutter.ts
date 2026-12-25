import { blocks, type occupiedLots } from './curbFixtures.ts'
import { roadbeds } from './distantStreets.ts'
import { margin } from './flightArea.ts'
import { streetLine, type Road } from './urbanNetwork.ts'
import { urbanLand } from './urbanLand.ts'
import { grid, random, type Point } from './world.ts'
import type { furniture } from './urbanFixtures.ts'
import type { Basket } from './litter.ts'
import type { Frame } from './urbanKit.ts'
import type { GutterKind } from './gutter.ts'
import crowns from '../assets/vegetation/crowns.json' with { type: 'json' }
import northern from '../assets/vegetation/north-crowns.json' with { type: 'json' }

type Fixtures = Pick<ReturnType<typeof furniture>, 'reserved' | 'gutters' | 'plan'>
export type Lots = ReturnType<typeof occupiedLots>
export type Support = {
  height: (x: number, z: number) => number
  kind: (x: number, z: number) => 'asphalt' | 'concrete' | 'ground'
}
type Goods = 'waste' | 'recycling' | 'open' | 'parcel' | 'tied' | 'bag'
export type ClutterKind = Goods | GutterKind
export type Prop = Point & {
  y: number
  yaw: number
  kind: ClutterKind
  size: number
  tone: number
  tilt?: number
}
export type Patch = Frame & {
  y: number
  seed: number
  source: 'grate' | 'curb' | 'stop' | 'delivery' | 'service' | 'drift'
  street: string
  cargo: Prop[]
  scraps?: Scrap[]
}
export type Scrap = Prop & { kind: GutterKind }

const cell = (x: number, z: number) => x * 65536 + z
export function patches<T extends Point>(width: number) {
  const cells = new Map<number, T[]>()
  function add(q: T) {
    const id = cell(Math.floor(q.x / width), Math.floor(q.z / width))
    const list = cells.get(id)
    if (list) list.push(q)
    else cells.set(id, [q])
  }
  function nearby({ x, z }: Point, r: number, visit: (q: T) => void) {
    for (let i = Math.floor((x - r) / width); i <= Math.floor((x + r) / width); i++)
      for (let j = Math.floor((z - r) / width); j <= Math.floor((z + r) / width); j++) {
        const list = cells.get(cell(i, j))
        if (list) for (const q of list) if ((x - q.x) ** 2 + (z - q.z) ** 2 <= r * r) visit(q)
      }
  }
  return { add, nearby }
}

// In this frame +X follows the curb, +Z points in from the road.
export function offset(p: Frame, along: number, side: number) {
  return { x: p.x + along * p.dx - side * p.dz, z: p.z + along * p.dz + side * p.dx }
}
function seed(p: Point) {
  return Math.imul(Math.round(p.x * 100), 0x45d9f3b) ^ Math.imul(Math.round(p.z * 100), 0x27d4eb2d)
}
function patch(p: Frame, source: Patch['source'], street: string, surface: Support): Patch {
  return {
    x: p.x,
    z: p.z,
    dx: p.dx,
    dz: p.dz,
    y: surface.height(p.x, p.z),
    seed: seed(p),
    source,
    street,
    cargo: [],
  }
}

// Caster and corner support must agree with the plane through the centre.
// This rejects curb cuts, steps and ledges even on a street with a gentle grade.
export function levelPad(p: Frame, surface: Support, lots: Lots) {
  const h = surface.height(p.x, p.z)
  if (surface.kind(p.x, p.z) !== 'concrete' || !urbanLand(p.x, p.z)) return false
  for (const b of lots(p)) if (blocks(p, b, 1.23)) return false
  for (const dir of [-1, 1]) {
    const a = offset(p, -1, dir * 0.58),
      b = offset(p, 1, -dir * 0.58)
    if (surface.kind(a.x, a.z) !== 'concrete' || surface.kind(b.x, b.z) !== 'concrete') return false
    const u = surface.height(a.x, a.z),
      v = surface.height(b.x, b.z)
    if (Math.abs(u - v) > 0.157 || Math.abs(u + v - 2 * h) > 0.027) return false
  }
  return true
}

export function curbPlan(
  roads: Road[],
  fixtures: Fixtures,
  baskets: Basket[],
  lots: Lots,
  surface: Support,
) {
  const kept = patches<Point & { radius: number }>(12)
  for (const p of fixtures.reserved) kept.add(p)
  for (const layer of Object.values(fixtures.plan))
    for (const p of layer) kept.add({ ...p, radius: 0.57 })
  for (const b of baskets) kept.add({ ...b, radius: 3.25 })
  for (const trees of [crowns, northern])
    for (const [e, s] of trees)
      kept.add({ ...grid(47.6205 - s / 111200, -122.3493 + e / 75000), radius: 0.69 })
  function clear(p: Point, r: number) {
    let free = true
    kept.nearby(p, r + 4, (q) => {
      if ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (r + q.radius) ** 2) free = false
    })
    return free
  }
  const result: Patch[] = []
  const service = patches<Point>(55)
  function stock(p: Patch, large: boolean, rand: () => number) {
    const facing = Math.atan2(-p.dz, p.dx)
    function add(kind: Goods, u: number, v: number, size: number, yaw: number) {
      const { x, z } = offset(p, u, v)
      const y = surface.height(x, z)
      p.cargo.push({ kind, x, y, z, yaw, size, tone: rand() })
    }
    const blue = rand() < 0.43
    if (large) add(blue ? 'recycling' : 'waste', 0, 0, 1, facing)
    const sign = rand() < 0.5 ? -1 : 1
    const bundle = (kind: Goods, pos: number) => {
      const u = sign * pos,
        v = (rand() - 0.5) * 0.39
      const q = offset(p, u, v)
      if (
        !clear(q, 0.44) ||
        surface.kind(q.x, q.z) !== 'concrete' ||
        Math.abs(surface.height(q.x, q.z) - p.y) > 0.14
      )
        return
      for (const b of lots(q)) if (blocks(q, b, 0.44)) return
      add(kind, u, v, 0.82 + rand() * 0.21, facing + (rand() - 0.5) * 1.14)
    }
    const first = large ? 1.38 + rand() * 0.18 : 0
    const lead = large && !blue ? 'bag' : rand() < 0.52 ? 'open' : 'tied'
    bundle(lead, first)
    if (rand() < 0.72)
      bundle(blue ? 'parcel' : rand() < 0.57 ? 'bag' : 'tied', first + 0.66 + rand() * 0.19)
    if (large && rand() < 0.52) bundle(lead === 'open' ? 'tied' : 'open', -1.38 - rand() * 0.23)
    else if (!large && rand() < 0.4) bundle('parcel', -0.72)
  }
  function road(r: Road, campus: boolean) {
    const { name, width } = r
    const a = r.begin.inset + 7.2,
      end = r.length - r.end.inset - 7.2
    if (end <= a || width > 24 || /BRIDGE|VIADUCT|EXPRESS|FREEWAY/.test(name)) return
    const busy =
      campus ||
      /MARKET ST|BALLARD AVE|^1ST AVE|^PIKE ST|WESTLAKE AVE|15TH AVE W|^POST AL|^5TH AVE|22ND AVE NW/.test(
        name,
      )
    for (const sign of [-1, 1]) {
      const randomSide = random(seed(r.pieces[0].a) + sign * 77591)
      const firstPatch = result.length
      // Litter collects unevenly. Busy blocks have a handful of seams where
      // wind deposits leaves. Long stretches of quieter street stay empty.
      for (
        let u = a + randomSide() * (busy ? 9 : 24);
        u < end;
        u += (busy ? 13 : 24) + randomSide() * (busy ? 15 : 34)
      ) {
        const at = r.frame(u, sign * (width * 0.5 + 0.22))
        at.dx *= sign
        at.dz *= sign
        if (margin(at).distance < 6 || !urbanLand(at.x, at.z)) continue
        const rand = random(seed(at))
        const chance = rand()
        if (chance < (busy ? 0.49 : 0.18) && u > a + 3 && end - u > 3) {
          const q = { ...at, ...offset(at, 0, 0.46) }
          const back = offset(q, 0, 2)
          // Match a nearby building frontage. Avoid highway shoulders, parks
          // and long unbuilt verges, even if the GIS lists a street there.
          if (lots(back).some((b) => blocks(back, b, 5)) && clear(q, 1.3)) {
            let crowded = false
            service.nearby(q, 34, () => {
              crowded = true
            })
            if (!crowded && levelPad(q, surface, lots)) {
              const big = rand() < (width < 12.5 ? 0.48 : 0.18)
              const area = patch(q, big ? 'service' : 'delivery', name, surface)
              stock(area, big, rand)
              if (area.cargo.length) {
                service.add(q)
                result.push(area)
                continue
              }
            }
          }
        }
        if (busy || rand() < 0.53) result.push(patch(at, 'curb', name, surface))
      }
      if (!busy) continue
      // Leave a few stray leaves between piles along heavily used blocks.
      for (let u = a + 1; u < end; u += 9 + randomSide() * 3) {
        const at = r.frame(u, sign * (width * 0.5 + 0.32))
        if (margin(at).distance < 6 || !urbanLand(at.x, at.z)) continue
        let gap = true
        for (let i = firstPatch; i < result.length; i++) {
          const p = result[i]
          if ((at.x - p.x) ** 2 + (at.z - p.z) ** 2 < 4.3 ** 2) {
            gap = false
            break
          }
        }
        if (!gap) continue
        at.dx *= sign
        at.dz *= sign
        result.push(patch(at, 'drift', name, surface))
      }
    }
  }
  for (const r of roads) road(r, true)
  for (const bed of roadbeds) {
    if (bed.length < bed.begin + bed.end + 17) continue
    const r = streetLine(bed.name, bed.width, bed.points, 0, bed)
    if (r.pieces.length) road(r, false)
  }
  for (const p of fixtures.gutters) result.push(patch(p, 'grate', '', surface))
  // Fragments also gather around the base of poles and meters, including
  // the campus block faces between the more widely spaced corner drains.
  for (const p of fixtures.reserved) {
    if (p.radius !== 0.55 || seed(p) & 1) continue
    result.push(patch(p, 'stop', '', surface))
  }
  for (const p of fixtures.plan.crossings) {
    if ((seed(p) & 3) === 0) continue
    const along = { ...p, dx: p.dx * p.sign, dz: p.dz * p.sign }
    const q = { ...along, ...offset(along, -1.12, -0.48) }
    result.push(patch(q, 'grate', p.name, surface))
  }
  for (const b of baskets) result.push(patch(b, 'stop', '', surface))
  return result
}

// Only instantiate small pieces in the blocks the player actually visits.
export function scatter(p: Patch, surface: Support, lots: Lots): Scrap[] {
  const rand = random(p.seed ^ 0x49281da)
  const pieces: Scrap[] = []
  const grate = p.source === 'grate',
    stop = p.source === 'stop'
  const busy = !!p.cargo.length
  function piece(kind: GutterKind, u: number, v: number) {
    const q = offset(p, u, v)
    const { x, z } = q
    if (surface.kind(x, z) === 'ground' || !urbanLand(x, z)) return
    const y = surface.height(x, z)
    if (Math.abs(y - p.y) > 0.45) return
    for (const b of lots(q)) if (blocks(q, b, 0.1)) return
    for (const box of p.cargo) {
      if (
        (x - box.x) ** 2 + (z - box.z) ** 2 <
        (box.kind === 'waste' || box.kind === 'recycling' ? 1.06 : 0.32) ** 2
      )
        return
    }
    for (const other of pieces)
      if ((x - other.x) ** 2 + (z - other.z) ** 2 < (kind === 'leaf' ? 0.084 : 0.16) ** 2) return
    const d = kind === 'bottle' ? 0.105 : 0.071
    // An item straddling a 15 cm curb would either float or disappear.
    if (
      Math.abs(
        surface.height(x - d * p.dz, z + d * p.dx) - surface.height(x + d * p.dz, z - d * p.dx),
      ) > 0.048 ||
      Math.abs(
        surface.height(x - d * p.dx, z - d * p.dz) - surface.height(x + d * p.dx, z + d * p.dz),
      ) > 0.048
    )
      return
    pieces.push({
      kind,
      x,
      z,
      y,
      yaw: rand() * Math.PI * 2,
      size: kind === 'leaf' ? 0.52 + rand() * 0.57 : 0.83 + rand() * 0.24,
      tone: rand(),
    })
  }
  if (p.source === 'drift') {
    const count = 4 + Math.floor(rand() * 5)
    for (let i = 0; i < count; i++) piece('leaf', (rand() - 0.5) * 6, rand() ** 2 * 1.38 - 0.08)
    if (rand() < 0.37) piece(rand() < 0.64 ? 'receipt' : 'wrapper', rand() * 2 - 0.5, rand() * 0.8)
    return pieces
  }
  const n = grate ? 12 + Math.floor(rand() * 15) : 4 + Math.floor(rand() * 13)
  const side = busy ? -0.91 : stop ? -0.68 : grate ? -0.2 : -0.38
  const length = grate ? 1.22 : 2.3
  for (let i = 0; i < n; i++) {
    const u = (rand() + rand() - 1) * length
    piece('leaf', u, side + (rand() - 0.45) * 0.36 + (i % 3 === 0 ? 0.44 + rand() * 1.58 : 0))
  }
  if (busy || rand() < (stop ? 0.58 : grate ? 0.28 : 0.42)) {
    const v = stop ? 0.3 + rand() * 0.75 : busy ? 0.43 + rand() * 0.3 : rand() * 0.9 - 0.19
    const u = (rand() < 0.5 ? -1 : 1) * (busy ? 1.1 + rand() * 1.33 : 0.42 + rand() * 1.18)
    piece(rand() < 0.5 ? 'receipt' : 'wrapper', u, v)
    if (rand() < (busy ? 0.85 : 0.36)) piece('bottle', -u, side + 0.04)
  }
  return pieces
}
