import * as T from 'three'
import { streets } from './streets.ts'
import { terrainHeight, type Point } from './world.ts'

// The SDOT through lanes run monotonically north. Omit the parallel slip
// roads and give the raised structure ownership of the entire crossing,
// including the two tapered abutments that extend past the survey endpoints.
export function northRoute(
  frame: T.Matrix4,
  from: number,
  to: number,
  height: (z: number) => number,
) {
  const m = frame.elements
  const station = (x: number, z: number) => (x - m[12]) * m[8] + (z - m[14]) * m[10]
  const centers = [
    new T.Vector3(0, 0, to).applyMatrix4(frame),
    new T.Vector3(0, 0, from).applyMatrix4(frame),
  ]
  for (const { name, points, width } of streets) {
    if (
      name !== '15TH AVE W' &&
      name !== '15TH AVE NW' &&
      name !== 'BALLARD BR' &&
      !(name === 'ELLIOTT AVE W' && width > 20)
    )
      continue
    for (const { x, z } of points) {
      const s = station(x, z)
      if (s < from || s > to) centers.push(new T.Vector3(x, 0, z))
    }
  }
  centers.sort((a, b) => station(b.x, b.z) - station(a.x, a.z))
  const nodes = [centers[0]]
  const distances = [0]
  let length = 0
  for (const p of centers) {
    const step = nodes.at(-1)!.distanceTo(p)
    if (step < 0.1) continue
    nodes.push(p)
    length += step
    distances.push(length)
  }

  // Arc length sets the speed through the Elliott curve and the S bend
  // at NW 65th. Extrapolate tangents at the ends.
  function center(d: number, p: Point) {
    let lo = 0,
      hi = nodes.length - 1
    while (hi > lo + 1) {
      const mid = (lo + hi) >>> 1
      if (distances[mid] < d) lo = mid
      else hi = mid
    }
    const t = (d - distances[lo]) / (distances[hi] - distances[lo])
    const a = nodes[lo],
      b = nodes[hi]
    p.x = a.x + (b.x - a.x) * t
    p.z = a.z + (b.z - a.z) * t
  }
  const before = { x: 0, z: 0 },
    after = { x: 0, z: 0 }
  function lane(d: number, offset: number, p: Point & { dx: number; dz: number }) {
    // A short chord smooths heading changes at digitized line junctions.
    center(d - 6, before)
    center(d + 6, after)
    center(d, p)
    const dx = after.x - before.x,
      dz = after.z - before.z
    const span = Math.hypot(dx, dz)
    p.dx = dx / span
    p.dz = dz / span
    p.x = (before.x + 2 * p.x + after.x) * 0.25 - offset * p.dz
    p.z = (before.z + 2 * p.z + after.z) * 0.25 + offset * p.dx
  }
  function surface(x: number, z: number) {
    const y = terrainHeight(x, z)
    const s = station(x, z)
    return s < from || s > to ? y : Math.max(y, height(s))
  }
  // Keep the entire fleet asleep over downtown. One large box enclosing
  // the diagonal route would also enclose most of Queen Anne.
  const boxes = nodes.slice(1).map((p, i) => new T.Box3().setFromPoints([nodes[i], p]))
  function near(eye: T.Vector3, radius: number) {
    return boxes.some((b) => b.distanceToPoint(eye) < radius + 6)
  }
  return { near, length, lane, surface }
}
