import rows from '../data/storefront-names.json' with { type: 'json' }
import { grid } from './bathymetry.ts'
import type { Point } from './world.ts'

export type Business = Point & { name: string; style: number; id: number }
export type Tenant = Business & { offset: number; distance: number }
export const businesses: Business[] = []
const tenants = [
  new Map<number, Business[]>(),
  new Map<number, Business[]>(),
  new Map<number, Business[]>(),
]
for (const [name, lat, lon, layer, row, style, id] of rows as [
  string,
  number,
  number,
  number,
  number,
  number,
  number,
][]) {
  const business = { name, ...grid(lat, lon), style, id }
  businesses.push(business)
  if (layer < 0) continue
  const group = tenants[layer]
  if (!group.has(row)) group.set(row, [])
  group.get(row)!.push(business)
}

export function businessesAt(layer: number, row: number) {
  return tenants[layer]?.get(row)
}

// An indoor pin can be metres behind the door. Assign at most one street-
// facing wall per point. Never repeat a corner shop on unrelated facades.
export function shopFronts(
  tenants: Business[],
  ring: Point[],
  clockwise: boolean,
  front: (x: number, z: number, dx: number, dz: number, any: boolean) => number | undefined,
) {
  const best = new Map<Business, { edge: number; tenant: Tenant }>()
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length]
    const width = Math.hypot(b.x - a.x, b.z - a.z)
    // Allow a single inset entrance on a short, angled corner return.
    if (width < 4.4) continue
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2
    const dx = ((b.x - a.x) / width) * (clockwise ? 1 : -1),
      dz = ((b.z - a.z) / width) * (clockwise ? 1 : -1)
    if (front(x, z, dx, dz, true) === undefined) continue
    for (const shop of tenants) {
      const rear = (shop.x - x) * dz - (shop.z - z) * dx
      const along = (shop.x - x) * dx + (shop.z - z) * dz
      const distance = Math.hypot(rear, Math.max(0, Math.abs(along) - width / 2))
      if (
        rear < -1.5 ||
        distance > 14 ||
        Math.abs(along) > width / 2 + 2 ||
        distance >= (best.get(shop)?.tenant.distance ?? Infinity)
      )
        continue
      const offset = Math.max(0.01 - width / 2, Math.min(width / 2 - 0.01, along))
      best.set(shop, { edge: i, tenant: { ...shop, offset, distance } })
    }
  }
  const fronts = new Map<number, Tenant[]>()
  for (const { edge, tenant } of best.values()) {
    if (!fronts.has(edge)) fronts.set(edge, [])
    fronts.get(edge)!.push(tenant)
  }
  return fronts
}

export function shopForBay(list: Tenant[], center: number, span: number) {
  let score = Infinity,
    best: Tenant | undefined
  for (const tenant of list) {
    const offset = tenant.offset - center
    if (offset < -span / 2 || offset >= span / 2) continue
    const cost = Math.hypot(offset, tenant.distance)
    if (cost < score) {
      score = cost
      best = tenant
    }
  }
  return best
}
