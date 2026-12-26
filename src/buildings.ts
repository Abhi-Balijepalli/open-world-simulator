import { businessesAt, type Business } from './businesses.ts'
import {
  buildingContext,
  estimatedStyle,
  estimatedTint,
  floorCount,
  type Context,
} from './buildingContext.ts'
import {
  mappedFinish,
  wallTint,
  ballardFront,
  type Finish,
  type SplitWall,
} from './buildingFinishes.ts'
import { aquarium, aquariumDeck, aquariumRing } from './aquarium.ts'
import { grainTerminal } from './smithCove.ts'
import { ballardHistoric, ballardHistoricLot } from './ballardHistoric.ts'
import { pikeLots, pikePlace } from './pikePlace.ts'
import { stadiumFootprint } from './sodo.ts'
import { neighborhoodLot, shopBlock, waterfrontLots } from './neighborhoodLots.ts'
import { pioneerCollective, pioneerDeck } from './pioneerCollective.ts'
import { slateApartments } from './slateApartments.ts'
import { anneLandmark } from './anneLandmark.ts'
import { roofColor } from './roofColors.ts'
import type { Tint } from './roofBrick.ts'
import { passageWalls, streetEnvelope, type Passage } from './passages'
import { bayCounts, floorPitch, WallPlanes, wallRun, wallWidth } from './wallLayout'
import { districtIndices, districtNormals, type LotEnd } from './districtGeometry'
import { displayWindows } from './frontageLight'
import type { RoofFixture } from './roofscape'
import { districtLighting } from './skylineLight'
import { wheelStation } from './waterfront'
import { plazaDetails, plazaDistrict } from './plaza'
import { interbayDetails } from './interbaySports.ts'
import { belltownHeight, belltownDetails, belltownStyle } from './belltown'
import { towerStyle, towerHeight, towerDetails } from './towers'
import { details } from './envelope'
import * as T from 'three'
import { campusSites, landmarkFootprint } from './campus-sites'
import { footprints, northFootprints, southFootprints } from './footprints'
import { nearby } from './streets'
import { grid, land, random, inside, type Block } from './world.ts'
import { foundation } from './foundation'
import { storefrontMaterial } from './storefrontAtlas'
import { facade, roofMaterial } from './facades'

type Point = { x: number; z: number }
export type Building = Block & {
  passage?: Passage
  foundationBottom?: number
  base: number
  wall: T.Material
  splitWall?: SplitWall
  finish?: Finish
  wallTint?: Tint
  roofTint?: Tint
  roof: T.Material
  ring: Point[]
  hp: number
  windows?: ReturnType<typeof displayWindows>
  fixtures?: RoofFixture[]
  paint: (hp: number) => void
}

// Narrow-phase ray test after the broad bounding-box pass. Check each wall and roof.
export function intersection(b: Building, ray: T.Ray, out: T.Vector3) {
  const { origin: o, direction: d } = ray
  let limit = Infinity
  if (d.y < 0) {
    const t = (b.base + b.h - o.y) / d.y
    if (t >= 0 && inside(b.ring, ray.at(t, out))) limit = t
  }
  const foot = b.foundationBottom ?? b.base - 5
  const opening = b.passage
  if (opening && d.y > 0) {
    const t = (opening.underside - o.y) / d.y
    if (t >= 0 && inside(b.ring, ray.at(t, out))) limit = t
  }
  function walls(ring: Point[], lo: number, hi: number) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        q = ring[(i + 1) % ring.length]
      const dx = q.x - a.x,
        dz = q.z - a.z
      const det = d.x * dz - d.z * dx
      if (Math.abs(det) < 1e-8) continue
      const x = a.x - o.x,
        z = a.z - o.z
      const t = (x * dz - z * dx) / det,
        u = (x * d.z - z * d.x) / det
      if (t < 0 || t >= limit || u < 0 || u > 1) continue
      const y = o.y + t * d.y
      if (y >= lo && y <= hi) limit = t
    }
  }
  walls(b.ring, opening?.underside ?? foot, b.base + b.h)
  if (opening) for (const ring of opening.supports) walls(ring, foot, opening.underside)
  if (!Number.isFinite(limit)) return false
  ray.at(limit, out)
  return true
}

// Keep the source-specific fields named. Several different neighborhood
// datasets use overlapping row numbers and independently optional overrides.
type BuildingLot = {
  ring: Point[]
  h: number
  style: number
  base: number
  bottom: number
  x: number
  z: number
  fixtures: RoofFixture[]
  north: boolean
  retail: boolean
  planes: WallPlanes
  recorded: Finish | undefined
  roofTint: Tint | undefined
  splitFront: boolean
  opening?: Passage
  probes?: number[][]
  site?: ReturnType<typeof neighborhoodLot>
  pier?: number
  historic?: ReturnType<typeof ballardHistoricLot>
  market?: number
  context?: Context
  tenants?: Business[]
}

class Batch {
  private lots: LotEnd[] = []
  private wallRuns: number[] = []
  private edgeRun: (number | undefined)[] = []
  positions: number[] = []
  uv: number[] = []
  colors: number[] = []
  faces: number[][] = [[], [], [], [], [], [], [], []]
  geometry = new T.BufferGeometry()
  originalY!: Float32Array
  add(lot: BuildingLot) {
    const {
      ring,
      h,
      style,
      base,
      bottom,
      x,
      z,
      fixtures,
      north,
      retail,
      planes,
      recorded,
      roofTint,
      splitFront,
      opening,
      probes,
      site,
      pier,
      historic,
      market,
      context,
      tenants,
    } = lot
    const begin = this.positions.length / 3
    const firstWindow = this.faces[7].length
    const seed = Math.floor(x * 253447 + z * 12413)
    const rand = random(seed)
    const top = base + h
    const roof = north && h < 11 && style !== 2 ? 0.22 + rand() * 0.62 : 0.52 + rand() * 1.07
    const tone = 0.81 + rand() * 0.33
    const fallback = estimatedTint(style, context, h, x, z, rand())
    const wall: Tint =
      recorded?.tint ??
      (recorded?.color
        ? wallTint(recorded.color, style)
        : [fallback[0] * tone, fallback[1] * tone, fallback[2] * tone])
    let splitWall: SplitWall | undefined
    let standard = false
    if (market !== undefined) pikePlace(this, market, ring, base, h, bottom, opening, fixtures)
    else if (historic) ballardHistoric(this, historic, ring, base, h, bottom, fixtures)
    else if (pier === 4500) grainTerminal(this, ring, base, h, bottom, fixtures)
    else if (pier !== undefined) aquarium(this, pier, ring, base, h, bottom, opening, fixtures)
    else if (site) {
      if (site.name === 'The Pioneer Collective')
        pioneerCollective(this, ring, base, h, bottom, fixtures)
      else if (site.name === 'Slate Apartments') slateApartments(this, ring, base, h, bottom)
      else anneLandmark(this, ring, base, h, bottom)
    } else if (
      !interbayDetails(this, ring, x, z, base, h, bottom) &&
      !plazaDetails(this, ring, x, z, base, h, bottom) &&
      !belltownDetails(this, ring, x, z, base, h, bottom) &&
      !towerDetails(this, ring, x, z, base, h, opening?.underside ?? bottom)
    ) {
      standard = true
      const points = ring.map((p) => new T.Vector2(p.x, p.z))
      if (!T.ShapeUtils.isClockWise(points)) points.reverse()
      for (const pt of points) {
        this.positions.push(pt.x, top, pt.y)
        this.uv.push(pt.x, pt.y)
        if (roofTint) this.colors.push(...roofTint)
        else this.colors.push(roof, roof, roof * 1.045)
      }
      const triangles = T.ShapeUtils.triangulateShape(points, [])
      for (const [a, b, c] of triangles) {
        this.faces[4].push(begin + a, begin + c, begin + b)
      }
      // Keep the surveyed roof, but fit whole floors beneath each eave.
      // Otherwise windows are often cut in half on a one-storey building.
      const floor = floorPitch(style)
      const sill = opening?.underside ?? bottom
      const vTop = floorCount(opening ? top - sill : h, floor, context?.levels) * floor
      const vBase = opening ? 0 : ((bottom - base) * vTop) / h
      const firstRun = this.wallRuns.length
      for (let i = 0; i < points.length; i++) {
        this.edgeRun[i] = undefined
        const a = points[i],
          b = points[(i + 1) % points.length]
        const w = a.distanceTo(b)
        if (w < 0.001) continue
        const inset = planes.register(a.x, a.y, b.x, b.y) / w
        const dx = (b.y - a.y) * inset,
          dz = (a.x - b.x) * inset
        const ax = a.x + dx,
          az = a.y + dz,
          bx = b.x + dx,
          bz = b.y + dz
        const offset = (Math.abs(seed) + i * 7) % 37
        const sections = splitFront && ballardFront(ax, az, bx, bz)
        if (sections) {
          splitWall = { edge: i, sections }
          for (const { from, to, tint, style: part } of sections)
            this.wall(
              ax + (bx - ax) * from,
              az + (bz - az) * from,
              ax + (bx - ax) * to,
              az + (bz - az) * to,
              sill,
              top,
              w * (to - from),
              part,
              tint,
              offset,
              vBase,
              vTop,
            )
        } else {
          // Reference the existing four corners. A UV start contains the
          // actual alternating jamb phase, even for locally imported lots.
          // Skip bridges, coincident surfaces and tiny solid returns.
          if (!opening && !inset && w >= 0.65 * (16 / bayCounts[style])) {
            this.edgeRun[i] = this.wallRuns.length
            this.wallRuns.push((this.positions.length / 3) * wallRun.stride + style)
          }
          this.wall(ax, az, bx, bz, sill, top, w, style, wall, offset, vBase, vTop)
        }
      }
      if (!opening) {
        const projection = details(
          this,
          ring,
          x,
          z,
          base,
          h,
          style,
          seed,
          begin,
          fixtures,
          retail,
          roofTint,
          wall,
          splitWall,
          context,
          tenants,
          (edge) => {
            const run = this.edgeRun[edge]
            if (run !== undefined) this.wallRuns[run] |= wallRun.shops
          },
        )
        // Leave the entry level and existing projecting apartments clear.
        const residential = context?.use === 'apartments' || (style === 1 && h >= 11)
        for (let i = firstRun; i < this.wallRuns.length; i++) {
          if (residential) this.wallRuns[i] |= wallRun.residential
          if (projection) {
            const j = Math.floor(this.wallRuns[i] / wallRun.stride) * 3
            const mx = (this.positions[j] + this.positions[j + 3]) / 2
            const mz = (this.positions[j + 2] + this.positions[j + 5]) / 2
            if (Math.hypot(mx - projection.x, mz - projection.z) < 0.01)
              this.wallRuns[i] |= wallRun.projecting
          }
        }
      }
    }
    if (opening) {
      const points = ring.map((p) => new T.Vector2(p.x, p.z))
      if (!T.ShapeUtils.isClockWise(points)) points.reverse()
      passageWalls(
        this,
        opening,
        points,
        T.ShapeUtils.triangulateShape(points, []),
        bottom,
        probes!,
      )
    }
    const end = this.positions.length / 3
    this.lots.push({ x, z, trim: this.faces[5].length, shop: this.faces[7].length })
    const windows = displayWindows(this.faces[7], firstWindow, this.positions, this.uv)
    const paint = (hp: number) => {
      const pos = this.geometry.getAttribute('position')
      for (let i = begin; i < end; i++) pos.setY(i, hp ? this.originalY[i] : -300)
      // Several lots in one district may be hit before the next draw.
      // Queue each changed span instead of replacing the whole district.
      if (pos instanceof T.BufferAttribute) pos.addUpdateRange(begin * 3, (end - begin) * 3)
      pos.needsUpdate = true
    }
    return { paint, windows, splitWall, wallTint: standard ? wall : undefined }
  }
  private wall(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    sill: number,
    top: number,
    width: number,
    style: number,
    wall: Tint,
    offset: number,
    vBase: number,
    vTop: number,
  ) {
    const j = this.positions.length / 3
    this.positions.push(ax, sill, az, bx, sill, bz, bx, top, bz, ax, top, az)
    // Align jambs with corners. Narrow returns use the unglazed strip.
    const bay = 16 / bayCounts[style]
    const u = offset * bay
    const endU = u + wallWidth(width, bay)
    this.uv.push(u, vBase, endU, vBase, endU, vTop, u, vTop)
    for (const shade of [0.76, 0.76, 1, 1])
      this.colors.push(wall[0] * shade, wall[1] * shade, wall[2] * shade)
    this.faces[style].push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  mesh(materials: T.Material[]) {
    const g = this.geometry
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    districtIndices(g, this.faces, this.lots)
    this.lots = []
    districtNormals(g)
    // A repaired facade only needs its original heights. Release the JS
    // staging arrays once the indexed typed buffers are ready for upload.
    const positions = g.getAttribute('position')
    this.originalY = new Float32Array(positions.count)
    for (let i = 0; i < positions.count; i++) this.originalY[i] = positions.getY(i)
    this.positions = []
    this.colors = []
    this.faces = []
    this.uv = []
    const m = new T.Mesh(g, materials)
    m.userData.wallRuns = new Uint32Array(this.wallRuns)
    this.wallRuns = []
    m.castShadow = m.receiveShadow = true
    m.userData.district = true
    g.computeBoundingSphere()
    return m
  }
}
export function skyline(scene: T.Scene, local?: import('./local').Outlines) {
  const materials: T.Material[] = [
    ...[0, 1, 2, 3].map(facade),
    roofMaterial(),
    new T.MeshStandardMaterial({
      flatShading: true,
      vertexColors: true,
      metalness: 0.26,
      roughness: 0.52,
    }),
    new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    storefrontMaterial(),
  ]
  for (const m of materials) m.vertexColors = true
  const batches = new Map<string, { buffer: Batch; remaining: number; mesh?: T.Mesh }>()
  const planes = new WallPlanes()
  const buildings: Building[] = [],
    rand = random(207)
  // Preserve existing damage keys and seeded core facade choices when
  // appending northern districts, including after a local map import.
  const core = local ?? footprints
  const piers = waterfrontLots(local ? [] : core)
  const markets = pikeLots(local ? [] : core)
  const southStart = core.length + northFootprints.length
  const outlines = core.concat(northFootprints, southFootprints)
  // Preserve source order for wall overlaps, seeded finishes and damage
  // IDs. Count the lots in each district first, so its temporary arrays
  // can be released as soon as its last building is generated.
  const lots = []
  for (const [i, [height, polygon]] of outlines.entries()) {
    const south = i >= southStart
    const north = i >= core.length && !south
    const correction =
      south || (local && !north)
        ? undefined
        : streetEnvelope(north ? i - core.length : i, north, polygon[0])
    const sourceRing = correction?.ring ?? polygon.map(([lat, lon]) => grid(lat, lon))
    const pier = piers.get(i)
    const ring = pier ? aquariumRing(i, sourceRing) : sourceRing
    // Scan each outline once without allocating two coordinate lists or
    // passing every vertex of an imported ring as a function argument.
    let left = Infinity,
      right = -Infinity,
      near = Infinity,
      far = -Infinity
    for (const p of ring) {
      left = Math.min(left, p.x)
      right = Math.max(right, p.x)
      near = Math.min(near, p.z)
      far = Math.max(far, p.z)
    }
    const w = right - left,
      d = far - near
    const x = left + w / 2,
      z = near + d / 2
    if (
      !land(x, z) ||
      wheelStation(x, z, w, d, height) ||
      landmarkFootprint(x, z) ||
      (Math.abs(x) < 600 && Math.abs(z) < 600 && campusSites.some((s) => inside(ring, s)))
    )
      continue
    const key = [Math.floor(x / 740), Math.floor(z / 740)].join()
    let batch = batches.get(key)
    if (!batch) {
      batch = { buffer: new Batch(), remaining: 0 }
      batches.set(key, batch)
    }
    batch.remaining++
    const row = south ? i - southStart : north ? i - core.length : local ? -1 : i
    lots.push({ row, height, north, south, x, z, w, d, polygon, ring, correction, batch, pier })
  }
  for (const {
    row,
    height,
    north,
    south,
    x,
    z,
    w,
    d,
    polygon,
    ring,
    correction,
    batch,
    pier,
  } of lots) {
    const site = south ? undefined : neighborhoodLot(north, row, polygon)
    const market = !north && !south ? markets.get(row) : undefined
    const historic = north ? ballardHistoricLot(row, polygon) : undefined
    const house = north && w * d < 350 && height < 11
    // Reserve detailed entries and parapets for the commercial streets of
    // Ballard and the 15th Avenue West corridor through Interbay.
    const [lat, lon] = polygon[0]
    const ballard = north && lat > 47.661 && lat < 47.671 && lon > -122.393 && lon < -122.374
    const interbay = north && lat > 47.631 && lat < 47.653 && lon > -122.378 && lon < -122.374
    const street = ballard || interbay ? nearby(x, z, interbay ? 55 : 42).name : ''
    const avenue = street === 'BALLARD AVE NW' || street === 'NW VERNON PL'
    const retail =
      avenue ||
      street === 'NW MARKET ST' ||
      street === 'LEARY AVE NW' ||
      street === '22ND AVE NW' ||
      street === '15TH AVE W' ||
      shopBlock(x, z, lat, lon, house)
    const defaultHeight =
      belltownHeight(x, z, towerHeight(x, z, height, w, d), w, d) ||
      (house ? 4.6 + rand() * 3.1 : ((w * d > 900 ? 3 : 1) + Math.floor(rand() * 3)) * 3.5)
    // Evaluate the normal fallback first to preserve downstream seeded facades.
    const h = market?.height ?? pier?.height ?? historic?.height ?? defaultHeight
    const draw = rand()
    // Consume the same seeded draws as the old extrusions so no other
    // building changes height or loses its saved damage on this update.
    if (stadiumFootprint(x, z)) {
      if (--batch.remaining === 0) batch.mesh = batch.buffer.mesh(materials)
      continue
    }
    const custom =
      (pier || market ? 2 : undefined) ??
      historic?.style ??
      site?.style ??
      (plazaDistrict(x, z, h) ? 0 : undefined) ??
      belltownStyle(x, z, h) ??
      towerStyle(x, z, h)
    const finish = custom === undefined && !south ? mappedFinish(row, north) : undefined
    const roofTint = custom === undefined && !south ? roofColor(row, north) : undefined
    const layer = south ? 2 : north ? 1 : 0
    const context = custom === undefined ? buildingContext(row, layer) : undefined
    const style =
      custom ??
      finish?.style ??
      (avenue || (ballard && retail && h < 15 && draw < 0.58) ? 3 : undefined) ??
      estimatedStyle(context, h, draw, south) ??
      (house ? 1 : undefined) ??
      (h > 58
        ? draw < 0.82
          ? 0
          : 2
        : h > 22
          ? draw < 0.34
            ? 0
            : draw < 0.63
              ? 2
              : 1
          : draw < 0.21
            ? 3
            : draw < 0.58
              ? 1
              : 2)
    const { base: grade, bottom } = foundation(ring, x, z, h)
    const passage = correction?.passage
    // A missing-height footbridge needs both road clearance and a whole storey.
    const base = passage ? Math.max(grade, passage.underside + (market ? 0.43 : 3.15) - h) : grade
    const fixtures: RoofFixture[] = []
    const { paint, windows, splitWall, wallTint } = batch.buffer.add({
      ring,
      h,
      style,
      base,
      bottom,
      x,
      z,
      fixtures,
      north,
      retail,
      planes,
      recorded: finish,
      roofTint,
      splitFront: north && row === 176,
      opening: passage,
      probes: correction?.probes,
      site,
      pier: pier?.row,
      historic,
      market: market?.row,
      context,
      tenants: businessesAt(layer, row),
    })
    buildings.push({
      x,
      z,
      w,
      // Use the walkable terrace for the main volume. The clerestory,
      // penthouse and stair covers have their own solid fixtures.
      h: pier
        ? aquariumDeck(pier.row, h)
        : site?.name === 'The Pioneer Collective'
          ? pioneerDeck(h)
          : h,
      d,
      base,
      passage,
      foundationBottom: bottom < base - 5 ? bottom : undefined,
      wall: materials[style],
      splitWall,
      finish,
      wallTint,
      roofTint,
      roof: materials[4],
      ring,
      hp: 3,
      fixtures: fixtures.length ? fixtures : undefined,
      paint,
      windows,
    })
    if (--batch.remaining === 0) batch.mesh = batch.buffer.mesh(materials)
  }
  districtLighting(materials, buildings)
  for (const batch of batches.values()) scene.add(batch.mesh!)
  return buildings
}
