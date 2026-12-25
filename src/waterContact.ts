import { bedHeight } from './bathymetry.ts'
import { land, shoreCrossing } from './world.ts'

type Point = { x: number; y: number; z: number }

function nextGridLine(p: number, v: number) {
  if (v > 0) return (Math.floor(p) + 1 - p) / v
  if (v < 0) return (Math.ceil(p) - 1 - p) / v
  return Infinity
}

// Ray parameter can be metres for a unit direction, or a fraction of a
// camera boom. The bed is linear between each x, z and x+z grid crossing.
// Test the exact knots so a narrow ridge or pier cannot fall between samples.
export function waterContact(
  origin: Point,
  direction: Point,
  limit: number,
  floorMargin = 0,
  includeSurface = true,
) {
  const { x, y, z } = origin
  const { x: dx, y: dy, z: dz } = direction
  if (land(x, z)) return { distance: 0, surface: 'Shoreline' }
  let stop = limit,
    surface = ''
  if (includeSurface && dy > 0 && -y / dy <= stop) {
    stop = -y / dy
    surface = 'Water surface'
  }
  const shore = shoreCrossing(origin, x + dx * stop, z + dz * stop)
  if (shore) {
    stop *= shore.t
    surface = 'Shoreline'
  }
  let gap = y - floorMargin - bedHeight(x, z)
  if (gap <= 0) return { distance: 0, surface: 'Seabed' }
  let tx = nextGridLine(x, dx),
    tz = nextGridLine(z, dz),
    diagonal = nextGridLine(x + z, dx + dz)
  const stepX = Math.abs(1 / dx),
    stepZ = Math.abs(1 / dz),
    stepD = Math.abs(1 / (dx + dz))
  let t = 0
  while (t < stop) {
    const end = Math.min(stop, tx, tz, diagonal)
    const next = y + dy * end - floorMargin - bedHeight(x + dx * end, z + dz * end)
    if (next <= 0) {
      return { distance: t + (end - t) * (gap / (gap - next)), surface: 'Seabed' }
    }
    if (end === tx) tx += stepX
    if (end === tz) tz += stepZ
    if (end === diagonal) diagonal += stepD
    t = end
    gap = next
  }
  if (surface) return { distance: stop, surface }
}
