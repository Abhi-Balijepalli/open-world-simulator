import { Color, ShapeGeometry } from 'three'
import { FontLoader, type FontData } from 'three/examples/jsm/loaders/FontLoader.js'
import helvetiker from 'three/examples/fonts/helvetiker_bold.typeface.json' with { type: 'json' }
import type { Point } from './world.ts'

type Batch = { positions: number[]; uv: number[]; colors: number[]; faces: number[][] }
const typeface = new FontLoader().parse(helvetiker as FontData)

// Cut solid letters from the bundled outline font once at district build.
// They share the host's damage range and unlit trim draw in both renderers.
export function lettering(
  g: Batch,
  label: string,
  center: Point & { y: number },
  normal: Point,
  width: number,
  height: number,
  ink = 0xfff4df,
  curveSegments = 4,
) {
  const length = Math.hypot(normal.x, normal.z)
  if (!length || !label.trim() || width <= 0 || height <= 0) return
  const text = new ShapeGeometry(typeface.generateShapes(label, 1), curveSegments)
  text.computeBoundingBox()
  const { min, max } = text.boundingBox!
  const start = g.positions.length / 3
  const tint = new Color(ink)
  const positions = text.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const u = ((positions.getX(i) - min.x) / (max.x - min.x) - 0.5) * width
    const v = ((positions.getY(i) - min.y) / (max.y - min.y) - 0.5) * height
    g.positions.push(
      center.x + (u * normal.z) / length,
      center.y + v,
      center.z - (u * normal.x) / length,
    )
    g.colors.push(tint.r, tint.g, tint.b)
    g.uv.push(0, 0)
  }
  const index = text.getIndex()!
  for (let i = 0; i < index.count; i++) g.faces[6].push(start + index.getX(i))
  text.dispose()
}
