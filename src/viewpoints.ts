import { campus, campusSites } from './campus-sites.ts'
import { sites, spawn, terrainHeight, sole } from './world.ts'

// Keep established menu indices, replacing the early placeholder heights.
export const destinations = [
  ...sites.map((site) => campusSites.find((s) => s.name === site.name) ?? site),
  ...campusSites.filter((s) => s !== campus.gallery && !sites.some((site) => s.name === site.name)),
]
export const mainDestinations = sites.length

function pose(
  name: string,
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  landmark?: string,
) {
  const target = Math.max(
    0,
    destinations.findIndex((d) => d.name === landmark),
  )
  return {
    name,
    target,
    player: { ...spawn(), x, y, z, yaw, pitch, grounded: y <= terrainHeight(x, z) + sole + 0.001 },
  }
}

function overlook(s: typeof campus.needle, x: number, z: number, y: number) {
  const distance = Math.hypot(s.x - x, s.z - z)
  return pose(
    s.name,
    x,
    y,
    z,
    Math.atan2(x - s.x, s.z - z),
    Math.atan2(s.base + s.h * 0.38 - y, distance),
    s.name,
  )
}

export const viewpoints = [
  { name: 'Seattle Center', player: spawn(), target: 0 },
  pose(
    'Broad Street sidewalk',
    -87.974,
    terrainHeight(-87.974, 124.947) + sole,
    124.947,
    -2.63844,
    -0.08,
  ),
  pose('Broad Street crossing', -121, terrainHeight(-121, 111) + sole, 111, 0, -0.04),
  pose('Space Needle crown', -91, 170, -136, -0.54, 0.04),
  overlook(campus.museum, 246, 65, 107),
  overlook(campus.arena, -301, -160, 124),
  overlook(campus.fountain, -102, -248, 68),
  pose('Downtown skyline', 170, 225, 1250, -0.22, -0.18, 'Columbia Center'),
  pose('Elliott Bay', -1330, 7, 840, -1.35, 0.03, 'Great Wheel'),
  pose('Sunset over the Sound', -856, 100, 420, 1.46, -0.1),
]
