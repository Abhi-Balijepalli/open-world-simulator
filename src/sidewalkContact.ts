import type { BufferGeometry } from 'three'

// Each pavement triangle has already been clipped against the terrain grid.
// A small horizontal bin therefore covers only a few patches. Keep references
// to the actual float32 render buffers, including the ramp and miter vertices.
const cell = (a: number) => Math.floor(a / 6)
export function pavementIndex(geometry: BufferGeometry) {
  const p = geometry.getAttribute('position').array
  const faces = geometry.getIndex()!.array
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity
  for (let i = 0; i < p.length; i += 3) {
    x0 = Math.min(x0, p[i])
    z0 = Math.min(z0, p[i + 2])
    x1 = Math.max(x1, p[i])
    z1 = Math.max(z1, p[i + 2])
  }
  if (!faces.length) return (_x: number, _z: number, base: number) => base
  const west = cell(x0),
    north = cell(z0)
  const width = cell(x1) - west + 1,
    rows = cell(z1) - north + 1
  const offsets = new Uint32Array(width * rows + 1)
  // Count references, prefix-sum the bin ends, then write backwards.
  // Each end becomes its corresponding start, leaving one final sentinel.
  function distribute(entries?: Uint32Array) {
    for (let i = 0; i < faces.length; i += 3) {
      const a = 3 * faces[i],
        b = 3 * faces[i + 1],
        c = 3 * faces[i + 2]
      const ax = p[a],
        az = p[a + 2],
        bx = p[b],
        bz = p[b + 2],
        cx = p[c],
        cz = p[c + 2]
      // Curb walls and collapsed slivers cannot support a downward contact.
      if (Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) < 1e-10) continue
      const left = cell(Math.min(ax, bx, cx)) - west,
        right = cell(Math.max(ax, bx, cx)) - west
      const top = cell(Math.min(az, bz, cz)) - north,
        bottom = cell(Math.max(az, bz, cz)) - north
      for (let r = top; r <= bottom; r++)
        for (let j = r * width + left; j <= r * width + right; j++) {
          if (entries) entries[--offsets[j]] = i
          else offsets[j]++
        }
    }
  }
  distribute()
  for (let i = 1; i < offsets.length; i++) offsets[i] += offsets[i - 1]
  const entries = new Uint32Array(offsets[offsets.length - 1])
  distribute(entries)
  return (x: number, z: number, base: number) => {
    const i = cell(x) - west,
      j = cell(z) - north
    if (i < 0 || i >= width || j < 0 || j >= rows) return base
    const bin = j * width + i
    // Choose the highest surface wherever the asphalt, pavement or plaza
    // intersect. The query visits one bin and allocates nothing per step.
    for (let k = offsets[bin]; k < offsets[bin + 1]; k++) {
      const id = entries[k]
      const a = 3 * faces[id],
        b = 3 * faces[id + 1],
        c = 3 * faces[id + 2]
      const u = x - p[a],
        v = z - p[a + 2]
      const bx = p[b] - p[a],
        bz = p[b + 2] - p[a + 2],
        cx = p[c] - p[a],
        cz = p[c + 2] - p[a + 2]
      const det = bx * cz - bz * cx
      const wb = (u * cz - v * cx) / det,
        wc = (v * bx - u * bz) / det
      if (wb < -1e-8 || wc < -1e-8 || wb + wc > 1 + 1e-8) continue
      const y = p[a + 1] + wb * (p[b + 1] - p[a + 1]) + wc * (p[c + 1] - p[a + 1])
      base = Math.max(base, y)
    }
    return base
  }
}
