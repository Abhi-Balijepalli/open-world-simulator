import { relief, atlasLabels } from './cityChart'
import { cos30 } from './elevation'
import { bounds, margin, perimeterPoints } from './flightArea'
import { mainDestinations, northSites, destinations as sites } from './viewpoints'
import type { Building } from './buildings'
import { sheet, surface, activeStreets as streets } from './streets'
import { mapBlocks, miniLabels } from './chartLayers'
import { shorelines, terrainHeight, rad, type Player } from './world'
import * as T from 'three'

const ctx = (id: string) => (document.getElementById(id) as HTMLCanvasElement).getContext('2d')!
const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
let lastHeading = Infinity
export function compass(p: Player) {
  const a = (p.yaw / rad + 150 + 360) % 360
  if (Math.abs(lastHeading - a) < 0.05 && Math.round(lastHeading) === Math.round(a)) return
  lastHeading = a
  const c = ctx('compass')
  c.clearRect(0, 0, 920, 112)
  c.shadowColor = '#082636'
  c.shadowBlur = 4
  c.fillStyle = 'white'
  c.textAlign = 'center'
  for (let i = Math.round(a) - 60; i < a + 60; i++) {
    if (i % 5) continue
    const x = 460 + (i - a) * 8
    c.fillRect(x, 78, 2, i % 15 === 0 ? 20 : 10)
    if (i % 15 === 0) {
      c.font = i % 45 === 0 ? 'bold 31px sans-serif' : '22px sans-serif'
      c.fillText(i % 45 === 0 ? names[((i + 360) % 360) / 45] : String((i + 360) % 360), x, 61)
    }
  }
  document.getElementById('degree')!.textContent = (Math.round(a) % 360) + '°'
}

let cached: HTMLCanvasElement | undefined
export let streetTarget:
  { name: string; x: number; z: number; h: number; place?: boolean } | undefined
export function followPlace({
  name,
  x,
  z,
  h = 0,
}: {
  name: string
  x: number
  z: number
  h?: number
}) {
  streetTarget = { name, x, z, h, place: true }
}
export function followStreet(name: string, p: Player) {
  streetTarget = undefined
  let best = Infinity
  for (const road of streets) {
    if (road.name !== name) continue
    const a = road.points[0],
      b = road.points.at(-1)!
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2,
      d = Math.hypot(x - p.x, z - p.z) + (margin({ x, z }).distance < 0 ? 20000 : 0)
    if (d < best) {
      best = d
      streetTarget = { name, x, z, h: 0 }
    }
  }
  return streetTarget
}
function labelRoads(c: CanvasRenderingContext2D, scale: number, rotation: number) {
  const used = new Set<string>()
  const placed: { x: number; z: number }[] = []
  const t = c.getTransform()
  for (const road of streets) {
    if (used.has(road.name) || (!streetTarget && road.width < 13)) continue
    const a = road.points[0],
      b = road.points.at(-1)!
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2
    const pt = t.transformPoint({ x, y: z })
    if (pt.x < 90 || pt.x > 1100 || pt.y < 55 || pt.y > 1030) continue
    if (placed.some((q) => Math.hypot(q.x - x, q.z - z) * scale < 185)) continue
    if (sites.some((q) => Math.hypot(q.x - x, q.z - z) * scale < 150)) continue
    placed.push({ x, z })
    used.add(road.name)
    c.save()
    c.translate(x, z)
    let angle = Math.atan2(b.z - a.z, b.x - a.x)
    if (Math.cos(angle + rotation) < 0) angle += Math.PI
    c.rotate(angle)
    c.scale(1 / scale, 1 / scale)
    c.font = 'bold 22px sans-serif'
    c.textAlign = 'center'
    c.fillStyle = '#d2e6f0'
    c.strokeStyle = '#0f202a'
    c.lineWidth = 6
    c.strokeText(road.name, 0, 0)
    c.fillText(road.name, 0, 0)
    c.restore()
  }
}
const east = (bounds.east + bounds.west) / 2,
  south = (bounds.north + bounds.south) / 2
const center = { x: east * cos30 - south * 0.5, z: east * 0.5 + south * cos30 }
const width = bounds.east - bounds.west,
  height = bounds.south - bounds.north

function perimeter(c: CanvasRenderingContext2D, scale: number, overview: boolean) {
  c.save()
  c.rotate(Math.PI / 6)
  // In survey coordinates the reachable part of the city is axis aligned.
  c.beginPath()
  c.rect(-28000, -28000, 56000, 56000)
  c.moveTo(perimeterPoints[0][0], perimeterPoints[0][1])
  for (const [e, s] of perimeterPoints) c.lineTo(e, s)
  c.closePath()
  c.fillStyle = '#081c25b0'
  c.fill('evenodd')
  c.strokeStyle = '#a6d6d6a8'
  c.lineWidth = 2 / scale
  c.setLineDash([9 / scale, 10 / scale])
  c.stroke()
  if (overview) {
    c.fillStyle = '#a0ced2'
    c.textAlign = 'center'
    c.font = 'italic 270px sans-serif'
    c.fillText('Elliott Bay', -2900, 1270)
  }
  c.restore()
}
let blocks: ReturnType<typeof mapBlocks> | undefined
let coastline: Path2D | undefined
let lastMini:
  | {
      x: number
      z: number
      angle: number
      scale: number
      version: number
      target: number
      road: typeof streetTarget
    }
  | undefined
export function chart(
  p: Player,
  buildings: Building[],
  target: number,
  large = false,
  version = 0,
) {
  const clearance = p.y - terrainHeight(p.x, p.z)
  const overview = large && !streetTarget
  const c = ctx(large ? 'bigMap' : 'mini')
  const cx = c.canvas.width / 2,
    cy = c.canvas.height / 2
  const scale = overview
    ? Math.min((cx * 2 - 140) / width, (cy * 2 - 130) / height)
    : large
      ? 1.15
      : 0.245 + 0.68 * (1 - T.MathUtils.smoothstep(Math.max(clearance, p.speed * 1.5), 12, 85))
  const focus = large ? (streetTarget ?? center) : p
  if (!large) {
    if (
      lastMini &&
      lastMini.target === target &&
      lastMini.version === version &&
      lastMini.road === streetTarget &&
      Math.abs(lastMini.angle - p.yaw) < 0.002 &&
      Math.abs(lastMini.scale - scale) < 0.001 &&
      Math.hypot(lastMini.x - p.x, lastMini.z - p.z) * scale < 0.36
    )
      return
    lastMini = { x: p.x, z: p.z, angle: p.yaw, scale, version, target, road: streetTarget }
  }
  if (large) {
    const water = c.createLinearGradient(0, 0, c.canvas.width, c.canvas.height)
    water.addColorStop(0, '#124459')
    water.addColorStop(0.48, '#0b5668')
    water.addColorStop(1, '#082936')
    c.fillStyle = water
  } else c.fillStyle = '#094252'
  c.fillRect(0, 0, cx * 2, cy * 2)
  c.save()
  c.translate(cx, cy)
  c.rotate(large ? -Math.PI / 6 : Math.PI - p.yaw)
  c.scale(scale, scale)
  c.translate(-focus.x, -focus.z)
  if (!coastline) {
    coastline = new Path2D()
    for (const ring of shorelines) {
      coastline.moveTo(ring[0].x, ring[0].z)
      for (const pt of ring) coastline.lineTo(pt.x, pt.z)
      coastline.closePath()
    }
  }
  c.fillStyle = '#152932'
  c.fill(coastline, 'evenodd')
  c.strokeStyle = '#72b0ab'
  c.lineWidth = 6
  c.stroke(coastline)
  c.save()
  c.clip(coastline, 'evenodd')
  if (!cached) {
    cached = document.createElement('canvas')
    cached.width = cached.height = 3072
    surface(cached.getContext('2d')!, true)
  }
  c.drawImage(cached, sheet.x, sheet.z, sheet.size, sheet.size)
  c.fillStyle = large ? '#81acb673' : '#8caaa936'
  blocks ??= mapBlocks(buildings)
  blocks(c, focus, (large ? Math.hypot(cx, cy) : cx) / scale, version)
  if (large) {
    relief(c, buildings, version, overview)
    if (streetTarget) labelRoads(c, scale, -Math.PI / 6)
  }
  c.restore()
  perimeter(c, scale, overview)
  if (!large) miniLabels(c, p, scale, Math.PI - p.yaw)
  // The land mask applies to the street texture. A bridge or a business
  // on a pier must keep its route and pin when the center is over water.
  if (streetTarget && !streetTarget.place) {
    c.strokeStyle = '#76ffdc'
    c.lineWidth = 7 / scale
    c.beginPath()
    for (const r of streets) {
      if (r.name !== streetTarget.name) continue
      c.moveTo(r.points[0].x, r.points[0].z)
      for (const pt of r.points) c.lineTo(pt.x, pt.z)
    }
    c.stroke()
  }
  if (large) atlasLabels(c, target, streetTarget)
  else
    sites.forEach((s, i) => {
      const northern = i >= sites.length - northSites.length
      if (i >= mainDestinations && !northern && target !== i) return
      if (
        target >= mainDestinations &&
        target < sites.length - northSites.length &&
        (i === 0 || i === 4)
      )
        return
      c.save()
      c.translate(s.x, s.z)
      c.scale(1 / scale, 1 / scale)
      c.rotate(Math.PI / 4)
      c.fillStyle = !streetTarget && target === i ? '#6effd9' : '#f6f7f5'
      c.fillRect(-5, -5, 10, 10)
      c.restore()
    })
  if (streetTarget && (large || streetTarget.place)) {
    c.save()
    c.translate(streetTarget.x, streetTarget.z)
    c.rotate(Math.PI / 6)
    c.scale(1 / scale, 1 / scale)
    c.beginPath()
    c.arc(0, 0, large ? 11 : 9, 0, Math.PI * 2)
    c.strokeStyle = '#052c37'
    c.lineWidth = 5
    c.stroke()
    c.fillStyle = '#76ffdc'
    c.fill()
    if (large) {
      c.textAlign = 'center'
      c.font = '600 32px "Barlow Condensed", sans-serif'
      const width = Math.min(354, c.measureText(streetTarget.name).width) + 24
      c.beginPath()
      c.roundRect(-width / 2, -65, width, 44, 8)
      c.fill()
      c.fillStyle = '#062925'
      c.fillText(streetTarget.name, 0, -33, width - 24)
    }
    c.restore()
  }
  c.translate(p.x, p.z)
  c.rotate(p.yaw + Math.PI)
  c.scale(0.24 / scale, 0.24 / scale)
  c.fillStyle = '#68ffdc33'
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(-245, -415)
  c.lineTo(245, -415)
  c.fill()
  c.beginPath()
  c.moveTo(0, -79)
  c.lineTo(54, 58)
  c.lineTo(0, 34)
  c.lineTo(-54, 58)
  c.closePath()
  c.lineWidth = 15
  c.strokeStyle = '#09282c'
  c.stroke()
  c.fillStyle = '#77ffde'
  c.fill()
  c.restore()
  const theta = large ? 0 : p.yaw + 150 * rad
  c.fillStyle = 'white'
  c.font = 'bold 25px sans-serif'
  c.textAlign = 'center'
  c.fillText('N', cx - (cy - 27) * Math.sin(theta), cy - (cy - 27) * Math.cos(theta) + 9)
}
export function track(camera: T.Camera, i: number) {
  const s = streetTarget ?? sites[i],
    v = new T.Vector3(s.x, terrainHeight(s.x, s.z) + s.h + 10, s.z)
  const dist = v.distanceTo(camera.position)
  const label = document.getElementById('poi')!
  v.project(camera)
  label.hidden = v.z > 1 || v.z < 0 || Math.abs(v.x) > 0.85 || v.y > 0.65 || v.y < -0.69
  if (!label.hidden) {
    label.style.left = (v.x + 1) * 50 + '%'
    label.style.top = (1 - v.y) * 50 + '%'
    // Keep the diamond on the landmark and move its text clear of the header.
    const below = (1 - v.y) * innerHeight * 0.5 < 136
    label.classList.toggle('below', below)
    // On short screens the label can flip down over the sight. Move only
    // the text aside and let the crosshair take over a coincident pin.
    const dx = v.x * innerWidth * 0.5
    const dy = ((camera.userData.reticleY ?? 0) - v.y) * innerHeight * 0.5
    const near = Math.abs(dx) < 145 && Math.abs(dy + (below ? 26 : -40)) < 54
    label.classList.toggle('beside', near)
    label.classList.toggle('west', near && dx < 0)
    label.classList.toggle('aligned', Math.hypot(dx, dy - 7.5) < 38)
  }
  const text = label.querySelector('span')!
  if (text.firstChild?.nodeValue !== s.name)
    text.replaceChildren(s.name, document.createElement('em'))
  const range = text.lastElementChild!
  const reading = dist < 1000 ? Math.round(dist) + ' m' : (dist / 1000).toFixed(1) + ' km'
  if (range.textContent !== reading) range.textContent = reading
}
