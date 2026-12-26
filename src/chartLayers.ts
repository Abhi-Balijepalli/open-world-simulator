import type { Building } from './buildings'
import type { Point } from './world.ts'
import { activeStreets as streets } from './streets.ts'

// Minimap geometry stays in world metres. Only visit buckets that can be
// on screen, and reuse their paths across camera pans and heading changes.
export function mapBlocks(buildings: Pick<Building, 'x' | 'z' | 'w' | 'd' | 'ring' | 'hp'>[]) {
  const size = 240
  const cells = new Map<number, { lots: typeof buildings; version: number; outline?: Path2D }>()
  let margin = 0
  for (const b of buildings) {
    const key = Math.floor(b.x / size) * 65536 + Math.floor(b.z / size)
    let cell = cells.get(key)
    if (!cell) cells.set(key, (cell = { lots: [], version: -1 }))
    cell.lots.push(b)
    margin = Math.max(margin, b.w * 0.5, b.d * 0.5)
  }
  return (c: CanvasRenderingContext2D, p: Point, radius: number, version: number) => {
    const d = radius + margin
    for (let x = Math.floor((p.x - d) / size); x <= Math.floor((p.x + d) / size); x++)
      for (let z = Math.floor((p.z - d) / size); z <= Math.floor((p.z + d) / size); z++) {
        const cell = cells.get(x * 65536 + z)
        if (!cell) continue
        if (!cell.outline || cell.version !== version) {
          const outline = new Path2D()
          for (const lot of cell.lots) {
            if (!lot.hp) continue
            const ring = lot.ring
            outline.moveTo(ring[0].x, ring[0].z)
            for (let i = 1; i < ring.length; i++) outline.lineTo(ring[i].x, ring[i].z)
            outline.closePath()
          }
          cell.outline = outline
          cell.version = version
        }
        c.fill(cell.outline)
      }
  }
}

// Never lay type across the chord of a bent road. Use the longest
// straight piece on each block and prefer the wider streets when crowded.
function indexLabels() {
  const cells = new Map<
    number,
    { x: number; z: number; name: string; angle: number; span: number; width: number }[]
  >()
  for (const road of streets) {
    const { points, name, width } = road
    if (name.length > 13 || width < 8 || /TUNNEL| RP$|WKWY|WALKWAY|TRL$/.test(name)) continue
    let span = 0,
      x = 0,
      z = 0,
      angle = 0
    for (let j = 1; j < points.length; j++) {
      const a = points[j - 1],
        b = points[j]
      const d = Math.hypot(b.x - a.x, b.z - a.z)
      if (d <= span) continue
      span = d
      x = (a.x + b.x) * 0.5
      z = (a.z + b.z) * 0.5
      angle = Math.atan2(b.z - a.z, b.x - a.x)
    }
    if (span < 40) continue
    const key = Math.floor(x / 400) * 65536 + Math.floor(z / 400)
    let cell = cells.get(key)
    if (!cell) cells.set(key, (cell = []))
    cell.push({ x, z, name, angle, span, width })
  }
  return cells
}

const roads = indexLabels()
export function miniLabels(
  c: CanvasRenderingContext2D,
  focus: Point,
  scale: number,
  rotation: number,
) {
  const range = 160 / scale
  const labels = []
  for (let x = Math.floor((focus.x - range) / 400); x <= Math.floor((focus.x + range) / 400); x++) {
    for (
      let z = Math.floor((focus.z - range) / 400);
      z <= Math.floor((focus.z + range) / 400);
      z++
    ) {
      for (const q of roads.get(x * 65536 + z) ?? []) {
        const distance = Math.hypot(q.x - focus.x, q.z - focus.z) * scale
        if (distance > 147 || distance < 58) continue
        const along =
          ((q.x - focus.x) * Math.cos(q.angle) + (q.z - focus.z) * Math.sin(q.angle)) * scale
        const across = Math.sqrt(Math.max(0, distance * distance - along * along))
        const half = q.name.length * 5.8
        if (Math.hypot(Math.abs(along) + half, across + 11) > 179) continue
        if (across < 42 && Math.abs(along) < half + 37) continue
        if (
          Math.hypot(
            (q.x - focus.x) * scale - Math.sin(Math.PI / 6) * 165,
            (q.z - focus.z) * scale + Math.cos(Math.PI / 6) * 165,
          ) <
          half + 24
        )
          continue
        labels.push(q)
      }
    }
  }
  labels.sort((a, b) => b.width - a.width || b.span - a.span)
  const used: typeof labels = []
  c.save()
  c.font = '600 26px "Barlow Condensed", sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.strokeStyle = '#091c29'
  c.lineWidth = 7
  c.lineJoin = 'round'
  c.fillStyle = '#d9efed'
  for (const q of labels) {
    if (used.some((r) => r.name === q.name || Math.hypot(r.x - q.x, r.z - q.z) * scale < 133))
      continue
    c.save()
    c.translate(q.x, q.z)
    c.rotate(q.angle + (Math.cos(q.angle + rotation) < 0 ? Math.PI : 0))
    c.scale(1 / scale, 1 / scale)
    c.strokeText(q.name, 0, 0, 128)
    c.fillText(q.name, 0, 0, 128)
    c.restore()
    used.push(q)
    if (used.length === 3) break
  }
  c.restore()
}
