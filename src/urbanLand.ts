import { land, shorelines } from './world.ts'

// Repeated sidewalk and tree checks can reuse a single land query anywhere
// inside a cell untouched by a shoreline. On the waterfront keep the exact
// polygon test, including piers and holes in the mainland.
const half = 512
const side = half * 2
const cell = (u: number) => Math.floor(u / 32) + half
const cells = new Int8Array(side * side)
for (const ring of shorelines) {
  let a = ring.at(-1)!
  for (const b of ring) {
    const x0 = Math.max(0, cell(Math.min(a.x, b.x)))
    const x1 = Math.min(side - 1, cell(Math.max(a.x, b.x)))
    const z0 = Math.max(0, cell(Math.min(a.z, b.z)))
    const z1 = Math.min(side - 1, cell(Math.max(a.z, b.z)))
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) cells[z * side + x] = 2
    a = b
  }
}
export function urbanLand(x: number, z: number) {
  const i = cell(x),
    j = cell(z)
  if (i < 0 || i >= side || j < 0 || j >= side) return land(x, z)
  const k = j * side + i
  if (cells[k] === 2) return land(x, z)
  if (!cells[k]) cells[k] = land(x, z) ? 1 : -1
  return cells[k] === 1
}
