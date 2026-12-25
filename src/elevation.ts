import { unzlibSync } from 'fflate'
import layers from '../data/terrain.json' with { type: 'json' }

// Local linearization of WGS84 around Seattle Center. Raster extents use
// the original map's nominal 75000 x 111200 units per degree.
export const eastScale = 75171.005 / 75000
export const southScale = 111182.946 / 111200
export const cos30 = Math.sqrt(0.75)
export const grids = layers.map(({ data, ...info }) => {
  const bytes = unzlibSync(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)))
  const delta = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  let value = 0
  const heights = new Float32Array(info.rows * info.cols)
  for (let i = 0; i < heights.length; i++)
    heights[i] = (value += delta.getInt16(i * 2, true)) * info.unit
  return {
    ...info,
    heights,
    right: info.x + (info.cols - 1) * info.step,
    bottom: info.z + (info.rows - 1) * info.step,
  }
})
export type Region = (typeof grids)[number]

// Match the diagonal of the rendered triangles, even on steep slopes.
function sample(g: Region, east: number, south: number, floor = -Infinity) {
  const u = Math.max(0, Math.min(g.cols - 1, (east - g.x) / g.step))
  const v = Math.max(0, Math.min(g.rows - 1, (south - g.z) / g.step))
  const x = Math.min(g.cols - 2, Math.floor(u)),
    z = Math.min(g.rows - 2, Math.floor(v))
  const a = u - x,
    b = v - z,
    k = z * g.cols + x
  const h = g.heights
  // Apply the tidal floor at the same vertices as the renderer. Clamping
  // only the interpolated height lets feet sink into sloping beaches.
  const right = Math.max(floor, h[k + 1])
  const down = Math.max(floor, h[k + g.cols])
  return a + b < 1
    ? Math.max(floor, h[k]) * (1 - a - b) + right * a + down * b
    : Math.max(floor, h[k + g.cols + 1]) * (a + b - 1) + right * (1 - b) + down * (1 - a)
}

// Stitch the nested grids to the interpolated edge of their coarser neighbor.
for (let i = grids.length - 2; i >= 0; i--) {
  const g = grids[i]
  for (let j = 0; j < g.heights.length; j++) {
    const x = j % g.cols,
      z = Math.floor(j / g.cols)
    if (!x || !z || x === g.cols - 1 || z === g.rows - 1)
      g.heights[j] = sample(grids[i + 1], g.x + x * g.step, g.z + z * g.step)
  }
}
export function elevation(x: number, z: number, floor = -Infinity) {
  const east = (cos30 * x + 0.5 * z) / eastScale
  const south = (cos30 * z - 0.5 * x) / southScale
  for (const g of grids) {
    if (east >= g.x && east <= g.right && south >= g.z && south <= g.bottom)
      return sample(g, east, south, floor)
  }
  return 0
}
