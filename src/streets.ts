import roads from '../data/streets.json' with { type: 'json' }
import northRoads from '../data/north-streets.json' with { type: 'json' }
import southRoads from '../data/sodo-streets.json' with { type: 'json' }
import trails from '../data/paths.json' with { type: 'json' }
import { grid, clamp } from './world.ts'

type Point = { x: number; z: number }
type Segment = { a: Point; b: Point; name: string; width: number }
const project = ([lat, lon]: number[]) => grid(lat, lon)
export const streets = (
  [...roads, ...northRoads, ...southRoads] as [string, number, number[][]][]
).map(([name, width, points]) => ({
  name,
  width: clamp(width || (name === 'BALLARD BR' ? 15.2 : 9), 4, 32),
  points: points.map(project),
}))
export const paths = (trails as number[][][]).map((points) => points.map(project))
// Retain source indices for saved flight links. The former carriageway
// beneath the Ocean Pavilion is part of the waterfront promenade today.
// The parallel alignment on the inland side is still Alaskan Way.
export const aquariumWalk = streets.find(
  ({ name, points }) =>
    name === 'ALASKAN WAY' &&
    points.length === 9 &&
    Math.hypot(points[0].x + 228.4, points[0].z - 1483.1) < 0.2 &&
    Math.hypot(points[8].x + 310.2, points[8].z - 1349.1) < 0.2,
)
export const activeStreets = streets.filter((road) => road !== aquariumWalk)
export const streetNames = [...new Set(streets.map((s) => s.name))].sort()
const index = new Map<number, Segment[]>()
function visit(x: number, z: number, d: number, fn: (id: number) => void) {
  for (let i = Math.floor((x - d) / 100); i <= Math.floor((x + d) / 100); i++)
    for (let j = Math.floor((z - d) / 100); j <= Math.floor((z + d) / 100); j++) fn(i * 1000 + j)
}
for (const road of activeStreets) {
  const { name, width, points } = road
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    const segment = { a, b, name, width }
    visit(
      (a.x + b.x) / 2,
      (a.z + b.z) / 2,
      Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z)) * 0.5 + width * 0.5,
      (id) => {
        if (!index.has(id)) index.set(id, [])
        index.get(id)!.push(segment)
      },
    )
  }
}
export function nearby(x: number, z: number, r = 75) {
  let best = r,
    name = '',
    clearance = Infinity
  visit(x, z, r, (id) => {
    for (const s of index.get(id) ?? []) {
      const dx = s.b.x - s.a.x,
        dz = s.b.z - s.a.z
      const u = clamp(((x - s.a.x) * dx + (z - s.a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      const distance = Math.hypot(x - s.a.x - u * dx, z - s.a.z - u * dz)
      if (distance < best) {
        name = s.name
        best = distance
      }
      clearance = Math.min(clearance, distance - s.width / 2)
    }
  })
  return { name, clearance }
}
export function drawStreets(c: CanvasRenderingContext2D, map: boolean) {
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  function trace(points: Point[]) {
    c.moveTo(points[0].x, points[0].z)
    for (let i = 1; i < points.length; i++) c.lineTo(points[i].x, points[i].z)
  }
  c.beginPath()
  for (const p of paths) trace(p)
  c.strokeStyle = map ? '#526865' : '#b6ae9d'
  c.lineWidth = map ? 3 : 2.4
  c.stroke()
  for (const curb of [true, false]) {
    for (const { points, width } of activeStreets) {
      c.strokeStyle = map
        ? curb
          ? '#283942'
          : width >= 13
            ? '#94aeb2'
            : '#617d88'
        : curb
          ? '#c4bcac'
          : '#45484a'
      c.lineWidth = width + (curb ? 5 : 0)
      c.beginPath()
      trace(points)
      c.stroke()
    }
  }
  if (!map) {
    c.beginPath()
    for (const s of activeStreets) if (s.width > 11) trace(s.points)
    c.strokeStyle = '#f5d086'
    c.lineWidth = 0.65
    c.setLineDash([7, 5])
    c.stroke()
  }
  c.restore()
}
// Texture coordinates and chart cache both cover this square in grid meters.
export const sheet = { x: -4000, z: -8600, size: 13200 }
export function surface(c: CanvasRenderingContext2D, map: boolean) {
  const { x, z, size } = sheet
  c.save()
  c.scale(c.canvas.width / size, c.canvas.height / size)
  c.translate(-x, -z)
  c.fillStyle = map ? '#182c35' : '#8d877c'
  c.fillRect(x, z, size, size)
  c.fillStyle = map ? '#24564a' : '#6a7948'
  c.beginPath()
  for (const [lat, lon] of [
    [47.618, -122.3556],
    [47.6235, -122.3556],
    [47.6235, -122.3477],
    [47.6201, -122.3477],
    [47.618, -122.3517],
  ]) {
    const p = grid(lat, lon)
    c.lineTo(p.x, p.z)
  }
  c.closePath()
  c.fill()
  drawStreets(c, map)
  c.restore()
}
