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
    -1.902081, // Along the sidewalk toward John Street.
    -0.08,
  ),
  // South approach to the crossing immediately east of John Street.
  pose('Broad Street crossing', 10.95, terrainHeight(10.95, 90.808) + sole, 90.808, 2.794, -0.115),
  pose('Space Needle crown', -48, 195, -66, -0.625, 0.045),
  overlook(campus.museum, 246, 65, 107),
  overlook(campus.arena, -301, -160, 124),
  overlook(campus.fountain, -102, -248, 68),
  pose('Downtown skyline', 170, 225, 1250, -0.22, -0.18, 'Columbia Center'),
  pose('Elliott Bay', -1330, 7, 840, -1.35, 0.03, 'Great Wheel'),
  pose('Sunset over the Sound', -856, 100, 420, 2.16, -0.1),
  pose('North campus skyline', 380, 203.4, -542, 0.412, -0.132),
  pose('Belltown sunset', 144, 191.3, 467, 2.86, -0.145),
  pose('Lower Queen Anne', -505, 182.2, -1031, -0.01, -0.12),
  pose('John Street plaza', -21, terrainHeight(-21, 65) + 14, 65, -0.891, -0.02),
  pose('Pier 57', -393, 26.3, 1530, -0.36, 0.004, 'Great Wheel'),
  pose('Union Square', 380, 269.4, 2014, 0.041, -0.102, 'Columbia Center'),
  // Between the gallery and the outward-leaning pane, clear of the benches.
  // The first collision step finds the terrace within the 6 cm support probe.
  pose(
    'Needle observation deck',
    1.015,
    campus.needle.base + 157.63 + sole + 0.01,
    15.47,
    -0.22,
    -0.14,
    'Columbia Center',
  ),
  pose(
    'Broad Street low pass',
    -143.876,
    terrainHeight(-143.876, 136.205) + 2.9,
    136.205,
    -1.899,
    -0.165,
  ),
]
