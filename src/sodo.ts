import { grid } from './bathymetry.ts'
import { survey } from './flightArea.ts'

// WGS84 field centers. The elevation offsets point to the upper trusses.
export const stadiumSites = [
  { name: 'Lumen Field', ...grid(47.59515, -122.33163), h: 80 },
  { name: 'T-Mobile Park', ...grid(47.5914, -122.33245), h: 77 },
] as const

// The stadium geometry owns the whole bowl, roof, garage and event hall.
// A center test also handles the alternative municipal outline import. Stay
// east of the historic storefronts across Occidental and west of the tracks.
export function stadiumFootprint(x: number, z: number) {
  if (z < 2660 || z > 3700) return false
  const { east, south } = survey({ x, z })
  return (
    (east > 1210 && east < 1445 && south > 2680 && south < 3120) ||
    (east > 1155 && east < 1450 && south >= 3120 && south < 3370)
  )
}
