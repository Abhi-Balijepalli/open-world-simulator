import { cos30, eastScale, southScale, type Region } from './elevation.ts'
import { streets } from './streets.ts'
import { districtRoads } from './urbanNetwork.ts'
import { land, random, type Point } from './world.ts'

type Line = (typeof streets)[number]

// Each district line retains its source first point. Skip those links in
// this second pass so close-range geometry owns the sidewalk and asphalt.
const modeled = new Set(districtRoads().map((r) => r.pieces[0].a))

export function surfaceLink(road: Line) {
  if (modeled.has(road.points[0])) return false
  if (
    /TUNNEL| RP$|OVERPASS|WKWY|WALKWAY|TRL$|AUGUST WILSON|SR99|DOCK (ACCESS|EXIT)| LOWER | UPPER /.test(
      road.name,
    )
  )
    return false
  const a = road.points[0],
    b = road.points.at(-1)!
  const x = (a.x + b.x) * 0.5,
    z = (a.z + b.z) * 0.5
  const east = cos30 * x + 0.5 * z,
    south = cos30 * z - 0.5 * x
  // Historic rights of way on the campus are pedestrian space today.
  if (east > -455 && east < 120 && south > -392 && south < 82 && road.name !== 'BROAD ST')
    return false
  return land(x, z)
}
export const surfaceLinks = streets.filter(surfaceLink)

// The contact canvas stores ambient visibility in R. Use its other two
// channels for linear road reflectance (G) and coverage (B). At boundaries
// the rasterizer and mip filter blend both channels with the background.
function ink(light: number) {
  return 'rgb(255 ' + Math.round(light * 255) + ' 255)'
}

function endpoint(p: Point) {
  return Math.round(p.x * 2) * 100000 + Math.round(p.z * 2)
}
function junctions() {
  type Approach = { name: string; half: number; direction: number }
  const nodes = new Map<number, Approach[]>()
  for (const road of streets) {
    if (!modeled.has(road.points[0]) && !surfaceLink(road)) continue
    const { points, width, name } = road
    for (const [p, q] of [
      [points[0], points[1]],
      [points.at(-1)!, points.at(-2)!],
    ]) {
      const group = nodes.get(endpoint(p)) ?? []
      group.push({ name, half: width / 2, direction: Math.atan2(q.z - p.z, q.x - p.x) })
      nodes.set(endpoint(p), group)
    }
  }
  return (name: string, p: Point, q: Point) => {
    const direction = Math.atan2(q.z - p.z, q.x - p.x)
    // Don't put crossings on bends, name changes or artificial splits.
    let inset = 0
    for (const other of nodes.get(endpoint(p)) ?? []) {
      const sine = Math.abs(Math.sin(other.direction - direction))
      if (other.name !== name && sine > 0.5) inset = Math.max(inset, other.half / sine + 1.2)
    }
    return inset
  }
}

const inset = junctions()
export const roadbeds = surfaceLinks.map(({ name, width, points }) => {
  const begin = inset(name, points[0], points[1])
  const end = inset(name, points.at(-1)!, points.at(-2)!)
  const length = points.reduce(
    (sum, p, i) => sum + (i ? Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0),
    0,
  )
  return { name, width, points, begin, end, length }
})
export function paintStreets(c: CanvasRenderingContext2D, g: Region) {
  c.save()
  c.scale(1 / eastScale, 1 / southScale)
  c.rotate(-Math.PI / 6)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const links = roadbeds.filter(({ points }) =>
    points.some((p) => {
      const e = (p.x * cos30 + p.z * 0.5) / eastScale,
        s = (p.z * cos30 - p.x * 0.5) / southScale
      return e >= g.x - 200 && e <= g.right + 200 && s >= g.z - 200 && s <= g.bottom + 200
    }),
  )
  // Paint complete layers. Crossing roadbeds cut through both aprons.
  const layers = [
    [6.2, 0.085],
    [5.6, 0.42],
    [1.15, 0.65],
    [0.36, 0.048],
    [0, 0.127],
  ]
  for (const [extra, light] of layers) {
    for (const { points, width } of links) {
      const start = points[0]
      c.beginPath()
      c.moveTo(start.x, start.z)
      for (let i = 1; i < points.length; i++) c.lineTo(points[i].x, points[i].z)
      c.lineWidth = width + extra
      c.strokeStyle = ink(
        extra ? light : light + 0.017 * Math.sin(start.x * 0.13 + start.z * 0.042),
      )
      c.stroke()
    }
  }
  const lamps: Point[] = []
  c.lineCap = 'butt'
  for (const { points, width, begin: entry, end: exit, length } of links) {
    const a = points[0]
    if (length < entry + exit + 13) continue
    const rand = random(Math.round(a.x * 85873 + a.z * 16383))
    let along = 0
    let lampAt = entry + 4 + rand() * 9
    let side = rand() < 0.5 ? -1 : 1
    for (let j = 1; j < points.length; j++) {
      const p = points[j - 1],
        q = points[j]
      const span = Math.hypot(q.x - p.x, q.z - p.z)
      if (span === 0) continue
      // Alternate curb sides along each arterial. These are inferred pools
      // of light for distant views, independent of modeled campus fixtures.
      while (lampAt < along + span && lampAt < length - exit - 3) {
        const offset = side * (width * 0.5 - 0.92)
        const dx = (q.x - p.x) / span,
          dz = (q.z - p.z) / span
        lamps.push({
          x: p.x + dx * (lampAt - along) - dz * offset,
          z: p.z + dz * (lampAt - along) + dx * offset,
        })
        lampAt += (width >= 12 ? 27 : 42) + rand() * 8
        side *= -1
      }
      const start = Math.max(0, (entry ? entry + 4.8 : 0) - along)
      const end = Math.min(span, length - (exit ? exit + 4.8 : 0) - along)
      c.save()
      c.translate(p.x, p.z)
      c.rotate(Math.atan2(q.z - p.z, q.x - p.x))
      if (end > start) {
        const stripe = (offset: number, thickness: number, light: number) => {
          c.fillStyle = ink(light)
          c.fillRect(start, offset - thickness * 0.5, end - start, thickness)
        }
        if (width >= 9.6) stripe(0, 0.34, 0.72)
        for (const side of [-1, 1]) {
          stripe(side * (width * 0.5 - 0.46), 0.19, 0.72)
          if (width < 12.7) continue
          c.fillStyle = ink(0.68)
          for (let t = start + ((10 - ((along + start) % 10)) % 10); t < end; t += 10)
            c.fillRect(t, side * 3.37 - 0.085, Math.min(end - t, 3.9), 0.17)
        }
      }
      if (width >= 10.4) {
        c.fillStyle = ink(0.68)
        for (const crossing of [entry ? entry + 1.65 : -1, exit ? length - exit - 1.65 : -1]) {
          const local = crossing - along
          if (local < 0 || local >= span) continue
          for (let lateral = -width * 0.5 + 0.5; lateral < width * 0.5 - 0.5; lateral += 1.21)
            c.fillRect(local - 1.425, lateral, 2.85, 0.51)
        }
      }
      c.restore()
      along += span
    }
  }
  // Store the falloff in inverse alpha. The straight-colour texture upload
  // keeps all three surface channels available to the terrain shader.
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 48
  const ctx = stamp.getContext('2d')!
  const glow = ctx.createRadialGradient(24, 24, 0, 24, 24, 24)
  glow.addColorStop(0, '#000000bf')
  glow.addColorStop(0.18, '#0000006f')
  glow.addColorStop(0.58, '#00000021')
  glow.addColorStop(1, '#00000000')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 48, 48)
  c.globalCompositeOperation = 'destination-out'
  for (const p of lamps) c.drawImage(stamp, p.x - 13, p.z - 13, 26, 26)
  c.restore()
}
