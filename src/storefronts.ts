import { ballardShopName } from './ballardHistoricSigns.ts'
import { shopForBay } from './businesses.ts'
import { nearby } from './streets.ts'
import { ballardBays, type ShopWall } from './shopBays.ts'
import {
  aggregate,
  glassTile,
  glyph,
  icon,
  kickPlate,
  lantern,
  legend,
  linen,
  stripes,
  trim,
  vent,
  type Swatch,
} from './storefrontAtlas.ts'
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
  sandstone: Tint = [0.56, 0.415, 0.285],
  limestone: Tint = [0.55, 0.505, 0.425],
  granite: Tint = [0.205, 0.219, 0.21],
  copper: Tint = [0.4, 0.186, 0.079],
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
const seating = [0, 2, 7, 0, 5, 2, 1, 7]
const stock = [1, 7, 1, 5, 1, 2, 7, 5]
const planted = [4, 7, 2, 1, 5, 4, 2, 7]
const lobby = [7, 1, 5, 2, 7, 1, 0, 5]
const gallery = [5, 7, 1, 2, 7, 5, 0, 1]
const market = [1, 7, 4, 1, 0, 7, 1, 4]
const bar = [3, 2, 0, 3, 5, 2, 3, 0]
const cycles = [1, 7, 6, 5, 6, 1, 6, 7]
const displays = [
  seating,
  stock,
  planted,
  seating,
  bar,
  market,
  gallery,
  lobby,
  stock,
  gallery,
  bar,
  cycles,
  gallery,
  lobby,
  lobby,
  lobby,
]
// Vary the crop of the back wall within each display. A reception desk,
// banquette or sofa can face the street without its corner plant filling
// every pane. Keep vertical bounds fixed to align the transoms, and keep
// both u coordinates inside the same tile for light spill and parallax.
function displayTile(room: number, variant: number): Swatch {
  const tile = glassTile(room)
  if ((variant & 3) === 0) return tile
  const [u, v, w, h] = tile
  if (room === 5) return [u + 8, v, w - 84, h]
  if (room === 7 || room === 2) return [u + 67, v, w - 67, h]
  return tile
}

const corridors = new Set([
  'QUEEN ANNE AVE N',
  'W GALER ST',
  'W MCGRAW ST',
  'W MERCER ST',
  'MERCER ST',
  'W ROY ST',
  '14TH AVE NW',
  'NW 51ST ST',
  'W DRAVUS ST',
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
  // The centre of an alley can be less than five metres from the door.
  // Shorten the probe so it doesn't cross the centreline and reject the wall.
  const probe = Math.min(5, curb + 2)
  const step = nearby(x - uz * probe, z + ux * probe, 29)
  if (step.clearance > curb - 0.66 * probe || !step.name) return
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
  wall?: ShopWall,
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
  const plan = wall?.sections && ballardBays(wall.sections, width)
  if (plan) units = plan.length
  else if (wall?.tenants)
    units = Math.max(units, Math.min(wall.tenants.length, Math.floor(width / 6.8)))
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
    brick?: Tint,
  ) {
    const i = g.positions.length / 3
    for (const d of [back, front]) {
      const ao = d === back ? 0.46 : 1
      vertex(l, lo, d, tint, ao * 0.72, 2016, 1000)
      vertex(r, lo, d, tint, ao * 0.72, 2016, 1000)
      vertex(r, hi, d, tint, ao, 2016, 1000)
      vertex(l, hi, d, tint, ao, 2016, 1000)
    }
    if (brick) {
      // A separate hard edge lets these faces sample the same photographed
      // brick and mortar normal as the wall above. Stay on a solid jamb
      // between aperture masks in the existing six-bay facade material.
      const j = i + 8
      const u = 16 / 6 - (r - l) / 2
      for (const v of [lo, hi]) {
        for (const h of [l, r]) {
          const ao = v === hi ? 0.91 : 0.57
          g.positions.push(ox + ux * h - uz * front, ground + v, oz + uz * h + ux * front)
          g.colors.push(ao * brick[0], ao * brick[1], ao * brick[2])
          g.uv.push(u + h - l, 4 + v)
        }
      }
      g.faces[3].push(j, j + 1, j + 3, j, j + 3, j + 2)
    } else faces.push(i + 4, i + 5, i + 6, i + 4, i + 6, i + 7)
    faces.push(i, i + 1, i + 5, i, i + 5, i + 4)
    faces.push(i + 3, i + 7, i + 6, i + 3, i + 6, i + 2)
    faces.push(i, i + 4, i + 7, i, i + 7, i + 3)
    faces.push(i + 1, i + 2, i + 6, i + 1, i + 6, i + 5)
  }
  // A rolled sill or drip edge only exposes the nose and the upper face.
  // Share the two corners that run along its highlighted arris.
  function lip(
    l: number,
    r: number,
    y: number,
    h: number,
    back: number,
    front: number,
    tint: Tint,
  ) {
    const i = g.positions.length / 3
    for (const u of [l, r]) vertex(u, y - h, front, tint, 0.44, 2016, 1000)
    for (const u of [l, r]) vertex(u, y, front, tint, 1, 2016, 1000)
    for (const u of [l, r]) vertex(u, y, back, tint, 0.6, 2016, 1000)
    faces.push(i, i + 1, i + 3, i, i + 3, i + 2)
    faces.push(i + 2, i + 3, i + 5, i + 2, i + 5, i + 4)
  }
  const first = faces.length
  let sign = Math.floor(rand() * 14)
  const center = Math.floor(units / 2)
  for (let unit = 0; unit < units; unit++) {
    // Step long terraces with the terrain instead of sinking the doors at
    // one end or letting them float on a steep cross street.
    const lot = plan?.[unit]
    const skin = lot?.wall ?? wall
    const span = lot?.width ?? width / units
    const dx = lot?.center ?? (unit + 0.5) * span - width / 2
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
    const pyle = lot?.property === 'pyle'
    const vik = lot?.property === 'vik'
    const hopkins = lot?.property === 'hopkins'
    const masonry = skin?.style === 3
    const bay = span / 2 - (lot ? 0.014 : 0.065)
    const top = Math.min(
      headroom - 0.21,
      covered ? 3.51 : vik ? 3.92 : hopkins ? 3.66 : 3.48 + rand() * 0.44,
    )
    const ceiling = Math.min(top - 0.64, 2.95)
    const metal = vik
      ? copper
      : hopkins
        ? steel
        : rand() < 0.26
          ? bronze
          : rand() < 0.5
            ? steel
            : iron
    const tenant = !lot && wall?.tenants ? shopForBay(wall.tenants, dx, span) : undefined
    const label = (lot && !lot.entry ? ballardShopName(dx, width) : tenant?.name)?.toUpperCase()
    if (tenant) sign = tenant.style
    const stockroom = displays[sign]
    // The optical shop, gallery and tower lobbies retain a reception desk.
    const display = sign === 7 || sign >= 12 ? 7 : stockroom[Math.floor(rand() * 2)]
    const door = arcade ? 1.21 : masonry || vik ? 0.91 : 1
    const doorDepth = arcade ? 0.28 : covered ? 0.19 : pyle ? 0.065 : masonry ? 0.076 : 0.094
    const depth = arcade ? 0.53 : covered ? 0.42 : pyle ? 0.6 : masonry ? 0.425 : 0.37
    const ledge = depth + 0.1
    const awning = !covered && !pyle && clearance >= 1.7 && top > 3.32 && (vik || rand() < 0.68)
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
    if (lot?.entry) {
      // Secondary access to the stairs or the side passage. These are
      // independent thresholds, with no sign board, display or canvas.
      const apartment = lot.entry === 'apartment'
      const opening = apartment ? 0.72 : 0.56
      const lintel = apartment ? 2.82 : 2.66
      const stone = apartment ? limestone : granite
      sheet(glassTile(7, true), -opening, opening, 0, lintel, doorDepth, steel, 0.46)
      frame(-opening, opening, bottom, 0.047, 0.01, ledge + 0.065, stone)
      frame(-bay, bay, lintel, top, 0.015, ledge, stone)
      for (const side of [-1, 1]) {
        const l = side < 0 ? -bay : opening
        const r = side < 0 ? -opening : bay
        frame(l, r, bottom, lintel, 0.015, ledge, stone)
        if (apartment) {
          // Alternating blocks flank the Vik stair door.
          for (let row = 0; row < 8; row++) {
            const y = row * 0.35
            const outer = side * (bay + (row % 2 ? 0.084 : 0.018))
            frame(
              Math.min(l, outer),
              Math.max(r, outer),
              y,
              y + 0.334,
              ledge - 0.018,
              ledge + 0.064,
              limestone,
            )
          }
        }
      }
      lip(-bay, bay, lintel + 0.082, 0.128, ledge - 0.02, ledge + 0.13, limestone)
      if (apartment) {
        frame(-0.17, 0.17, lintel - 0.076, top - 0.21, ledge, ledge + 0.17, sandstone)
      } else {
        for (let j = -2; j <= 2; j++)
          sheet(trim, j * 0.18 - 0.013, j * 0.18 + 0.013, 2.15, lintel, doorDepth + 0.035, iron)
      }
      continue
    }
    const sloping = awning && !vik && rand() < 0.57
    const cloth = fabrics[sign % fabrics.length]
    const fascia = sign >= 14 || vik ? iron : pyle || hopkins ? bronze : cloth
    const sillStone = hopkins ? sandstone : masonry || vik ? limestone : granite
    const pier = covered ? 0.12 : masonry ? 0.375 : skin?.style === 2 ? 0.31 : 0.186
    const brick = masonry ? skin?.tint : undefined
    const pierColor: Tint = brick
      ? [brick[0] * 0.18, brick[1] * 0.105, brick[2] * 0.086]
      : vik || skin?.style === 2
        ? limestone
        : metal
    // At level sites, break up the run of perfectly symmetrical shop
    // fronts. Moving a doorway uphill would bury the entrance threshold.
    const shift =
      !covered && !lot && span > 9 && Math.abs(curb - far) < 0.16
        ? ((sign % 3) - 1) * Math.min(1.93, (span - 7) * 0.4)
        : 0
    const left = shift - door
    const right = shift + door
    // Recessed pair of doors with visible side reveals, a threshold and
    // physically separate, brushed metal pulls clear of the frame.
    sheet(glassTile(display, true), left, right, 0.035, ceiling, doorDepth, white, 0.55)
    frame(left, right, bottom, 0.048, 0.02, ledge + 0.08, sillStone)
    if (pyle) {
      // Inset tile borders on the deep vestibule landing.
      for (const d of [0.19, 0.61])
        sheet(trim, left, right, 0.053, 0.053, d + 0.052, iron, 1, d + 0.052, d)
    }
    const transom = ceiling - 0.47
    lip(left, right, transom, 0.074, doorDepth, doorDepth + 0.083, metal)
    // The vestibule ceiling returns to the door plane. Keep every raised
    // edge clear of the panes and under the sill of the next storey.
    frame(left, right, ceiling - 0.078, ceiling, doorDepth - 0.012, ledge, iron)
    frame(shift - 0.032, shift + 0.032, 0.045, transom, doorDepth - 0.01, doorDepth + 0.043, metal)
    lip(left, right, 0.073, 0.035, doorDepth, ledge + 0.09, steel)
    const lamp = !lot && (covered || masonry || (seed + unit) % 3 !== 0)
    const baseTone = vik ? bronze : sillStone
    let pane = 0
    for (const side of [-1, 1]) {
      const joint = shift + side * (door + 0.046)
      frame(joint - 0.052, joint + 0.052, -0.07, ceiling, doorDepth - 0.012, ledge, metal)
      const outer = side < 0 ? -bay : bay - pier
      frame(outer, outer + pier, bottom, top, 0.01, ledge + 0.031, pierColor, brick)
      if (masonry || vik) {
        frame(
          outer - 0.012,
          outer + pier + 0.012,
          bottom,
          0.43,
          ledge - 0.018,
          ledge + 0.071,
          sillStone,
        )
        lip(
          outer - 0.012,
          outer + pier + 0.012,
          ceiling + 0.064,
          0.128,
          ledge,
          ledge + 0.095,
          sillStone,
        )
      }
      const pull = shift + side * door * 0.156
      frame(pull - 0.018, pull + 0.018, 0.98, 1.46, doorDepth - 0.005, doorDepth + 0.084, steel)
      const leaf = shift + side * door * 0.5
      sheet(
        kickPlate,
        leaf - door * 0.425,
        leaf + door * 0.425,
        0.09,
        0.294,
        doorDepth + 0.014,
        metal,
      )
      if (lamp) {
        // Ribbed glass set into a bronze wall light. Reuse the illuminated
        // sign atlas, so a pair of lights adds no shadow maps or draw calls.
        const lightY = transom - 0.55
        frame(
          joint - 0.093,
          joint + 0.093,
          lightY - 0.212,
          lightY + 0.212,
          ledge - 0.024,
          ledge + 0.131,
          iron,
        )
        sheet(lantern, joint - 0.068, joint + 0.068, lightY - 0.169, lightY + 0.169, ledge + 0.136)
        lip(joint - 0.118, joint + 0.118, lightY + 0.228, 0.056, ledge, ledge + 0.171, bronze)
        for (const s of [-1, 1]) {
          const u = joint + s * 0.098
          sheet(
            lantern,
            u,
            u,
            lightY - 0.168,
            lightY + 0.168,
            ledge + 0.076 + s * 0.048,
            white,
            1,
            ledge + 0.076 - s * 0.048,
          )
        }
      }
      // Subdivide glazing independently of the door. Avoid stretching one
      // display across a whole block or repeating every shop identically.
      const l = side < 0 ? -bay + pier : right + 0.084
      const r = side < 0 ? left - 0.084 : bay - pier
      const n = Math.max(1, Math.round((r - l) / (masonry ? 1.74 : 2.03)))
      const step = (r - l) / n
      const sill = Math.max(
        vik ? 0.56 : pyle ? 0.265 : masonry ? 0.43 : 0.29,
        (side < 0 ? curb : far) - ground + 0.14,
      )
      frame(l, r, bottom, sill, 0.01, depth + 0.031, baseTone)
      sheet(aggregate, l, r, sill - 0.5, sill, depth + 0.035, baseTone, 0.82)
      if (!lot && r - l > 1.7 && sill - rise > 0.25 && side < 0 && sign % 2 === 0) {
        frame(l + 0.19, l + 0.75, sill - 0.247, sill - 0.084, depth + 0.029, depth + 0.049, iron)
        sheet(vent, l + 0.204, l + 0.736, sill - 0.231, sill - 0.095, depth + 0.056, steel)
      }
      const glass = depth - 0.027
      lip(l, r, sill + 0.043, 0.09, glass - 0.01, ledge + 0.018, masonry ? limestone : metal)
      // Match the transom in the shop glass swatch. Leave the inside of
      // a pane clear for the view-dependent interior sample.
      const barY = ceiling - (ceiling - sill) * 0.132
      lip(l, r, barY + 0.019, 0.067, glass - 0.01, depth + 0.056, metal)
      if (masonry || vik) {
        const divisions = Math.round((r - l) / (lot ? 0.44 : 0.61))
        for (let b = 1; b < divisions; b++) {
          const u = l + ((r - l) * b) / divisions
          sheet(trim, u - 0.014, u + 0.014, barY, ceiling, depth + 0.022, metal)
        }
      }
      for (let k = 0; k < n; k++) {
        const u = l + k * step
        // Count across both sides. An offset entrance can have more
        // windows on its left, so the right pane count is not its offset.
        const tile = displayTile(stockroom[pane % stockroom.length], seed + 3 * pane + unit)
        pane++
        sheet(tile, u, u + step, sill, ceiling, glass, white, awning ? 0.44 : 0.73)
        if (k) frame(u - 0.032, u + 0.032, sill, ceiling, glass - 0.008, depth + 0.078, metal)
        // Framed enamel kick panels terminate at the same uprights as
        // the windows. Leave the historic concrete and sandstone exposed.
        if (masonry && !lot && sign % 3 !== 0)
          sheet(trim, u + 0.046, u + step - 0.046, 0.047, sill - 0.085, depth + 0.04, cloth, 0.58)
      }
    }
    frame(-bay + pier, bay - pier, ceiling, top, 0.01, ledge - 0.015, fascia)
    lip(-bay, bay, top, 0.093, ledge - 0.018, ledge + 0.142, masonry || vik ? limestone : metal)
    const half = Math.min(bay - pier - 0.036, (top - ceiling - 0.09) * 3)
    if (label) {
      const chars = Array.from(label, glyph)
      const total = chars.reduce((n, c) => n + c.width, 0)
      const scale = Math.min((top - ceiling - 0.09) / 56, ((bay - pier - 0.15) * 2) / total)
      const mid = (ceiling + top) / 2
      let u = (-total * scale) / 2
      for (const c of chars) {
        const next = u + c.width * scale
        sheet(c.tile, u, next, mid - 28 * scale, mid + 28 * scale, ledge)
        u = next
      }
    } else sheet(legend(sign), -half, half, ceiling + 0.04, top - 0.05, ledge)
    if (awning && ceiling - rise > 2.46) {
      const front = Math.min(clearance - 0.17, vik ? 1.95 : 1.35 + rand() * 0.67)
      const h = ceiling - (sloping ? 0.31 : 0.015)
      const w = sloping || vik ? bay - 0.15 : Math.min(bay - Math.abs(shift), 1.9 + rand() * 1.6)
      if (sloping) {
        const fabric = rand() < 0.42 ? stripes : linen
        sheet(fabric, -w, w, h, ceiling, front, cloth, 1, front, depth)
        sheet(fabric, w, -w, h, ceiling, front, cloth, 0.36, front, depth)
        sheet(fabric, -w, w, h - 0.14, h, front, cloth)
      } else {
        frame(shift - w, shift + w, h - 0.135, h, depth, front, vik ? iron : metal)
        if (vik) lip(-w, w, h, 0.069, front - 0.028, front + 0.046, copper)
        // Tie rods run from the canopy edge back to the header. Give
        // them an underside visible from directly below the marquee.
        for (const side of [-1, 1]) {
          const u = shift + side * (w - 0.21)
          const foot = front - 0.09
          for (const edge of [-0.018, 0.018])
            sheet(trim, u - edge, u + edge, h, top - 0.125, foot, iron, 1, foot, ledge - 0.018)
        }
      }
    } else if (!covered && bay > 3.5 && clearance > 1.64 && top - rise > 2.94) {
      const u = 0.7 - bay
      frame(u - 0.044, u + 0.044, top - 0.12, top - 0.055, ledge - 0.03, 1.5, metal)
      frame(u - 0.041, u + 0.041, top - 0.89, top - 0.12, 0.62, 1.46, iron)
      const blade = label ? glyph(label[0]).tile : icon(sign)
      sheet(blade, u + 0.05, u + 0.05, top - 0.85, top - 0.15, 1.43, white, 1, 0.65)
      sheet(blade, u - 0.05, u - 0.05, top - 0.85, top - 0.15, 0.65, white, 1, 1.43)
    }
    sign = (sign + 1 + Math.floor(rand() * 13)) % 14
  }
  return first !== faces.length
}
