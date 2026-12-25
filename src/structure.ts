import type { RoofFixture } from './roofscape.ts'
import { clamp, inside, sole, type Player, type Block, type Point } from './world.ts'

type Position = Point & { y: number }
type Outline = Block & {
  ring: Point[]
  base: number
  hp: number
  foundationBottom?: number
  passage?: { underside: number; supports: Point[][] }
  fixtures?: RoofFixture[]
}
type Contact = { t: number; nx: number; ny: number; nz: number; index: number }
export type Strike = Position & { joules: number; charge?: number; failed?: boolean }
export const footHeight = sole
export const radius = 0.34

// A rising head or camera can graze the edge of a ceiling even when its
// centre is outside the footprint. Check the circular cap against each edge.
export function overlaps(ring: Point[], p: Point, r: number) {
  if (inside(ring, p)) return true
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length]
    const x = p.x - a.x,
      z = p.z - a.z,
      dx = b.x - a.x,
      dz = b.z - a.z
    const u = clamp((x * dx + z * dz) / (dx * dx + dz * dz || 1), 0, 1)
    if ((x - u * dx) ** 2 + (z - u * dz) ** 2 <= r * r) return true
  }
  return false
}

// Sweep an upright cylinder through one solid vertical interval. Test both
// ends, segment interiors and corners so glancing hits retain their tangent.
function sweep(
  ring: Point[],
  bottom: number,
  top: number,
  i: number,
  a: Position,
  end: Position,
  r: number,
  feet: number,
  hit: Contact,
) {
  const roof = top + feet,
    underside = bottom - feet
  if (Math.min(a.y, end.y) > roof + 1e-5 || Math.max(a.y, end.y) < underside) return
  const dx = end.x - a.x,
    dy = end.y - a.y,
    dz = end.z - a.z
  if (a.y >= roof - 1e-5 && dy <= 0 && end.y <= roof + 1e-5) {
    // Starting exactly on the roof gives t=0 when descending. Resolving at
    // t=1 instead would put the feet below the plane and miss the next step.
    // Level movement still tests its endpoint so a pilot can walk off an edge.
    const t = dy < 0 ? clamp((roof - a.y) / dy, 0, 1) : 1
    const q = t === 1 ? end : { x: a.x + t * dx, z: a.z + t * dz }
    if (t <= hit.t && inside(ring, q)) {
      hit.t = t
      hit.nx = hit.nz = 0
      hit.ny = 1
      hit.index = i
      return
    }
  } else if (dy > 0 && a.y <= underside + 1e-7 && end.y >= underside) {
    const t = Math.max(0, (underside - a.y) / dy)
    if (t <= hit.t && overlaps(ring, { x: a.x + t * dx, z: a.z + t * dz }, r)) {
      hit.t = t
      hit.nx = hit.nz = 0
      hit.ny = -1
      hit.index = i
      return
    }
  }
  const step2 = dx * dx + dz * dz
  if (step2 < 1e-14) return
  // Check height at impact, not at either end of a diagonal sweep. A
  // cylinder touching a horizontal plane may still slide away along it.
  const lower = feet ? underside + 1e-8 : underside
  for (let n = 0; n < ring.length; n++) {
    const p = ring[n],
      next = ring[(n + 1) % ring.length]
    const ex = next.x - p.x,
      ez = next.z - p.z,
      length2 = ex * ex + ez * ez
    if (length2 < 1e-10) continue
    const x = a.x - p.x,
      z = a.z - p.z
    const side = (x * ez - z * ex < 0 ? -1 : 1) / Math.sqrt(length2)
    const nx = ez * side,
      nz = -ex * side
    const dot = dx * nx + dz * nz
    if (dot < -1e-9) {
      const t = Math.max(0, (r - x * nx - z * nz) / dot)
      const y = a.y + t * dy
      if (t <= hit.t && y >= lower && y < roof) {
        const u = (x + t * dx) * ex + (z + t * dz) * ez
        if (u >= 0 && u <= length2) {
          hit.t = t
          hit.nx = nx
          hit.ny = 0
          hit.nz = nz
          hit.index = i
        }
      }
    }
    const approach = x * dx + z * dz
    if (approach >= 0) continue
    const disc = approach * approach - step2 * (x * x + z * z - r * r)
    if (disc <= 0) continue
    const t = Math.max(0, (-approach - Math.sqrt(disc)) / step2)
    const y = a.y + t * dy
    if (t > hit.t || y < lower || y >= roof) continue
    const cx = x + t * dx,
      cz = z + t * dz,
      length = Math.hypot(cx, cz)
    if (length < 1e-7) continue
    hit.t = t
    hit.nx = cx / length
    hit.ny = 0
    hit.nz = cz / length
    hit.index = i
  }
}

// Buildings straddling cells must be tested only once per query.
export function collisionGrid(buildings: Outline[]) {
  const cells = new Map<number, number[]>()
  const seen = new Uint32Array(buildings.length)
  let query = 0
  function visit(x0: number, x1: number, z0: number, z1: number, fn: (id: number) => void) {
    for (let x = Math.floor(x0 / 64); x <= Math.floor(x1 / 64); x++)
      for (let z = Math.floor(z0 / 64); z <= Math.floor(z1 / 64); z++) fn(x * 65536 + z)
  }
  buildings.forEach((b, i) =>
    visit(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2, (id) => {
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id)!.push(i)
    }),
  )
  return (
    from: Position,
    to: Position,
    r = radius,
    feet = footHeight,
    ignore: number | Set<number> = -1,
  ) => {
    const hit: Contact = { t: 1, nx: 0, ny: 0, nz: 0, index: -1 }
    query++
    visit(
      Math.min(from.x, to.x) - r,
      Math.max(from.x, to.x) + r,
      Math.min(from.z, to.z) - r,
      Math.max(from.z, to.z) + r,
      (id) => {
        const cell = cells.get(id)
        if (!cell) return
        for (const i of cell) {
          if (
            seen[i] === query ||
            !buildings[i].hp ||
            (typeof ignore === 'number' ? i === ignore : ignore.has(i))
          )
            continue
          seen[i] = query
          const building = buildings[i]
          const bottom = building.foundationBottom ?? building.base - 5
          const top = building.base + building.h
          const passage = building.passage
          sweep(building.ring, passage?.underside ?? bottom, top, i, from, to, r, feet, hit)
          if (passage && Math.min(from.y, to.y) <= passage.underside + feet)
            for (const ring of passage.supports)
              sweep(ring, bottom, passage.underside, i, from, to, r, feet, hit)
          // All fixtures fit inside their host footprint. Reuse its grid
          // cell and damage identifier for the pilot, debris and camera.
          if (building.fixtures && Math.max(from.y, to.y) + feet >= top)
            for (const part of building.fixtures)
              sweep(part.ring, part.base, part.base + part.h, i, from, to, r, feet, hit)
        }
      },
    )
    return hit
  }
}

// Approximate structure as a closed ring of load-bearing columns. Each gap
// transfers half its dead load to each end. Recheck the surviving columns
// after every redistribution, including the gap spanning the first vertex.
export function redistribute(strength: number[]) {
  const n = strength.length
  let live = strength.map((_, i) => i)
  while (live.length) {
    const next = live.filter((c, i) => {
      const left = live[i - 1] ?? live.at(-1)! - n
      const right = live[i + 1] ?? live[0] + n
      return strength[c] >= (0.425 * (right - left)) / 2
    })
    if (next.length === live.length) break
    live = next
  }
  return live
}

export function integrity(b: Outline, hits: Strike[], legacy = false) {
  const lengths = b.ring.map((a, i) => {
    const q = b.ring[(i + 1) % b.ring.length]
    return Math.hypot(a.x - q.x, a.z - q.z)
  })
  const perimeter = lengths.reduce((sum, n) => sum + n, 0)
  const count = clamp(Math.ceil(perimeter / 6), 6, 64)
  // Approximate load transfer between adjacent storeys. A damaged window
  // 40 m above another one must not count as two cuts to the same column.
  const floors = new Map<number, number[]>()
  const tall = clamp((b.h - 12) / 68, 0, 1)
  const wide = clamp((perimeter - 42) / 145, 0, 1)
  for (const p of hits) {
    let nearest = Infinity,
      arc = 0,
      along = 0
    for (let i = 0; i < b.ring.length; i++) {
      const a = b.ring[i],
        q = b.ring[(i + 1) % b.ring.length]
      const dx = q.x - a.x,
        dz = q.z - a.z
      const u = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (lengths[i] ** 2 || 1), 0, 1)
      const d = (a.x + u * dx - p.x) ** 2 + (a.z + u * dz - p.z) ** 2
      if (d < nearest) {
        nearest = d
        arc = along + lengths[i] * u
      }
      along += lengths[i]
    }
    const center = Math.round((arc * count) / (perimeter || 1))
    const height = clamp(p.y - b.base, 0, b.h)
    const level = height / Math.max(0.1, b.h)
    // Short beams spend most of their energy on the envelope. Sustained
    // heating reaches the supports progressively during the final charge.
    const heat = clamp(((p.charge ?? 1) - 0.75) / 0.25, 0, 1)
    const coupling = legacy ? Number((p.charge ?? 1) >= 0.93) : heat * heat * (3 - 2 * heat)
    const surface = 320000 + 390000 * (p.charge ?? 0)
    const work = surface + (p.joules - surface) * coupling
    const resistance = legacy ? 1 : 1 + 0.84 * wide + tall * (0.4 + 1.48 * level ** 2)
    const severity = (work / (800000 * resistance)) * (1 - 0.3 * level)
    const storey = legacy ? 0 : height / 4
    // Overlap the bands so a pair of blows straddling a floor boundary
    // transfers almost the same load as two blows at the same height.
    for (let j = Math.floor(storey) - 1; j <= Math.ceil(storey) + 1; j++) {
      const load = severity * clamp(1.5 - Math.abs(j - storey), 0, 1)
      if (load <= 0) continue
      let capacity = floors.get(j)
      if (!capacity) floors.set(j, (capacity = new Array<number>(count).fill(1)))
      for (let i = 0; i < count; i++) {
        const gap = Math.abs(i - center)
        capacity[i] -= load / (1 + 2 * Math.min(gap, count - gap) ** 2)
      }
    }
  }
  let weakest = 1
  for (const capacity of floors.values()) {
    const live = redistribute(capacity)
    if (!live.length) return 0
    weakest = Math.min(weakest, live.reduce((sum, i) => sum + capacity[i], 0) / count)
  }
  return weakest
}

// Match damage to geometry, independent of tile order. Quantize to centimeters.
export function structureKey(b: Outline) {
  let hash = 0
  for (const p of b.ring) {
    hash = Math.imul(hash ^ Math.round(p.x * 100), 16777619)
    hash = Math.imul(hash ^ Math.round(p.z * 100), 16777619)
  }
  return [
    Math.round(b.x * 100),
    Math.round(b.z * 100),
    Math.round(b.h * 100),
    Math.round(b.base * 100),
    hash,
  ].join('/')
}

// Remove only the velocity through the wall. Sweep the leftover displacement
// along the tangent once more so sliding into a second wall cannot tunnel.
export function moveAgainstBuildings(
  p: Player,
  previous: Position,
  sweep: ReturnType<typeof collisionGrid>,
  impact: (index: number, hit: Strike) => string,
) {
  let start = previous
  let strike: Strike | undefined,
    struck = -1
  for (let step = 0; step < 3; step++) {
    const { t, index, nx, ny, nz } = sweep(start, p)
    if (index < 0) break
    const x = start.x + (p.x - start.x) * t
    const y = start.y + (p.y - start.y) * t
    const z = start.z + (p.z - start.z) * t
    const normalSpeed = Math.min(0, nx * p.vx + ny * p.vy + nz * p.vz)
    // A 210 kg equipped pilot transfers part of normal kinetic energy to the
    // load path. Glancing motion remains with the moving suit.
    const joules = 0.5 * 210 * normalSpeed ** 2 * 0.68
    if (joules > 125000 && !strike) {
      struck = index
      strike = {
        x: x - radius * nx,
        y: y - ny * footHeight,
        z: z - radius * nz,
        joules,
      }
    }
    p.vx -= nx * normalSpeed
    p.vy -= ny * normalSpeed
    p.vz -= nz * normalSpeed
    p.speed = Math.hypot(p.vx, p.vy, p.vz)
    if (ny) {
      p.y = y
      p.vy = 0
      p.grounded = ny > 0
    }
    const remaining = (p.x - x) * nx + (p.y - y) * ny + (p.z - z) * nz
    p.x -= remaining * nx
    p.y -= remaining * ny
    p.z -= remaining * nz
    if (t === 1) break
    if (step === 2) {
      p.x = x
      p.y = y
      p.z = z
    }
    start = { x, y, z }
  }
  // A collapse can move the pilot clear of a failing passage. Resolve the
  // full slide first so no remaining displacement can undo that move.
  if (strike) return impact(struck, strike)
}

// Keep all unmatched keys across geometry revisions. A changed height or
// footprint starts intact and can never inherit a neighboring building's hits.
export function damageJournal(open: () => Pick<Storage, 'getItem' | 'setItem'>) {
  const key = 'emerald.fractures.v1'
  const events = new Map<string, Strike[]>()
  let store: ReturnType<typeof open> | undefined
  let warning = ''
  try {
    const storage = open()
    const raw = storage.getItem(key)
    if (raw !== null) {
      const data = JSON.parse(raw)
      if (!Array.isArray(data)) throw Error()
      for (const [id, hits] of data) {
        if (
          typeof id !== 'string' ||
          !Array.isArray(hits) ||
          hits.length === 0 ||
          !hits.every(
            (h) =>
              h &&
              Number.isFinite(h.x) &&
              Number.isFinite(h.y) &&
              Number.isFinite(h.z) &&
              Number.isFinite(h.joules) &&
              h.joules > 0 &&
              (h.failed === undefined || typeof h.failed === 'boolean') &&
              (h.charge === undefined ||
                (Number.isFinite(h.charge) && h.charge >= 0 && h.charge <= 1)),
          )
        )
          throw Error()
        events.set(id, hits)
      }
    }
    store = storage
  } catch {
    events.clear()
    warning = 'Damage storage unavailable • Changes last this session'
  }
  return {
    events,
    flush() {
      try {
        store?.setItem(key, JSON.stringify([...events]))
      } catch {
        warning = 'Damage could not be saved • Previous save retained'
      }
    },
    warning() {
      const message = warning
      warning = ''
      return message
    },
  }
}
