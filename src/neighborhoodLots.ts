import { nearby } from './streets.ts'

// The two northern records survive a local replacement of the core. The
// Uptown lot belongs to the bundled core only. Index plus coordinate and
// ring checks prevent mapping custom facades onto unrelated records.
export const neighborhoodLots = [
  {
    name: 'The Pioneer Collective',
    north: true,
    row: 1987,
    anchor: [47.665796, -122.373839],
    vertices: 4,
    x: 915.349,
    z: -5302.487,
    h: 17,
    style: 0,
  },
  {
    name: 'Slate Apartments',
    north: true,
    row: 12560,
    anchor: [47.648047, -122.378109],
    vertices: 19,
    x: -354.182,
    z: -3713.263,
    h: 21.4,
    style: 1,
  },
  {
    name: 'SIFF Cinema Uptown',
    north: false,
    row: 3165,
    anchor: [47.623814, -122.357107],
    vertices: 27,
    x: -331.189,
    z: -598.182,
    h: 9.2,
    style: 2,
  },
] as const

export function neighborhoodLot(north: boolean, row: number, polygon: number[][]) {
  if (row !== 1987 && row !== 12560 && row !== 3165) return
  return neighborhoodLots.find(
    (site) =>
      site.north === north &&
      site.row === row &&
      polygon.length === site.vertices &&
      polygon[0][0] === site.anchor[0] &&
      polygon[0][1] === site.anchor[1],
  )
}

// Constrain the shop treatment to the blocks around the commercial
// centers. The per-wall check still rejects alleys and rear courtyards.
export function shopBlock(x: number, z: number, lat: number, lon: number, house: boolean) {
  const avenue = lat > 47.63218 && lat < 47.6405 && lon > -122.3598 && lon < -122.3547
  const uptown = lat > 47.621 && lat < 47.62587 && lon > -122.3606 && lon < -122.355
  const brewery = lat > 47.6644 && lat < 47.6672 && lon > -122.3748 && lon < -122.3715
  const dravus = lat > 47.6471 && lat < 47.6491 && lon > -122.3808 && lon < -122.377
  if (!(avenue || uptown || brewery || dravus) || house) return false
  const street = nearby(x, z, 42).name
  if (avenue || uptown)
    return (
      street === 'QUEEN ANNE AVE N' ||
      (uptown && (street === 'W MERCER ST' || street === 'MERCER ST' || street === 'W ROY ST')) ||
      (avenue && (street === 'W GALER ST' || street === 'W MCGRAW ST'))
    )
  if (brewery) return street === '14TH AVE NW' || street === 'NW 51ST ST'
  return street === 'W DRAVUS ST'
}
