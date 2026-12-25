import { Color } from 'three'
import tags from '../data/facade-tags.json' with { type: 'json' }
import masonry from '../data/masonry.json' with { type: 'json' }
import type { Tint } from './roofBrick.ts'

export type WallSection = {
  from: number
  to: number
  style: number
  tint: Tint
  property?: 'hopkins' | 'vik' | 'pyle'
}
export type SplitWall = { edge: number; sections: WallSection[] }
export type Finish = {
  source: 'OSM' | 'SDCI'
  material: string
  color: string
  style?: number
  tint?: Tint
}

const finishes = [new Map<number, Finish>(), new Map<number, Finish>()]
// Map cladding to one of the existing window and texture layouts. A missing
// material keeps the local architecture estimate, even on color-only rows.
const layouts: Record<string, number> = {
  glass: 0,
  mirror: 0,
  steel: 0,
  metal: 0,
  wood: 1,
  concrete: 2,
  cement_block: 2,
  stone: 2,
  marble: 2,
  sandstone: 2,
  plaster: 2,
  pebbledash: 2,
  brick: 3,
}

// Approximate diffuse reference under neutral light for each painted atlas,
// including the mineral map. Three decodes sRGB before lighting. Dividing
// linear colors by the base keeps the photographed texture's small details.
const reference = [0x466477, 0xd4cfc5, 0xc7c3ba, 0x755b53].map((rgb) => new Color(rgb))
// A bare OSM color word describes a family of finishes. Avoid display
// primaries on painted wood or brick. Explicit sRGB codes remain literal.
const namedPaint: Record<string, string> = {
  red: '#a44a38',
  brown: '#784a35',
  yellow: '#d7b657',
  blue: '#41678a',
  black: '#23282d',
  white: '#ecebe6',
  navy: '#253952',
}
export function wallTint(value: string, style: number): Tint {
  const paint = new Color(namedPaint[value] ?? value)
  const base = reference[style]
  if (style === 0) {
    // A mapped glass color describes its appearance in daylight. Reflected
    // light comes from the renderer, so keep the transmissive layer dark.
    paint.multiplyScalar(Math.min(1, 0.24 / Math.max(paint.r, paint.g, paint.b)))
  }
  return [
    Math.max(0.02, paint.r / base.r),
    Math.max(0.02, paint.g / base.g),
    Math.max(0.02, paint.b / base.b),
  ]
}

for (const [layer, ids] of [masonry.central, masonry.north].entries()) {
  for (const i of ids)
    finishes[layer].set(i, { source: 'SDCI', material: 'masonry', color: '', style: 3 })
}
for (const [layer, i, material, color] of tags.rows as [number, number, string, string, string][]) {
  const map = finishes[layer]
  // A recorded exterior takes priority over a structural masonry hint.
  const style = layouts[material] ?? map.get(i)?.style
  map.set(i, {
    source: 'OSM',
    material,
    color,
    style,
    tint: color && style !== undefined ? wallTint(color, style) : undefined,
  })
}

// Index each original layer independently. Imported outlines do not inherit
// unrelated Seattle finishes if their row numbers happen to coincide.
export function mappedFinish(index: number, north: boolean) {
  return finishes[Number(north)].get(index)
}

// A long row on Ballard Avenue is a single outline in the map. Distances
// follow its street face from NW Market Street south. Section limits are
// approximations between municipal address points, snapped to whole bays.
// Sources and material choices are documented in the architecture guide.
const shopFronts: (Omit<WallSection, 'from' | 'to'> & { end: number })[] = [
  { end: 12, tint: wallTint('#854c36', 3), style: 3 },
  { end: 28, tint: wallTint('#b68861', 3), style: 3 },
  { end: 54, tint: wallTint('#934c36', 3), style: 3 },
  { end: 69, tint: wallTint('#a87353', 3), style: 3, property: 'hopkins' },
  { end: 84, tint: wallTint('#e4d4b4', 2), style: 2, property: 'vik' },
  { end: 92, tint: wallTint('#92918d', 3), style: 3, property: 'pyle' },
]
export function ballardFront(ax: number, az: number, bx: number, bz: number) {
  const reverse = az > bz
  if (
    Math.hypot((reverse ? bx : ax) - 260.9, (reverse ? bz : az) + 6011.5) > 0.25 ||
    Math.hypot((reverse ? ax : bx) - 282.4, (reverse ? az : bz) + 5922.1) > 0.25
  )
    return
  const bays = 34
  let start = 0
  return shopFronts.map(({ end, ...finish }) => {
    const next = Math.round((end * bays) / 92) / bays
    const section = {
      from: reverse ? 1 - next : start,
      to: reverse ? 1 - start : next,
      ...finish,
    }
    start = next
    return section
  })
}
