import { cos30 } from './elevation.ts'

// Metres east and south of Seattle Center. The city grid is rotated, so a
// clamp directly in grid x/z cuts diagonally across the Ship Canal.
export const bounds = { west: -4480, east: 2260, north: -6710, south: 3900 }
// The northern export is narrower than the original central rectangle.
// Follow its eastern margin, flaring south along Lake Union.
const { west, east, north, south } = bounds
const eastBank = 1010,
  bend = -1240
const diagonal = eastBank - bend
export const perimeterPoints = [
  [west, north],
  [eastBank, north],
  [eastBank, bend],
  [east, east - diagonal],
  [east, south],
  [west, south],
]
export const mistDistance = 550
type Position = { x: number; z: number }
type Moving = Position & { vx: number; vz: number }
export function survey(p: Position) {
  return { east: cos30 * p.x + 0.5 * p.z, south: cos30 * p.z - 0.5 * p.x }
}

export function margin(p: Position) {
  const { east, south } = survey(p)
  const west = east - bounds.west,
    eastSide = bounds.east - east
  const north = south - bounds.north,
    southSide = bounds.south - south
  const corner = Math.max(eastBank - east, (diagonal - east + south) * Math.SQRT1_2)
  const distance = Math.min(west, eastSide, north, southSide, corner)
  const direction =
    distance === north
      ? 'south'
      : distance === southSide
        ? 'north'
        : distance === west
          ? 'east'
          : 'west'
  const t = Math.max(0, Math.min(1, 1 - distance / mistDistance))
  return { distance, direction, haze: t * t * (3 - 2 * t) }
}

// Limit only the component leaving the mapped area. A pilot may slide
// along the edge, climb, or turn back without a forced teleport.
function limit(left: number, dt: number) {
  return left < 0.015 ? 0 : left / Math.max(0.68, dt)
}
export function constrain(p: Moving, dt: number) {
  const { east, south } = survey(p)
  const u = cos30 * p.vx + 0.5 * p.vz,
    v = cos30 * p.vz - 0.5 * p.vx
  let e = Math.min(limit(bounds.east - east, dt), Math.max(-limit(east - bounds.west, dt), u))
  let s = Math.min(limit(bounds.south - south, dt), Math.max(-limit(south - bounds.north, dt), v))
  // Stay inside either the northern strip or the diagonal bank. Project
  // off the bank normal only, preserving motion parallel to the shore.
  const straight = eastBank - east
  const bank = (diagonal - east + south) * Math.SQRT1_2
  if (straight >= bank) e = Math.min(e, limit(straight, dt))
  else {
    const excess = Math.max(0, (e - s) * Math.SQRT1_2 - limit(bank, dt)) * Math.SQRT1_2
    e -= excess
    s += excess
  }
  if (e === u && s === v) return
  p.vx = cos30 * e - 0.5 * s
  p.vz = 0.5 * e + cos30 * s
}

export function districtName(p: Position, onLand: boolean) {
  const { east: e, south: s } = survey(p)
  if (!onLand) {
    if (s < -3900 && e < -4150) return 'Shilshole Bay'
    if (s < -3910 && e < -3050) return 'Ballard Locks'
    if (s < -3750 && e < -1320) return 'Salmon Bay'
    if (s < -5350 && e > 0) return 'Green Lake'
    if (s < -3350 && e < 520) return 'Ship Canal'
    if (e > -150 && s < 0) return 'Lake Union'
    if (s < -1800 && e < -2400) return 'Smith Cove'
    return 'Elliott Bay'
  }
  // Approximate the center of Salmon Bay, sloping up toward the locks.
  const channel = Math.max(-4980, -4250 + (e + 1760) * 0.52)
  if (e < -1200 && s < channel) return 'Ballard'
  if (e < -2800 && s < -1450) return 'Magnolia'
  if (s < -3890 && e > -1350) return e > 400 ? 'Wallingford' : 'Fremont'
  if (e < -1470 && s < -1020) return 'Interbay'
  if (s < -850 && e < 590) return 'Queen Anne'
  if (s < 400 && e > 620) return 'South Lake Union'
  if (s < 490) return 'Seattle Center'
  if (s > 2680) return 'SoDo'
  if (s > 2010 && e < 1490) return 'Pioneer Square'
  if (s > 2010 && e >= 1490) return 'Chinatown–International District'
  if (s > 1040 && s < 1470 && e > 410 && e < 760) return 'Pike Place Market'
  if (e < 460 && s < 1440) return 'Belltown'
  return 'Downtown'
}
