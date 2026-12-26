import { Color, ShapeUtils, Vector2 } from 'three'
import { wallTint } from './buildingFinishes.ts'
import {
  avenueShops,
  portland,
  hotelBallard,
  ballardInn,
  tractor,
} from './ballardHistoricAvenue.ts'
import { frontage, type Front } from './ballardHistoricFront.ts'
import { ballardBuilding, majesticBay } from './ballardHistoricMarket.ts'
import { ballardLibrary } from './ballardLibrary.ts'
import type { RoofBatch } from './roofBrick.ts'
import { roofColor } from './roofColors.ts'
import { roofscape, type RoofFixture } from './roofscape.ts'
import { wallWidth } from './wallLayout.ts'
import type { Point } from './world.ts'

type Lot = {
  row: number
  anchor: [number, number]
  vertices: number
  height: number
  style: number
  paint: string
  streets: number[]
}

// Building indices are local to north-buildings.json. Require both the
// original ring length and the first survey point before using edge indices.
const survey: Lot[] = [
  {
    row: 364,
    anchor: [47.669592, -122.384267],
    vertices: 16,
    height: 7.5,
    style: 0,
    paint: '#b8c4c8',
    streets: [4],
  },
  {
    row: 356,
    anchor: [47.66754, -122.3849],
    vertices: 12,
    height: 9.42,
    style: 3,
    paint: '#9e4a38',
    streets: [0, 11],
  },
  {
    row: 359,
    anchor: [47.668534, -122.385957],
    vertices: 18,
    height: 9.6,
    style: 3,
    paint: '#954934',
    streets: [1, 5, 6, 8, 9, 17],
  },
  {
    row: 722,
    anchor: [47.665839, -122.382712],
    vertices: 6,
    height: 9.2,
    style: 3,
    paint: '#88433a',
    streets: [0],
  },
  {
    row: 726,
    anchor: [47.666247, -122.38283],
    vertices: 4,
    height: 16.2,
    style: 2,
    paint: '#edcd9f',
    streets: [3],
  },
  {
    row: 728,
    anchor: [47.666738, -122.382942],
    vertices: 4,
    height: 8.5,
    style: 3,
    paint: '#f4ebde',
    streets: [1, 2],
  },
  {
    row: 360,
    anchor: [47.669079, -122.384423],
    vertices: 4,
    height: 4.35,
    style: 3,
    paint: '#914e39',
    streets: [2],
  },
  {
    row: 361,
    anchor: [47.669087, -122.385276],
    vertices: 10,
    height: 20,
    style: 2,
    paint: '#ded0bc',
    streets: [6, 7],
  },
]
const lots = new Map(survey.map((lot) => [lot.row, lot]))
export function ballardHistoricLot(row: number, polygon: number[][]) {
  const lot = lots.get(row)
  if (
    lot &&
    polygon.length === lot.vertices &&
    polygon[0][0] === lot.anchor[0] &&
    polygon[0][1] === lot.anchor[1]
  )
    return lot
}

export function ballardHistoric(
  g: RoofBatch,
  lot: Lot,
  ring: Point[],
  base: number,
  h: number,
  bottom: number,
  fixtures: RoofFixture[],
) {
  if (lot.row === 364) return ballardLibrary(g, ring, base, h, bottom, fixtures)
  const top = base + h
  const points = ring.map(({ x, z }) => new Vector2(x, z))
  const j = g.positions.length / 3
  const tint = roofColor(lot.row, true) ?? [1, 1, 1]
  for (const p of points) {
    g.positions.push(p.x, top, p.y)
    g.uv.push(p.x, p.y)
    g.colors.push(...tint)
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(points, []))
    g.faces[4].push(j + a, j + c, j + b)
  let roofAxis: Front | undefined
  const color = wallTint(lot.paint, lot.style)
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i + 1) % ring.length],
      b = ring[i]
    const width = Math.hypot(b.x - a.x, b.z - a.z)
    if (lot.streets.includes(i)) {
      const f = frontage(g, ring, i, base)
      if (!roofAxis || roofAxis.w < f.w) roofAxis = f
      if (lot.row === 361) ballardBuilding(f, i === 7)
      else {
        if (lot.row === 726)
          f.face(width / 2, bottom - base, width, h + base - bottom, 0, [1.53, 1.135, 0.722], 2, [
            0,
            3.93,
            width,
            4.29,
          ])
        else f.brick(width / 2, bottom - base, width, h, 0, lot.paint)
        if (lot.row === 356) portland(f, h, i)
        if (lot.row === 359) avenueShops(g, f, h, i)
        if (lot.row === 722) tractor(g, f, h)
        if (lot.row === 726) hotelBallard(g, f, h, fixtures)
        if (lot.row === 728) ballardInn(g, f, h, i === 2)
        if (lot.row === 360) majesticBay(g, f, h, fixtures)
      }
      continue
    }
    const k = g.positions.length / 3
    g.positions.push(a.x, bottom, a.z, b.x, bottom, b.z, b.x, top, b.z, a.x, top, a.z)
    const v = 4 * Math.max(1, Math.round(h / 4)),
      low = ((bottom - base) * v) / h
    const u = wallWidth(width, lot.style === 2 ? 2 : 16 / 6)
    g.uv.push(0, low, u, low, u, v, 0, v)
    for (const dim of [0.69, 0.69, 1, 1])
      g.colors.push(color[0] * dim, color[1] * dim, color[2] * dim)
    g.faces[lot.style].push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  // Keep the existing membrane wear, skylights, vents, and contact shapes
  // where the roof is free. The hotel and theatre have their own upper decks.
  if (roofAxis && lot.row !== 360 && lot.row !== 726) {
    const f = roofAxis
    const { x, z } = f.pos(0, 0)
    const ux = f.normal.z,
      uz = -f.normal.x
    roofscape(
      g,
      ring,
      x,
      z,
      top,
      h,
      lot.style,
      lot.row,
      ux,
      uz,
      j,
      (px, y, pz, width, height, depth, gray, blue = 1) => {
        const u = (px - x) * ux + (pz - z) * uz
        const d = (pz - z) * ux - (px - x) * uz
        const metal = new Color(gray, gray * (0.65 + 0.35 * blue), gray * blue)
        f.box(u, y - base - height / 2, width, height, d - depth / 2, d + depth / 2, metal.getHex())
      },
      fixtures,
      tint,
    )
  }
}
