import type { Point } from './world.ts'

export type RoofBatch = { positions: number[]; uv: number[]; colors: number[]; faces: number[][] }
export type Tint = [number, number, number]

// Chimneys and stepped cornices use the same flared coping. Their base
// rectangles also serve as the narrow-phase contact ring for each level.
export function cappedBrick(
  g: RoofBatch,
  world: (u: number, v: number) => Point,
  w: number,
  d: number,
  base: number,
  top: number,
  brick: Tint,
  stone: Tint,
) {
  const j = g.positions.length / 3
  const contact: Point[] = []
  const faces = g.faces[5]
  for (const [a, b] of [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ]) {
    const x = a * w * 0.5,
      z = b * d * 0.5
    const foot = world(x, z),
      cap = world(x + a * 0.07, z + b * 0.07)
    contact.push(foot)
    g.positions.push(foot.x, base, foot.z, foot.x, top - 0.1, foot.z, cap.x, top, cap.z)
    g.colors.push(brick[0] * 0.61, brick[1] * 0.61, brick[2] * 0.61, ...brick, ...stone)
    g.uv.push(0, 0, 0, 0, 0, 0)
  }
  for (let n = 0; n < 4; n++)
    for (let k = 0; k < 2; k++) {
      const a = j + n * 3 + k,
        b = j + ((n + 1) % 4) * 3 + k
      faces.push(a, b, a + 1, a + 1, b, b + 1)
    }
  faces.push(j + 2, j + 5, j + 8, j + 2, j + 8, j + 11)
  return contact
}
