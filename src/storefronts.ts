import { nearby } from './streets.ts'
import { glassTile, icon, legend, linen, stripes, trim, type Swatch } from './storefrontAtlas.ts'
import { random, terrainHeight } from './world.ts'

type Batch = {
  positions: number[]
  colors: number[]
  uv: number[]
  faces: number[][]
}
type Tint = readonly [number, number, number]
const iron: Tint = [0.047, 0.054, 0.057],
  steel: Tint = [0.42, 0.44, 0.44],
  bronze: Tint = [0.28, 0.21, 0.13],
  white: Tint = [1, 1, 1]
const fabrics: Tint[] = [
  [0.067, 0.175, 0.137],
  [0.075, 0.105, 0.163],
  [0.54, 0.45, 0.27],
  [0.36, 0.071, 0.04],
  [0.15, 0.215, 0.24],
  [0.44, 0.18, 0.068],
]
// Give each use a coherent set of interiors: seating, stock, planting,
// or screened lobby. The timber entrance in door column 6 is houses only.
const seating = [0, 2, 5, 2, 4, 0, 2, 7]
const stock = [1, 7, 1, 5, 1, 4, 7, 1]
const planted = [4, 5, 7, 2, 4, 5, 7, 4]
const lobby = [7, 5, 4, 7, 5, 7, 2, 5]
const bar = [3, 2, 0, 3, 5, 2, 3, 0]
const cycles = [1, 7, 6, 5, 6, 1, 6, 7]
const displays = [
  seating,
  stock,
  planted,
  seating,
  bar,
  stock,
  planted,
  lobby,
  stock,
  planted,
  bar,
  cycles,
  lobby,
  lobby,
  lobby,
  lobby,
]
const corridors = new Set([
  'BALLARD AVE NW',
  'LEARY AVE NW',
  'NW VERNON PL',
  'NW MARKET ST',
  '22ND AVE NW',
  '15TH AVE W',
  '15TH AVE NW',
  '1ST AVE',
  '2ND AVE',
  '3RD AVE',
  '4TH AVE',
  '5TH AVE',
  '6TH AVE',
  'PIKE ST',
  'PINE ST',
  'WESTLAKE AVE',
  'WESTERN AVE',
  'BROAD ST',
  'DENNY WAY',
  '5TH AVE N',
  '4TH AVE N',
])

// A wall close to a street might face a courtyard, an alley, or the other
// building. Both probes must approach a mapped curb nearly perpendicularly.
export function streetFront(x: number, z: number, ux: number, uz: number, house = false) {
  const curb = nearby(x, z, 32).clearance
  if (curb < 0.24 || curb > (house ? 14 : 12)) return
  const step = nearby(x - uz * 5, z + ux * 5, 29)
  if (step.clearance > curb - 3.3 || !step.name) return
  return house || corridors.has(step.name) || (Math.abs(x) < 275 && Math.abs(z) < 310)
    ? curb
    : undefined
}

// One property may be many vertically stacked OSM parts with coincident
// walls. Reserve each physical span once, including partly overlapping parts
// whose bay spacing differs. The temporary index dies with the district's
// staging index array after upload. No persistent state is shared by cities.
type Front = { x: number; z: number; ux: number; uz: number; radius: number }
const occupied = new WeakMap<number[], Front[]>()
function reserve(indices: number[], x: number, z: number, ux: number, uz: number, radius: number) {
  let fronts = occupied.get(indices)
  if (!fronts) {
    fronts = []
    occupied.set(indices, fronts)
  }
  for (const f of fronts) {
    const dx = x - f.x,
      dz = z - f.z
    const extent = radius + f.radius
    if (Math.abs(dx) > extent + 2 || Math.abs(dz) > extent + 2) continue
    if (f.ux * ux + f.uz * uz < 0.96) continue
    if (Math.abs(dx * uz - dz * ux) < 1.75 && Math.abs(dx * ux + dz * uz) < extent) return false
  }
  fronts.push({ x, z, ux, uz, radius })
  return true
}

// Local right, up and outward form a right-handed frame for every front.
// Everything stays inside the owning building's damage and repair range.
export function storefronts(
  g: Batch,
  x: number,
  z: number,
  ux: number,
  uz: number,
  width: number,
  roof: number,
  seed: number,
  clearance: number,
  kind: 'store' | 'house' | 'arcade' | 'podium' = 'store',
) {
  const rand = random(seed ^ 0x7e2b843)
  const arcade = kind === 'arcade',
    covered = arcade || kind === 'podium',
    house = kind === 'house'
  // Crown, structure and shopfront groups have independent visibility ranges.
  const faces = g.faces[7]
  let units = house ? 1 : Math.max(1, Math.round(width / (covered ? 13 : 12 + rand() * 5)))
  const grade = (u: number, d = 0.4) => terrainHeight(x + ux * u - uz * d, z + uz * u + ux * d)
  // Fit narrower, independently leveled shop bays on sloping streets.
  if (!house && Math.abs(grade(-width / 2) - grade(width / 2)) > units * 0.75) {
    units = Math.max(units, Math.round(width / 7.8))
  }
  const span = width / units
  let ox = x,
    oz = z,
    ground = 0
  function vertex(
    u: number,
    y: number,
    d: number,
    tint: Tint,
    shade: number,
    s: number,
    t: number,
  ) {
    g.positions.push(ox + ux * u - uz * d, ground + y, oz + uz * u + ux * d)
    g.colors.push(tint[0] * shade, tint[1] * shade, tint[2] * shade)
    g.uv.push(s / 2048, 1 - t / 1024)
  }
  // Textured quadrilateral. The optional back depth allows a projecting
  // blade sign or sloping canvas instead of another plane parallel to a wall.
  function sheet(
    tile: Swatch,
    l: number,
    r: number,
    lo: number,
    hi: number,
    d: number,
    tone: Tint = white,
    shade = 1,
    rightDepth = d,
    topDepth = d,
  ) {
    const [s, t, w, h] = tile
    const i = g.positions.length / 3
    vertex(l, lo, d, tone, 1, s + 3, t + h - 3)
    vertex(r, lo, rightDepth, tone, 1, s + w - 3, t + h - 3)
    vertex(r, hi, topDepth + rightDepth - d, tone, shade, s + w - 3, t + 3)
    vertex(l, hi, topDepth, tone, shade, s + 3, t + 3)
    faces.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  // Eight shared vertices with flat normals. Omit the hidden back against
  // the wall. Darken the underside and inner reveal for contact occlusion.
  function frame(
    l: number,
    r: number,
    lo: number,
    hi: number,
    back: number,
    front: number,
    tint: Tint,
  ) {
    const i = g.positions.length / 3
    for (const d of [back, front]) {
      const ao = d === back ? 0.46 : 1
      vertex(l, lo, d, tint, ao * 0.72, 2016, 1000)
      vertex(r, lo, d, tint, ao * 0.72, 2016, 1000)
      vertex(r, hi, d, tint, ao, 2016, 1000)
      vertex(l, hi, d, tint, ao, 2016, 1000)
    }
    faces.push(i + 4, i + 5, i + 6, i + 4, i + 6, i + 7)
    faces.push(i, i + 1, i + 5, i, i + 5, i + 4)
    faces.push(i + 3, i + 7, i + 6, i + 3, i + 6, i + 2)
    faces.push(i, i + 4, i + 7, i, i + 7, i + 3)
    faces.push(i + 1, i + 2, i + 6, i + 1, i + 6, i + 5)
  }
  const first = faces.length
  let sign = Math.floor(rand() * 14)
  const center = Math.floor(units / 2)
  for (let unit = 0; unit < units; unit++) {
    // Step long terraces with the terrain instead of sinking the doors at
    // one end or letting them float on a steep cross street.
    const dx = (unit + 0.5) * span - width / 2
    ox = x + ux * dx
    oz = z + uz * dx
    ground = grade(dx) + 0.09
    const headroom = roof - ground
    if (house) {
      if (headroom > 2.44) {
        // The atlas carries the jambs and trim for the small houses.
        sheet(glassTile(6, true), -0.66, 0.66, -0.1, 2.36, 0.062, rand() < 0.5 ? steel : white)
      }
      break
    }
    if (headroom < 3.24) continue
    if (covered && unit === center) sign = arcade ? 15 : 14
    const bay = span / 2 - 0.13
    const top = Math.min(headroom - 0.21, covered ? 3.51 : 3.48 + rand() * 0.44)
    const ceiling = Math.min(top - 0.64, 2.95)
    const metal = rand() < 0.26 ? bronze : rand() < 0.5 ? steel : iron
    const stockroom = displays[sign]
    const display = stockroom === lobby ? 7 : stockroom[Math.floor(rand() * 2)]
    const door = arcade ? 1.21 : 1
    const doorDepth = arcade ? 0.41 : covered ? 0.29 : 0.2
    const depth = arcade ? 0.53 : covered ? 0.42 : 0.37
    const ledge = depth + 0.1
    const awning = !covered && clearance >= 1.7 && top > 3.32 && rand() < 0.68
    const curb = grade(dx - bay),
      far = grade(dx + bay)
    const bottom = Math.min(-0.42, Math.min(curb, far) - ground - 0.18)
    const rise = Math.max(curb, far) - ground
    // Overpasses and retaining walls can be level along the building but
    // have a large drop between the entrance and the public right of way.
    const threshold = ground - 0.09
    if (
      Math.abs(curb - threshold) > 0.43 ||
      Math.abs(far - threshold) > 0.43 ||
      Math.abs(grade(dx, 2.5) - threshold) > 0.39 ||
      Math.abs(grade(dx, Math.min(5, clearance)) - threshold) > 0.68 ||
      !reserve(faces, ox, oz, ux, uz, bay)
    )
      continue
    const sloping = awning && rand() < 0.57
    const cloth = fabrics[sign % fabrics.length]
    const fascia = sign >= 14 ? iron : cloth
    // Recessed pair of doors with visible side reveals, a threshold and
    // physically separate, brushed metal pulls clear of the frame.
    sheet(glassTile(display, true), -door, door, 0.035, ceiling, doorDepth, white, 0.55)
    frame(-door, door, bottom, 0.048, 0.02, ledge + 0.08, steel)
    for (const side of [-1, 1]) {
      const joint = side * (door + 0.046)
      frame(joint - 0.052, joint + 0.052, -0.07, ceiling, doorDepth - 0.012, ledge, metal)
      const end = side * (bay - 0.057)
      frame(end - 0.056, end + 0.056, bottom, top, 0.01, ledge, metal)
      if (covered || awning) {
        const pull = side * door * 0.156
        frame(pull - 0.016, pull + 0.016, 0.98, 1.46, doorDepth - 0.005, doorDepth + 0.075, steel)
      }
      // Subdivide glazing independently of the door. Avoid stretching one
      // display across a whole block or repeating every shop identically.
      const l = side < 0 ? -bay + 0.101 : door + 0.084
      const r = side < 0 ? -door - 0.084 : bay - 0.101
      const n = Math.max(1, Math.round((r - l) / 1.95))
      const step = (r - l) / n
      const sill = Math.max(0.32, (side < 0 ? curb : far) - ground + 0.14)
      frame(l, r, bottom, sill, 0.01, depth + 0.053, iron)
      for (let k = 0; k < n; k++) {
        const u = l + k * step
        sheet(
          glassTile(stockroom[(k + (side < 0 ? 0 : n)) % stockroom.length]),
          u,
          u + step,
          sill,
          ceiling,
          depth,
          white,
          awning ? 0.44 : 0.73,
        )
        if (k) sheet(trim, u - 0.036, u + 0.036, sill, ceiling, depth + 0.043, metal, 0.68)
      }
    }
    frame(-bay, bay, ceiling, top, 0.01, ledge - 0.015, fascia)
    const half = Math.min(bay - 0.14, (top - ceiling - 0.09) * 3)
    sheet(legend(sign), -half, half, ceiling + 0.04, top - 0.05, ledge)
    if (awning && ceiling - rise > 2.46) {
      const front = Math.min(clearance - 0.17, 1.35 + rand() * 0.67)
      const h = ceiling - (sloping ? 0.31 : 0.015)
      const w = sloping ? bay - 0.15 : Math.min(bay, 1.9 + rand() * 1.6)
      if (sloping) {
        const fabric = rand() < 0.42 ? stripes : linen
        sheet(fabric, -w, w, h, ceiling, front, cloth, 1, front, depth)
        sheet(fabric, w, -w, h, ceiling, front, cloth, 0.36, front, depth)
        sheet(fabric, -w, w, h - 0.14, h, front, cloth)
      } else {
        frame(-w, w, h - 0.135, h, depth, front, metal)
      }
    } else if (!covered && bay > 3.5 && clearance > 1.64 && top - rise > 2.94) {
      const u = 0.7 - bay
      frame(u - 0.044, u + 0.044, top - 0.12, top - 0.055, ledge - 0.03, 1.5, metal)
      frame(u - 0.041, u + 0.041, top - 0.89, top - 0.12, 0.62, 1.46, iron)
      sheet(icon(sign), u + 0.05, u + 0.05, top - 0.85, top - 0.15, 1.43, white, 1, 0.65)
      sheet(icon(sign), u - 0.05, u - 0.05, top - 0.85, top - 0.15, 0.65, white, 1, 1.43)
    }
    sign = (sign + 1 + Math.floor(rand() * 13)) % 14
  }
  return first !== faces.length
}
