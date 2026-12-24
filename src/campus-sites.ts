import { grid, terrainHeight } from './world.ts'

// Meter offsets from the Space Needle, measured east and south, before the
// downtown grid rotation. See docs/asset-library/campus.md for the surveys.
function site(name: string, east: number, south: number, w: number, d: number, h: number) {
  const { x, z } = grid(47.6205 - south / 111182.946, -122.3493 + east / 75171.005)
  return { name, east, south, x, z, w, d, h, base: terrainHeight(x, z) }
}

export const campus = {
  needle: site('Space Needle', 0, 0, 40, 40, 184.4),
  arena: site('Climate Pledge Arena', -352.5, -178, 156, 176, 36),
  stadium: site('Memorial Stadium', -41, -256, 175, 144, 43),
  museum: site('Museum of Pop Culture', 81, -109, 76, 116, 28),
  science: site('Pacific Science Center', -162, 124, 192, 147, 31),
  armory: site('Seattle Center Armory', -117, -109, 91, 106, 22),
  station: site('Seattle Center Monorail', -30, -82, 78, 30, 16),
  glass: site('Chihuly Garden and Glass', -54, -14, 27, 35, 12.2),
  gallery: site('Chihuly galleries', -89, -4, 37, 84, 9),
  fountain: site('International Fountain', -205, -225, 60, 60, 4),
  fisher: site('Fisher Pavilion', -217, -72, 79, 34, 1),
  theatre: site("Seattle Children's Theatre", -219, -1, 78, 84, 21),
  mural: site('Mural Amphitheatre', -115, 0, 13, 28, 7),
}

export const campusSites = Object.values(campus)
export type Site = (typeof campusSites)[number]

export function landmarkFootprint(x: number, z: number) {
  if (Math.abs(x) > 600 || Math.abs(z) > 600) return false
  // The spiral pavilion reaches 24.6 m from the axis on the east side.
  if (x * x + z * z < 25 * 25) return true
  const east = x * Math.sqrt(0.75) + z * 0.5,
    south = z * Math.sqrt(0.75) - x * 0.5
  return campusSites.some(
    (s) => Math.abs(east - s.east) < s.w * 0.5 && Math.abs(south - s.south) < s.d * 0.5,
  )
}
