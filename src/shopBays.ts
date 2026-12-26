import type { Tenant } from './businesses.ts'
import type { WallSection } from './buildingFinishes.ts'
import type { Tint } from './roofBrick.ts'

export type ShopWall = {
  style: number
  tint?: Tint
  sections?: WallSection[]
  tenants?: Tenant[]
}

type Bay = {
  width: number
  center: number
  wall: ShopWall
  entry?: 'apartment' | 'side'
  property?: WallSection['property']
}

// Seattle Historical Sites inventories 2147015914, 2147015916 and
// 2147015917 (links in docs/asset-library/architecture.md). The city
// describes the entry order. Individual opening widths are estimates.
// In the wall's coordinate system positive u points towards Market Street.
export function ballardBays(sections: WallSection[], width: number) {
  const bays: Bay[] = []
  for (const wall of sections) {
    const left = (wall.from - 0.5) * width
    const span = (wall.to - wall.from) * width
    const append = (start: number, w: number, entry?: Bay['entry']) =>
      bays.push({ width: w, center: left + start + w / 2, wall, property: wall.property, entry })
    if (wall.property === 'pyle') {
      // The old saloon has its own separate northwest side entry.
      append(0, span - 1.55)
      append(span - 1.55, 1.55, 'side')
    } else if (wall.property === 'vik') {
      // One entrance up to the apartments divides the two retail suites.
      const shop = (span - 2.25) / 2
      append(0, shop)
      append(shop, 2.25, 'apartment')
      append(shop + 2.25, shop)
    } else {
      const count = wall.property === 'hopkins' ? 2 : Math.ceil(span / 17)
      for (let k = 0; k < count; k++) append((k * span) / count, span / count)
    }
  }
  return bays.sort((a, b) => a.center - b.center)
}
