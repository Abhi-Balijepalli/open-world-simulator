import type { Building } from './buildings'
import { blocks } from './curbFixtures.ts'
import type { Point } from './world.ts'

type Site = Pick<Building, 'ring' | 'windows' | 'base' | 'x' | 'z' | 'h' | 'w' | 'd' | 'hp'>
type Lamp = Point & { y: number }

// Sample only the open inspector. Use distance to the nearest façade so
// wide blocks count even when the center of their footprint is far away.
export function blockStats(buildings: Site[], lamps: Lamp[], eye: Lamp) {
  let standing = 0,
    damaged = 0,
    entries = 0,
    displays = 0,
    lights = 0
  const near = (p: Point) => (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2
  for (const b of buildings) {
    if (Math.abs(b.x - eye.x) > b.w * 0.5 + 70 || Math.abs(b.z - eye.z) > b.d * 0.5 + 70) continue
    const delta = Math.max(0, eye.y - b.base - b.h, b.base - eye.y)
    if (delta > 70 || !blocks(eye, b, Math.sqrt(4900 - delta * delta))) continue
    if (b.hp < 3) damaged++
    if (!b.hp) continue
    standing++
    if (b.hp === 3)
      for (const pane of b.windows ?? []) {
        if (near(pane) + (eye.y - b.base) ** 2 > 4900) continue
        if (pane.house) entries++
        else displays++
      }
  }
  for (const p of lamps) if (near(p) + (p.y - eye.y) ** 2 < 4900) lights++
  return { standing, damaged, entries, displays, lights }
}
