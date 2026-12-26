import { pikeVendors } from './pikeVendors.ts'
import { pikeNeon } from './pikeNeon.ts'
import { marketBatch, type Front } from './pikeFacade.ts'
import { arcades, farmers, planters, upper } from './pikeShops.ts'
import type { Passage } from './passages.ts'
import type { RoofBatch } from './roofBrick.ts'
import type { RoofFixture } from './roofscape.ts'
import type { Point } from './world.ts'

// These historic outlines share edges. Keep the core IDs so destruction and
// repair stay local, and guard the whole group against replacement layers.
// The heights are relative to each center datum. Two overhead canopies
// share the street clearance correction on the original Seattle layer.
const parcels = [
  { row: 237, n: 48, lat: 47.608648, lon: -122.340714, height: 6.03 },
  { row: 240, n: 6, lat: 47.608937, lon: -122.341534, height: 11.61 },
  { row: 243, n: 9, lat: 47.609653, lon: -122.341588, height: 3.6 },
  { row: 2443, n: 14, lat: 47.61, lon: -122.342071, height: 9.8 },
  { row: 4851, n: 4, lat: 47.610073, lon: -122.342763, height: 2.97 },
  { row: 296, n: 21, lat: 47.609704, lon: -122.34102, height: 5.31 },
  { row: 2439, n: 7, lat: 47.609237, lon: -122.341138, height: 10.12 },
  { row: 5186, n: 4, lat: 47.608532, lon: -122.340472, height: 12.37 },
]
export function pikeLots(core: [number, number[][]][]) {
  const out = new Map<number, { row: number; height: number }>()
  if (
    parcels.every(({ row, n, lat, lon }) => {
      const ring = core[row]?.[1]
      return ring?.length === n && ring[0][0] === lat && ring[0][1] === lon
    })
  )
    for (const parcel of parcels) out.set(parcel.row, parcel)
  return out
}

export function pikePlace(
  g: RoofBatch,
  row: number,
  ring: Point[],
  base: number,
  h: number,
  bottom: number,
  opening: Passage | undefined,
  fixtures: RoofFixture[],
) {
  const { wall, shell } = marketBatch(g, fixtures)
  const top = base + h
  const slate = 0x394e4b,
    cream = 0xebdabe,
    terra = 0x923524
  const sides = shell(
    ring,
    opening?.underside ?? bottom,
    top,
    0x898985,
    opening ? 0xd4c6af : 0xd2b590,
  )
  if (row === 243 || row === 2443 || row === 4851) {
    pikeVendors(row, sides, top)
    return
  }
  const trim = (f: Front) => {
    f.face(0, f.w, top - 0.442, top - 0.365, 0.036, slate)
    f.face(0, f.w, top - 0.116, top - 0.039, 0.042, 0xfff2ce)
    f.face(0, f.w, top - 0.045, top + 0.035, 0.055, slate)
    for (let x = 0.63; x < f.w; x += 1.48)
      f.face(x - 0.065, x + 0.065, top - 0.296, top - 0.166, 0.054, 0x484335)
  }
  const caps = (side: Front, n: number, depth: number) => {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) * side.w) / n
      side.box(x - 1.09, x + 1.09, top, top + 0.74, depth - 1.22, depth, 0x798080, true)
      side.face(x - 0.92, x + 0.92, top + 0.16, top + 0.64, depth + 0.015, slate)
      for (let v = 0.18; v < 0.66; v += 0.15)
        side.face(x - 0.92, x + 0.92, top + v, top + v + 0.046, depth + 0.038, 0x8d9084)
    }
  }
  if (row === 237 && opening) {
    // The steel frame faces along Pike Street. Its surveyed plane is set
    // back from the cantilever, above the low strip between the blocks.
    pikeNeon(wall({ x: -102.64, z: 1475.75 }, { x: -102.6684, z: 1474.75 }), top)
    const supports = opening.supports[0]
    for (const i of [4, 6, 8, 9, 11, 16]) trim(sides[i])
    for (const i of [6, 8, 9]) planters(sides[i], 0.22, sides[i].w - 0.24, top, -0.11)
    const walk = sides[11]
    planters(walk, 0.5, walk.w - 1, top, -0.1)
    for (let x = 0.4; x < walk.w; x += 0.51) {
      walk.face(x, x + 0.052, top - 0.39, top - 0.317, 0.078, 0xffe6bb, 6)
      walk.face(x, x + 0.052, top - 0.155, top - 0.097, 0.078, 0xffe6bb, 6)
    }
    // A narrow covered walkway follows the southern edge of Pike Street.
    for (let x = 1.28; x < walk.w; x += 5.72) {
      walk.box(x - 0.075, x + 0.075, top - 8.7, top - 0.39, -0.49, -0.31, slate)
      walk.box(x - 0.24, x + 0.24, top - 0.76, top - 0.48, -0.54, -0.24, 0x728c7c)
      walk.box(x - 0.032, x + 0.032, top - 0.41, top, -4, 0.042, slate)
    }
    const entry = (i: number) => wall(supports[i], supports[i + 1])
    arcades(entry(25), opening.underside, 0.114, 2, { 0: "DON & JOE'S MEATS" })
    arcades(entry(27), opening.underside, 0.114, 9, { 2: 'PIKE PLACE FISH MARKET' })
    arcades(entry(29), opening.underside, 0.114, 11, { 0: 'PURE FOOD FISH', 4: "LOWELL'S" })
    arcades(entry(31), opening.underside, 0.114, 7, {})
    // Western Avenue lies a full market block below the arcade floor.
    for (const i of [2, 4, 11, 13, 14, 15, 23]) {
      const f = wall(supports[i], supports[i + 1])
      upper(f, opening.underside, i === 23 ? 4 : 7, 3.39, slate, 0.055)
      if (i !== 23) arcades(f, opening.underside - 18.8, 0.128, Math.ceil(f.w / 4.6))
    }
    // LaSalle Hotel, the projecting window bays and the double-faced
    // black blade at the Pike Street corner.
    const hotel = wall({ x: -93.13, z: 1484.48 }, { x: -115.9, z: 1485.31 })
    const east = wall(hotel.at(0, -18.9), hotel.at(0, 0))
    const west = wall(hotel.at(hotel.w, 0), hotel.at(hotel.w, -18.9))
    const back = wall(hotel.at(hotel.w, -18.9), hotel.at(0, -18.9))
    hotel.box(0, hotel.w, top, 49.92, -18.9, 0, 0xdbc8aa, true)
    for (const face of [hotel, east, west, back]) upper(face, 49.92, 3, 3.87, 0x747963)
    hotel.box(0.47, hotel.w - 0.47, 49.92, 50.05, -18.43, -0.47, 0x978979)
    hotel.box(18, 21.45, 50.05, 53.1, -15, -8.06, 0xb6a490, true)
    hotel.box(17.89, 21.56, 53.1, 53.46, -15.15, -7.89, slate)
    for (const x of [1.92, 9.52, 17.1]) {
      for (const s of [-1, 1])
        hotel.box(x + 1.1 * s - 0.055, x + 1.1 * s + 0.055, top, 49.72, 0.03, 0.295, 0x7d8b79)
      for (const y of [44.36, 46.98]) {
        hotel.face(x - 1.04, x + 1.04, y - 0.41, y + 0.33, 0.143, terra)
        hotel.face(x - 0.96, x + 0.96, y - 0.343, y + 0.255, 0.154, cream)
        hotel.face(x - 0.76, x + 0.76, y - 0.245, y + 0.164, 0.169, terra)
      }
    }
    for (const f of [hotel, east]) {
      const u = f === hotel ? 0.46 : f.w - 0.46
      f.box(u - 0.426, u + 0.426, top + 0.18, 49.27, 0.25, 0.492, 0x211b22)
      const name = 'LASALLE HOTEL'
      for (let i = 0; i < name.length; i++)
        f.label(name[i], u, 48.939 - i * 0.527, 0.522, 0.553, 0.412)
    }
    // The north block behind Flower Row. Its rising silhouette follows
    // the shared western wall and the jog where the sign platform starts.
    const annex = [
      { x: -105.9, z: 1447.56 },
      { x: -135.88, z: 1447.78 },
      { x: -135.42, z: 1465.88 },
      { x: -100.29, z: 1465.72 },
    ]
    const upperBlock = shell(annex, top, 46.43, 0x938e85, 0xdbc7a2)
    fixtures.push({ ring: annex, base: top, h: 46.43 - top })
    upperBlock.forEach((f, i) => upper(f, 46.43, 1, i === 1 ? 3.21 : 3.77, terra))
    const ridge = upperBlock[2]
    ridge.box(10, 17, 46.43, 50.41, -4.95, -0.86, 0xbfb8a9, true)
    ridge.box(9.83, 17.17, 50.4, 50.68, -5.23, -0.7, slate)
    ridge.box(17.9, 25.4, 46.43, 48.19, -16.9, -14.01, 0xa7a89a, true)
  } else if (row === 240) {
    upper(sides[0], top, 5, 3.48, slate)
    upper(sides[4], top, 5, 3.48, slate)
    arcades(sides[4], top - 13, 0.09, 9)
    // Raised roof above the western strip of the old arcade.
    const f = sides[4]
    f.box(0.87, f.w - 1, top, 43.42, -6.73, -0.27, 0x687571, true)
    for (let u = 1.46; u < f.w - 2.1; u += 1.57)
      f.face(u, u + 1.26, 41.16, 42.92, -0.216, 0x73959d, 0, [0.19, 1.1, 1.33, 3])
    f.box(0.58, f.w - 0.77, 43.42, 43.68, -6.96, 0.01, 0xa29c8d)
  } else if (row === 296 && opening) {
    // Face the south entry toward First Avenue. The green posts are
    // pulled just inside the curb to keep the travel lanes open.
    const sign = wall({ x: -79.23, z: 1468.14 }, { x: -82.02, z: 1458.09 })
    farmers(sign, 41.86)
    for (const i of [1, 2, 5, 8, 9]) trim(sides[i])
    for (const i of [2, 5, 8]) planters(sides[i], 0.2, sides[i].w - 0.22, top, -0.15)
    const support = opening.supports[0]
    const entry = (i: number) => wall(support[i], support[i + 1])
    arcades(entry(9), opening.underside, 0.063, 6, { 1: 'ORIENTAL MART', 5: 'ADITI CHAI' })
    arcades(entry(12), opening.underside, 0.063, 6, { 3: 'LEFT BANK BOOKS' })
    arcades(entry(15), opening.underside, 0.063, 7, {
      0: 'PIKE PLACE FLOWERS',
      2: 'THE CRUMPET SHOP',
    })
    arcades(entry(16), opening.underside, 0.063, 17)
  } else if (row === 2439) {
    for (const i of [1, 2, 3, 4, 6]) upper(sides[i], top, 2, 4.14, terra)
    const f = sides[3]
    f.box(0.6, 14.76, top + 0.09, top + 1.61, -0.31, -0.04, 0x3b685b, true)
    f.label('M E E T   T H E   P R O D U C E R', 7.67, top + 0.842, -0.022, 13.41, 0.955)
    sides[1].box(0.5, 36, top, 50.71, -10.3, -0.51, 0xc9ac85, true)
    caps(sides[3], 3, -6.4)
    arcades(sides[6], top - 5.9, 0.1, 7, {
      3: 'MARKET DINER',
      5: "JACK'S FISH SPOT",
      6: 'THREE GIRLS BAKERY',
    })
    sides[4].label('STORYVILLE COFFEE', 10.4, top - 0.59, 0.07, 5.44, 0.305)
  } else if (row === 5186) {
    for (const i of [0, 1, 3]) {
      upper(sides[i], top, i === 3 ? 4 : 2, 4.1, slate)
      arcades(
        sides[i],
        top - 5.94,
        0.06,
        9,
        i === 0
          ? { 0: 'DeLaurenti', 4: 'SAFFRON SPICE' }
          : i === 1
            ? { 2: 'BOTTEGA ITALIANA', 5: 'LA VACA', 8: 'DeLaurenti' }
            : undefined,
      )
    }
    const f = sides[0]
    f.box(0, f.w, 39.61, 40.03, -0.08, 2.26, slate)
    f.face(0, f.w, 39.69, 39.93, 2.28, cream)
    for (let u = 0.18; u < f.w; u += 0.31) f.face(u, u + 0.037, 39.566, 39.66, 2.29, 0xffcd82, 6)
    f.box(9.39, 23.35, top, 48.37, -26, -8.14, 0xa69d8b, true)
    f.box(9.14, 23.59, 48.37, 48.74, -26.28, -7.88, 0x797e7e)
    caps(sides[1], 4, -4.17)
  }
}
