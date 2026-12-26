import table from '../data/building-context.json' with { type: 'json' }
import { wallTint } from './buildingFinishes.ts'
import type { Tint } from './roofBrick.ts'

// All three tables address the unfiltered source rows. Zero bytes represent
// unknowns. Local replacement layers use row -1 and cannot inherit a match.
const layers = table.map((data) => atob(data))
const uses = [
  '',
  'house',
  'apartments',
  'retail',
  'office',
  'industrial',
  'garage',
  'civic',
] as const
const roofs = ['', 'flat', 'gabled', 'hipped'] as const
export type Context = {
  use: (typeof uses)[number]
  shape: (typeof roofs)[number]
  year: number
  levels: number
}
export function buildingContext(row: number, layer: number): Context | undefined {
  const data = layers[layer]
  const k = row * 3
  if (!data || !Number.isInteger(row) || k < 0 || k >= data.length) return
  const flags = data.charCodeAt(k)
  const age = data.charCodeAt(k + 1)
  const levels = data.charCodeAt(k + 2)
  if (flags || age || levels)
    return { use: uses[flags & 7], shape: roofs[flags >> 3], year: age && age + 1800, levels }
}

export function floorCount(height: number, pitch: number, levels?: number) {
  // Reject parts where a parent building's level count refers to a taller
  // structure, or a source counts basements and an exposed short podium.
  if (levels && height >= 2.55 * levels && height <= 5.1 * levels) return levels
  return Math.max(1, Math.round(height / pitch))
}

export function estimatedStyle(
  info: Context | undefined,
  height: number,
  draw: number,
  south: boolean,
) {
  const era = info?.year
  const old = era && era < 1946
  switch (info?.use) {
    case 'house':
      return height <= 14 ? 1 : undefined
    case 'apartments':
      if (old) return draw < 0.78 ? 3 : 2
      if (height > 42) return draw < 0.68 ? 0 : 2
      if (height < 10) return 1
      return draw < 0.35 ? 3 : draw < 0.65 ? 1 : 2
    case 'retail':
      return old || draw < 0.42 ? 3 : 2
    case 'office':
      return old ? 3 : height > 19 && draw < 0.74 ? 0 : 2
    case 'industrial':
    case 'garage':
      return old ? 3 : 2
    case 'civic':
      return old || draw < 0.4 ? 3 : 2
  }
  if (old && height < 48) return draw < 0.74 ? 3 : 2
  if (south && height < 27) return draw < 0.25 ? 3 : 2
}

// Neutral daylight reflectances, calibrated against the individual albedo
// maps. These are estimates for untagged surfaces, never sampled wall colors.
const palette = (style: number, colors: string[]) => colors.map((c) => wallTint('#' + c, style))
const cedar = palette(1, [
  '567887',
  '556d6c',
  'd8d3be',
  'a7b5ab',
  '7e969d',
  'f0e4c9',
  'b0b592',
  '364b60',
  '809285',
  'bead84',
  'd0d4d5',
  'a2b2c1',
  'd7ba7e',
  '7d483a',
  '47624f',
  'e1ddd3',
])
const infill = palette(1, [
  '334457',
  'a7653b',
  'c2c9c6',
  '40616a',
  '565559',
  'e8dfcf',
  '838e83',
  '444c50',
  'a8b5b9',
])
const mineral = palette(2, [
  'c4b396',
  'dedacb',
  '938574',
  '9ba4ae',
  '766e63',
  'dad5cb',
  'a8a79d',
  'c6ced1',
  'd2b696',
])
const commercial = palette(2, [
  'd3d4c8',
  '607687',
  '4b5559',
  'dde1dc',
  '707f85',
  '889d94',
  'e6ddc3',
  '4d6066',
  'b17851',
])
const fired = palette(3, [
  '90442e',
  '763a30',
  'b8734e',
  'b08155',
  '854732',
  '803d30',
  'cfab79',
  '93503a',
  '6d3831',
  'ad623b',
  '9c553d',
  'b67053',
  'ac7959',
  '693936',
  'b59070',
])
const painted = palette(3, [
  'd4c5ad',
  '93482f',
  '94543b',
  '6c4238',
  'aa8063',
  'b56c48',
  '7b3626',
  'b78b5c',
])
const curtain: Tint[] = [
  [0.46, 0.84, 1.16],
  [0.38, 0.66, 0.84],
  [0.72, 0.94, 1.12],
  [0.38, 0.81, 0.8],
  [0.78, 0.81, 0.8],
  [0.32, 0.48, 0.65],
  [0.85, 0.87, 0.89],
  [0.64, 0.87, 1.14],
  [0.42, 0.74, 0.85],
  [0.56, 0.59, 0.64],
]

export function estimatedTint(
  style: number,
  context: Context | undefined,
  h: number,
  x: number,
  z: number,
  pick: number,
) {
  const use = context?.use
  const old = context?.year && context.year < 1946
  const modern = context?.year && context.year >= 1990
  const south = 0.8660254 * z - 0.5 * x
  const east = 0.8660254 * x + 0.5 * z
  const pioneer = south > 1610 && south < 2680 && east < 1800
  const palette =
    style === 0
      ? curtain
      : style === 1
        ? h < 11 || use === 'house'
          ? cedar
          : infill
        : style === 2
          ? (modern || use === 'industrial' || use === 'apartments' || south > 2680) && !old
            ? commercial
            : mineral
          : pioneer || old || use === 'retail'
            ? fired
            : painted
  return palette[Math.floor(pick * palette.length)]
}
