import table from '../data/roof-colors.json' with { type: 'json' }
import type { Tint } from './roofBrick.ts'

// Decode the shared swatches once. The source photograph and the existing
// #898b8a roof texture are sRGB, while Three applies vertex colors in linear RGB.
function linear(byte: number) {
  const v = byte / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

const palette: Tint[] = table.rgb.map((rgb) => [
  linear(rgb >>> 16) / linear(0x89),
  linear((rgb >>> 8) & 255) / linear(0x8b),
  linear(rgb & 255) / linear(0x8a),
])
const coreRows = atob(table.core)
const northRows = atob(table.north)

/** Shared factors for one original source row. Local replacements have no
 * corresponding core rows. Zero bytes mark insufficient evidence. */
export function roofColor(index: number, north: boolean): Tint | undefined {
  const rows = north ? northRows : coreRows
  if (!Number.isInteger(index) || index < 0 || index >= rows.length) return
  const code = rows.charCodeAt(index)
  return code ? palette[code - 1] : undefined
}
