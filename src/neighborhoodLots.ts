import { nearby } from './streets.ts'

// The two northern records survive a local replacement of the core. The
// Uptown lot belongs to the bundled core only. Index plus coordinate and
// ring checks prevent mapping custom facades onto unrelated records.
export const neighborhoodLots = [
  {
    name: 'The Pioneer Collective',
    landmark: true,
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
    landmark: false,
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
    landmark: true,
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

// All five Aquarium volumes still have their own damage identifiers.
// Source geometry for the two habitat sheds overlaps the pier. Check the
// complete set before following any of the shared ring indices.
const piers = [
  { row: 234, vertices: 4, lat: 47.607508, lon: -122.342366 },
  { row: 235, vertices: 38, lat: 47.607758, lon: -122.343423 },
  { row: 2126, vertices: 13, lat: 47.607729, lon: -122.343541 },
  { row: 2127, vertices: 20, lat: 47.607867, lon: -122.343648 },
  { row: 2435, vertices: 13, lat: 47.608304, lon: -122.343128 },
]
export function waterfrontLots(core: [number, number[][]][]) {
  const out = new Map<number, { row: number; height?: number }>()
  if (
    piers.every(({ row, vertices, lat, lon }) => {
      const ring = core[row]?.[1]
      return ring?.length === vertices && ring[0][0] === lat && ring[0][1] === lon
    })
  )
    for (const { row } of piers) out.set(row, { row })
  // The service roof shared a source height with the shed. The Ocean
  // Pavilion's construction outline predates its finished timber crown.
  if (out.size) {
    out.set(2126, { row: 2126, height: 6.2 })
    out.set(2435, { row: 2435, height: 15.24 })
  }
  const grain = core[4500]?.[1]
  if (grain?.length === 9 && grain[0][0] === 47.62569 && grain[0][1] === -122.370679)
    out.set(4500, { row: 4500, height: 39.624 })
  return out
}
