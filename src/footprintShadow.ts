import type { Region } from './elevation.ts'
import { footprints, northFootprints, southFootprints } from './footprints.ts'

// Repeatedly closing subpaths on a single city-sized path is expensive in
// Chromium. Append small batches, then fill once so overlapping footprints
// share the same winding, coverage and one continuous contact shadow.
export function footprintShadow(
  g: Pick<Region, 'x' | 'z' | 'right' | 'bottom'>,
  layers = [footprints, northFootprints, southFootprints],
) {
  const path = new Path2D()
  let batch = new Path2D()
  let count = 0
  for (const layer of layers) {
    for (const [, ring] of layer) {
      const east = (ring[0][1] + 122.3493) * 75000,
        south = (47.6205 - ring[0][0]) * 111200
      if (east < g.x - 150 || east > g.right + 150 || south < g.z - 150 || south > g.bottom + 150)
        continue
      batch.moveTo(east, south)
      for (const [lat, lon] of ring)
        batch.lineTo((lon + 122.3493) * 75000, (47.6205 - lat) * 111200)
      batch.closePath()
      if (++count === 64) {
        path.addPath(batch)
        batch = new Path2D()
        count = 0
      }
    }
  }
  if (count) path.addPath(batch)
  return path
}
