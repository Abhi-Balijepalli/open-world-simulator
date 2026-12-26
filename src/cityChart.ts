import type { Business } from './businesses.ts'
import type { Building } from './buildings'
import type { Point } from './world.ts'
import { survey } from './flightArea.ts'
import { destinations } from './viewpoints.ts'
import { matches } from './directory.ts'
import { stadiumSites } from './sodo.ts'

// Only render raised profiles in the open atlas. Cache the expensive
// citywide pass until structural damage changes the building outlines.
let overview: HTMLCanvasElement | undefined
let revision = -1
export function relief(
  ctx: CanvasRenderingContext2D,
  lots: Building[],
  version: number,
  whole: boolean,
) {
  const transform = ctx.getTransform()
  function composite(layer: HTMLCanvasElement) {
    ctx.save()
    ctx.resetTransform()
    ctx.drawImage(layer, 0, 0)
    ctx.restore()
  }
  if (whole && overview && revision === version) return composite(overview)
  const canvas = whole ? document.createElement('canvas') : ctx.canvas
  if (whole) {
    overview = canvas
    revision = version
    canvas.width = ctx.canvas.width
    canvas.height = ctx.canvas.height
  }
  const c = canvas.getContext('2d')!
  c.save()
  c.resetTransform()
  const scale = Math.hypot(transform.a, transform.b)
  const profiles = []
  const project = (p: Point) => ({
    x: p.x * transform.a + p.z * transform.c + transform.e,
    y: p.x * transform.b + p.z * transform.d + transform.f,
  })
  for (const lot of lots) {
    if (!lot.hp || lot.h < (whole ? 14 : 3)) continue
    const { x, y } = project(lot)
    const pad = (lot.w + lot.d + lot.h) * scale
    if (x < -pad || y < -pad || x > canvas.width + pad || y > canvas.height + pad) continue
    profiles.push({ y, lot })
  }
  profiles.sort((a, b) => a.y - b.y)
  for (const { lot } of profiles) {
    const height = lot.h * scale * (whole ? 0.94 : 0.48)
    const ring = lot.ring.map(project)
    const roof = new Path2D()
    const walls = [new Path2D(), new Path2D()]
    const dx = height * 0.18
    // Culling the far side avoids opposite windings cutting transparent
    // holes through tall towers. The input rings can run in either direction.
    let area = 0
    let prev = ring[ring.length - 1]
    for (const p of ring) {
      area += prev.x * p.y - p.x * prev.y
      prev = p
    }
    for (const p of ring) {
      const wx = p.x - prev.x,
        wy = p.y - prev.y
      if (area * (wx * height + wy * dx) < 0) {
        const face = walls[Math.abs(wy) > Math.abs(wx) ? 1 : 0]
        face.moveTo(prev.x, prev.y)
        face.lineTo(p.x, p.y)
        face.lineTo(p.x + dx, p.y - height)
        face.lineTo(prev.x + dx, prev.y - height)
        face.closePath()
      }
      roof.lineTo(p.x + dx, p.y - height)
      prev = p
    }
    roof.closePath()
    const tower = lot.h >= 48
    c.strokeStyle = tower ? '#0c3041' : '#173949'
    c.lineWidth = tower ? 1.3 : 0.75
    c.fillStyle = tower ? '#32788b' : '#31606f'
    c.fill(walls[0])
    c.stroke(walls[0])
    c.fillStyle = tower ? '#59a1ab' : '#47818c'
    c.fill(walls[1])
    c.stroke(walls[1])
    c.fillStyle = tower ? '#ffd99a' : '#73acaf'
    c.fill(roof)
    c.stroke(roof)
  }
  // The stadium shells replace their footprint records, so the city
  // layer would otherwise leave both fields blank. Draw in local metres.
  for (const [i, site] of stadiumSites.entries()) {
    const { x, y } = project(site)
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    c.fillStyle = '#215360'
    c.strokeStyle = '#81b9b6'
    c.lineWidth = 9
    c.beginPath()
    c.roundRect(-105, -108, 210, 216, i ? 59 : 86)
    c.fill()
    c.stroke()
    c.fillStyle = '#39957a'
    c.strokeStyle = '#cde8e2'
    c.lineWidth = 1.5
    if (i === 0) {
      c.fillRect(-31, -59, 62, 118)
      c.strokeRect(-24.4, -54.86, 48.8, 109.72)
      for (let j = -5; j <= 5; j++) c.fillRect(-24.4, j * 9.144, 48.8, 0.9)
      for (const side of [-1, 1]) {
        c.beginPath()
        c.ellipse(side * 68, 0, 22, 85, 0, 0, 2 * Math.PI)
        c.fillStyle = '#719aa5'
        c.fill()
        c.stroke()
      }
    } else {
      c.translate(-34.3, 31.5)
      c.rotate(0.074)
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(0, -101)
      c.quadraticCurveTo(111, -109, 99, 0)
      c.closePath()
      c.fill()
      c.stroke()
      c.strokeStyle = '#e8be85'
      c.lineWidth = 5
      c.strokeRect(0, -27.43, 27.43, 27.43)
    }
    c.restore()
  }
  c.restore()
  if (whole) composite(canvas)
}

// Offsets are in 1200 × 1080 chart pixels. Long leaders separate the
// clusters along the piers and stadiums without moving their real anchors.
const anchors: [string, number, number][] = [
  ['Ballard Locks', -70, 48],
  ['Ballard', 70, -28],
  ['Ballard Bridge', 88, 14],
  ['Interbay', -92, 15],
  ['The Pioneer Collective', 130, 17],
  ['Slate Apartments', 165, 22],
  ['Elliott Bay Park', -128, -39],
  ['Space Needle', 112, -30],
  ['Pike Place Market', -130, -51],
  ['Seattle Aquarium', -144, 0],
  ['Great Wheel', -136, 40],
  ['Columbia Center', 66, 1],
  ['Lumen Field', 72, -10],
  ['T-Mobile Park', 68, 19],
]
const hitAreas: { x: number; y: number; w: number; name: string; shop?: Business }[] = []
export function chartLocation(x: number, y: number) {
  return hitAreas.find((p) => Math.abs(p.y - y) < 23 && x >= p.x && x <= p.x + p.w)
}
export function atlasLabels(c: CanvasRenderingContext2D, target: number, focus?: Point) {
  const t = c.getTransform()
  hitAreas.length = 0
  c.save()
  c.resetTransform()
  c.lineJoin = 'round'
  c.textBaseline = 'middle'
  const ruler = Math.hypot(t.a, t.b) * (focus ? 100 : 1000)
  c.fillStyle = '#081f2def'
  c.beginPath()
  c.roundRect(24, 995, ruler + 54, 65, 12)
  c.fill()
  c.fillStyle = '#c5e4ea'
  c.font = '600 26px "Barlow Condensed", sans-serif'
  c.textAlign = 'center'
  c.fillText(focus ? '100 m' : '1 km', 51 + ruler / 2, 1019)
  c.textAlign = 'left'
  c.fillRect(51, 1043, ruler, 3)
  for (const x of [51, 51 + ruler]) c.fillRect(x - 1.5, 1033, 3, 13)
  const occupied = [{ x: 24, y: 1024, w: ruler + 54 }]
  function label(pt: Point, name: string, dx: number, dy: number, active = false, shop?: Business) {
    const { x, y } = t.transformPoint({ x: pt.x, y: pt.z })
    if (x < 0 || x > 1200 || y < 0 || y > 1080) return
    c.font = (shop ? '600 26px' : '600 32px') + ' "Barlow Condensed", sans-serif'
    const w = Math.min(316, c.measureText(name).width) + 24
    const l = Math.min(1192 - w, Math.max(8, x + dx - (dx < 0 ? w : 0)))
    const top = Math.max(25, Math.min(1050, y + dy))
    if (
      !active &&
      occupied.some((p) => Math.abs(p.y - top) < 42 && p.x < l + w + 8 && l < p.x + p.w + 8)
    )
      return
    occupied.push({ x: l, y: top, w })
    const tint = active ? '#72ffda' : shop ? '#ffdb9a' : '#d7eff3'
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + Math.sign(dx) * Math.min(Math.abs(dx) * 0.7, Math.abs(dy)), top)
    c.lineTo(dx < 0 ? l + w : l, top)
    c.strokeStyle = '#0c2731'
    c.lineWidth = 6
    c.stroke()
    c.strokeStyle = active ? '#72ffda' : '#83b6c6'
    c.lineWidth = 2
    c.stroke()
    c.beginPath()
    c.arc(x, y, active ? 9 : 6, 0, Math.PI * 2)
    c.fillStyle = tint
    c.fill()
    c.lineWidth = 3
    c.strokeStyle = '#0c2634'
    c.stroke()
    c.beginPath()
    c.roundRect(l, top - 20, w, 40, 8)
    c.fillStyle = active ? tint : '#081f2df0'
    c.fill()
    c.fillStyle = active ? '#0a2b33' : tint
    c.fillText(name, l + 12, top, 316)
    hitAreas.push({ x: l - 5, y: top, w: w + 10, name, shop })
  }
  if (focus) {
    occupied.push({ x: 409, y: 495, w: 382 })
    for (const { shop, distance } of matches('', focus, 90)) {
      if (distance < 65 || distance > 510) continue
      label(shop, shop.name, survey(shop).east < survey(focus).east ? -38 : 38, -17, false, shop)
    }
  } else {
    const current = destinations[target]
    const [, dx, dy] = anchors.find(([name]) => name === current.name) ?? ['', 84, 6]
    label(current, current.name, dx, dy, true)
    for (const [name, x, y] of anchors) {
      const pt = destinations.find((s) => s.name === name)
      if (pt && pt !== current) label(pt, name, x, y)
    }
  }
  c.restore()
}
