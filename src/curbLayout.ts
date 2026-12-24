import type { Road } from './urbanNetwork.ts'
import type { Point } from './world.ts'

// Each approach faces out from the junction. A curb return joins its right
// edge to the next approach's left edge in clockwise order on the map.
export type Approach = {
  name: string
  inset: number
  signal?: boolean
  left?: number
  right?: number
  corner?: Corner
}
type Leg = {
  angle: number
  end: Approach
  halfWidth: number
  lift: number
  length: number
  at: (d: number, side: number) => Point
}

export const walkWidth = 3.1
const radius = walkWidth + 0.7

export function rampHeight(before: number) {
  return 0.008 + 0.112 * Math.min(1, Math.max(0, before / 1.42))
}

export type Corner = {
  height: (t: number) => number
  length: number
  inside: Point
  sample: (t: number, lateral: number) => Point
}

function connect(p: Point, a: Leg, b: Leg) {
  const theta = (b.angle - a.angle + 2 * Math.PI) % (2 * Math.PI)
  // Near-parallel branches, ramps and overlapping one-way approaches
  // need a separate island outline. Leave those unjoined.
  if (theta < 0.68 || theta > 3.3) return
  const straight = theta > 2.84
  const cosine = Math.cos(theta)
  const distance = (u: number, v: number) =>
    straight ? 3 : ((u + radius) * cosine + v + radius) / Math.sin(theta)
  const cutA = distance(a.halfWidth, b.halfWidth),
    cutB = distance(b.halfWidth, a.halfWidth)
  if (cutA < 0 || cutB < 0 || cutA > a.length / 2 || cutB > b.length / 2) return
  const from = a.at(cutA, a.halfWidth + radius),
    to = b.at(cutB, -b.halfWidth - radius)
  // Use the tangent at the actual curb cut. A polyline can change
  // direction before this point, even over the first few meters.
  const edgeA = a.at(cutA, a.halfWidth),
    edgeB = b.at(cutB, -b.halfWidth)
  const angle = Math.atan2(from.z - edgeA.z, from.x - edgeA.x)
  const turn = Math.atan2(to.z - edgeB.z, to.x - edgeB.x) - angle
  const sweep = Math.atan2(Math.sin(turn), Math.cos(turn))
  const sample = (t: number, lateral: number) => {
    const alpha = angle + sweep * t
    return {
      x: from.x + (to.x - from.x) * t - (radius - lateral) * Math.cos(alpha),
      z: from.z + (to.z - from.z) * t - (radius - lateral) * Math.sin(alpha),
    }
  }
  a.end.right = cutA
  b.end.left = cutB
  a.end.inset = Math.max(a.end.inset, cutA)
  b.end.inset = Math.max(b.end.inset, cutB)
  const q = sample(0.5, -radius * (1 / Math.sin(theta / 2) - 1))
  a.end.corner = {
    height: (t) =>
      (a.lift + rampHeight(a.end.inset - cutA)) * (1 - t) +
      (b.lift + rampHeight(b.end.inset - cutB)) * t,
    length: straight ? Math.hypot(to.x - from.x, to.z - from.z) : radius * (Math.PI - theta),
    inside: straight ? p : { x: q.x + 0.08 * (p.x - q.x), z: q.z + 0.08 * (p.z - q.z) },
    sample,
  }
}

// Construct on the source roads once, so curb ramps, traffic stops,
// pedestrian markers and signal placement use the same setbacks.
export function fitCurbs(roads: Road[]) {
  const groups = new Map<string, { point: Point; legs: Leg[] }>()
  for (const r of roads)
    for (const sign of [1, -1]) {
      const end = sign === 1 ? r.begin : r.end
      if (!end.name) continue
      const at = (d: number, side: number) => r.frame(sign === 1 ? d : r.length - d, sign * side)
      const point = at(0, 0)
      const key = [Math.round(point.x * 10), Math.round(point.z * 10)].join(',')
      if (!groups.has(key)) groups.set(key, { point, legs: [] })
      groups.get(key)!.legs.push({
        angle: Math.atan2(sign * point.dz, sign * point.dx),
        at,
        end,
        lift: 0.028 + r.width * 0.0004,
        halfWidth: r.width / 2,
        length: r.length,
      })
    }
  for (const { point, legs } of groups.values()) {
    legs.sort((a, b) => a.angle - b.angle)
    for (let i = 0; i < legs.length; i++) connect(point, legs[i], legs[(i + 1) % legs.length])
  }
}
