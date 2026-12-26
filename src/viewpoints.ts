import { neighborhoodLots } from './neighborhoodLots.ts'
import { stadiumSites } from './sodo.ts'
import { campus, campusSites } from './campus-sites.ts'
import { sites, spawn, terrainHeight, sole, grid, land } from './world.ts'

export const northSites = [
  { name: 'Interbay', ...grid(47.6468, -122.3766), h: 6 },
  { name: 'Ballard Bridge', ...grid(47.659812, -122.376219), h: 16 },
  { name: 'Ballard', ...grid(47.6687, -122.3845), h: 12 },
  { name: 'Ballard Locks', ...grid(47.66556, -122.39762), h: 5 },
]

// Keep established menu indices, replacing the early placeholder heights.
export const destinations = [
  ...sites.map((site) => campusSites.find((s) => s.name === site.name) ?? site),
  ...campusSites.filter((s) => s !== campus.gallery && !sites.some((site) => s.name === site.name)),
  ...neighborhoodLots.filter((lot) => lot.landmark),
  { name: 'Seattle Aquarium', x: -319.636, z: 1496.12, h: 13.8 },
  { name: 'Elliott Bay Park', x: -886.4, z: -413.56, h: 2 },
  { name: 'Pier 86', x: -1095.248, z: -1357.343, h: 39.624 },
  { name: 'Smith Cove', x: -1927, z: -2020, h: 32 },
  { name: 'Balmer Yard', x: -1119, z: -2851, h: 5 },
  ...stadiumSites,
  ...northSites,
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
    player: {
      ...spawn(),
      x,
      y,
      z,
      yaw,
      pitch,
      grounded: land(x, z) && y <= terrainHeight(x, z) + sole + 0.001,
    },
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
  pose('Seattle Center lawn', -72.7, terrainHeight(-72.7, 68.9) + sole, 68.9, -2.49, -0.39),
  approach('Interbay', 47.64108, -122.37678, 139, 'Interbay', -0.185),
  pose('Interbay Golf Center', -469.76, 30, -3376.88, 1.578, -0.0844, 'Interbay'),
  pose('Interbay Stadium', -417.235, 15, -3605.172, 3.125, -0.0153, 'Interbay'),
  // Hold W at the initial heading for an uninterrupted crossing of Salmon Bay.
  approach('Interbay to Ballard', 47.64108, -122.376219, 139, 'Ballard Bridge', 0),
  pose('Ballard Bridge', 473.174, 41, -4682.631, 2.804, -0.173, 'Ballard Bridge'),
  pose('Under Ballard Bridge', 503, 6, -4756, 2.094, 0.1, 'Ballard Bridge'),
  pose('Ballard Commons Park', 404, 67, -6136, -2.613, -0.62, 'Ballard'),
  pose('Ballard Library', 418.134, 28.37, -6068.825, -1.924, -0.046, 'Ballard'),
  approach('Ballard', 47.67215, -122.38305, 130, 'Ballard', -0.26),
  pose('Ballard Locks', -535.393, 84, -5995.152, 2.65089, -0.37755, 'Ballard Locks'),
  pose(
    'Ballard Avenue',
    287.8,
    terrainHeight(287.8, -5922.284) + 1.29,
    -5922.284,
    2.85054,
    0.08,
    'Ballard',
  ),
  pose(
    'Fifth Avenue',
    349.128,
    terrainHeight(349.128, 1652.108) + 1.29,
    1652.108,
    3.06058,
    0.121,
    'Columbia Center',
  ),
  pose(
    'Market Street',
    374.217,
    terrainHeight(374.217, -5968.284) + 1.75,
    -5968.284,
    -2.56,
    0.12,
    'Ballard',
  ),
  // Clear line of sight to the middle floors from either pilot camera.
  pose('Tower approach', -207.46, 75.16, 202.68, 1.4, -0.06),
  // Keep the boot sockets above the surface and within reach of the spray.
  pose('Bay hover', -1200, 1.74, 160, -1.703, 0.045),
  // Hold the initial heading to pass west of the Needle at full boost.
  pose('Needle flyby', 256, 208, -616, 0.44, -0.146),
  pose('Elliott Bay dive', -1200, -7, 160, -1.703, 0.25),
  pose(
    'Fifth and Union',
    358.15,
    terrainHeight(358.15, 1607.7) + sole,
    1607.7,
    2.48,
    0.195,
    'Columbia Center',
  ),
  pose(
    'Ballard and 22nd',
    310.72,
    terrainHeight(310.72, -5851.65) + sole,
    -5851.65,
    -2.72,
    0.18,
    'Ballard',
  ),
  // Hover above the sidewalk traffic, level with the second storey.
  pose('Bellevue Avenue', 1060.106, 89.35, 1545.595, 2.92232, 0.013, 'Rainier Square'),
  pose('Westlake Avenue', 554.321, 27.58, 690.263, -0.20938, 0.09),
  pose('Ballard rooftops', 716, 50, -6380, -1.52084, -0.28, 'Ballard'),
  // Stand just inside the Broad Street curb, facing the basket by the bench.
  pose(
    'Broad Street bench',
    -142.27,
    terrainHeight(-142.27, 143.916) + sole,
    143.916,
    -1.902,
    -0.325,
  ),
  pose('Broad Street bus stop', 30.02, terrainHeight(30.02, 65.05) + sole, 65.05, 1.061, -0.34),
  pose(
    'Broad Street curb',
    -116.659,
    terrainHeight(-116.659, 135.869) + sole,
    135.869,
    3.421,
    -0.346,
  ),
  pose(
    'Fifth Avenue shops',
    341.695,
    terrainHeight(341.695, 1514.07) + sole,
    1514.07,
    -2.917,
    -0.323,
    'Columbia Center',
  ),
  pose(
    'Ballard curbside',
    486.356,
    terrainHeight(486.356, -5371.973) + sole,
    -5371.973,
    0.159,
    -0.338,
    'Ballard',
  ),
  pose('Queen Anne Hill', -457, 86, -537, -2.36, 0.083),
  pose(
    'Queen Anne climb',
    -24.107,
    terrainHeight(-24.107, -1068.071) + 2.85,
    -1068.071,
    -2.572,
    0.195, // Clear the 18.6% grade under forward thrust with no lift input.
  ),
  pose('Kerry Park', -209.61, terrainHeight(-209.61, -1267.1) + 2.45, -1267.1, -0.105, 0.016),
  pose('The Pioneer Collective', 895.4, 18.35, -5281.9, -2.265, -0.12, 'The Pioneer Collective'),
  pose('SIFF Cinema Uptown', -311.9, 48.7, -570.8, 3.005, -0.085, 'SIFF Cinema Uptown'),
  pose('Upper Queen Anne', 169.94, 129.2, -1418.7, -2.58, -0.11),
  pose('Pier 59', -241, terrainHeight(-241, 1518) + 3.76, 1518, 1.22, 0.138, 'Seattle Aquarium'),
  pose(
    'Aquarium entrance',
    -275.4,
    terrainHeight(-275.4, 1490) + 3.53,
    1490,
    -2.67,
    0.194,
    'Seattle Aquarium',
  ),
  pose('Seattle Aquarium', -475, 38, 1470, -1.665, -0.142, 'Seattle Aquarium'),
  pose('Elliott Bay Park', -943, 19, -434, -0.455, -0.21, 'Elliott Bay Park'),
  pose('Pier 86', -1458.641, 72, -1052.479, -1.727, -0.185, 'Pier 86'),
  pose('Smith Cove', -2124.576, 54, -1975.047, -1.677, -0.096, 'Smith Cove'),
  pose('Balmer Yard', -1293, 49, -2503, -2.56, -0.204, 'Balmer Yard'),
  pose('Pike Place Market', -55, 42.65, 1468, 1.251, -0.024, 'Pike Place Market'),
  pose('Post Alley', -98.3, 38.05, 1377.56, -2.614, 0.28, 'Pike Place Market'),
  pose('Pike Place Chowder', -99.05, 38.3, 1372.06, -1.57, 0.23, 'Pike Place Market'),
  pose('First Starbucks', -161, 34.15, 1268, -1.9, 0.035, 'Pike Place Market'),
  pose('Market clock', -82, 43.5, 1466.8, 1.148, -0.022, 'Pike Place Market'),
  pose('Lumen Field', -252.252, 169, 2859.456, 0.0272, -0.5241, 'Lumen Field'),
  pose('T-Mobile Park', -679.485, 157, 3422.165, -1.4884, -0.7032, 'T-Mobile Park'),
  pose('Denny Way', -461.752, 27.397, -31.38, -0.209, 0.237),
  pose('Leary Avenue', 397.758, 21.316, -5840.779, -2.468, 0.176, 'Ballard'),
  pose('Majestic Bay', 410, terrainHeight(410, -5943) + 4.6, -5943, -2.61, 0.147, 'Ballard'),
  pose('Ballard Bell Tower', 310, terrainHeight(310, -5880) + 3.2, -5880, -2.951, 0.108, 'Ballard'),
  pose('Hotel Ballard', 344, terrainHeight(344, -5661) + 3.15, -5661, -1.333, 0.18, 'Ballard'),
  pose('Tractor Tavern', 361, terrainHeight(361, -5619) + 2.35, -5619, 1.249, 0.092, 'Ballard'),
  pose('Ballard Building', 373, terrainHeight(373, -5964) + 5.6, -5964, 2.56, 0.12, 'Ballard'),
]

export function startingView(name: string | null) {
  if (!name) return -1
  // Keep older bookmarks working after a map start is renamed or retired.
  name = name.toLowerCase()
  if (name === 'slate-apartments') name = 'interbay'
  if (name === 'street-cleanup') name = 'broad-street-bench'
  if (name === 'broad-street-pickup') name = 'broad-street-bus-stop'
  return viewpoints.findIndex((v) => v.name.toLowerCase().replaceAll(' ', '-') === name)
}

function approach(
  name: string,
  lat: number,
  lon: number,
  y: number,
  target: string,
  pitch: number,
) {
  const { x, z } = grid(lat, lon)
  const site = northSites.find((s) => s.name === target)!
  return pose(name, x, y, z, Math.atan2(x - site.x, site.z - z), pitch, site.name)
}
