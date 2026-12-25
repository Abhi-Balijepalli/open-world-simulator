import * as T from 'three'

export type LotEnd = { x: number; z: number; trim: number; shop: number }

// Keep each building together while packing the two expensive detail
// materials in smaller cells inside each 740 m district. Only the index
// order changes. The original per-lot vertex spans still drive damage,
// window breaks and repair, and walls still precede trim for the sky probe.
function packCells(
  g: T.BufferGeometry,
  index: Uint16Array | Uint32Array,
  start: number,
  material: 5 | 7,
  faces: number[],
  lots: LotEnd[],
) {
  const cells = new Map<number, number[]>()
  const slices = material === 5 ? 3 : 4
  let from = 0
  for (const lot of lots) {
    const end = material === 5 ? lot.trim : lot.shop
    if (end === from) continue
    const col = Math.floor((lot.x * slices) / 740)
    const row = Math.floor((lot.z * slices) / 740)
    // Rows and columns in a district span at most `slices` consecutive values.
    const key = row * slices + col
    let spans = cells.get(key)
    if (!spans) cells.set(key, (spans = []))
    spans.push(from, end)
    from = end
  }
  for (const spans of cells.values()) {
    const begin = start
    for (let i = 0; i < spans.length; i += 2) {
      for (let j = spans[i]; j < spans[i + 1]; j++) index[start++] = faces[j]
    }
    g.addGroup(begin, start - begin, material)
  }
}

// Districts are packed once. Write each material directly into its final
// range, avoiding a large flattened JS array and a scan to infer its type.
export function districtIndices(g: T.BufferGeometry, faces: number[][], lots?: LotEnd[]) {
  const count = faces.reduce((n, group) => n + group.length, 0)
  // WebGL reserves 65535 for primitive restart.
  const index =
    g.getAttribute('position').count > 65535 ? new Uint32Array(count) : new Uint16Array(count)
  let start = 0
  for (let material = 0; material < faces.length; material++) {
    const group = faces[material]
    if (!group.length) continue
    if (lots && (material === 5 || material === 7)) {
      packCells(g, index, start, material, group, lots)
    } else {
      g.addGroup(start, group.length, material)
      index.set(group, start)
    }
    start += group.length
  }
  g.setIndex(new T.BufferAttribute(index, 1))
}

// Same area weighting, winding and float32 accumulation as Three's
// computeVertexNormals. District vertices are always tightly packed xyz.
// Work on the arrays directly for the millions of indexed triangles.
export function districtNormals(g: T.BufferGeometry) {
  const index = g.getIndex()!.array
  const p = g.getAttribute('position').array
  const n = new Float32Array(p.length)
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i],
      b = 3 * index[i + 1],
      c = 3 * index[i + 2]
    const u = p[c] - p[b],
      v = p[c + 1] - p[b + 1],
      w = p[c + 2] - p[b + 2]
    const x = p[a] - p[b],
      y = p[a + 1] - p[b + 1],
      z = p[a + 2] - p[b + 2]
    const nx = v * z - w * y,
      ny = w * x - u * z,
      nz = u * y - v * x
    n[a] += nx
    n[a + 1] += ny
    n[a + 2] += nz
    n[b] += nx
    n[b + 1] += ny
    n[b + 2] += nz
    n[c] += nx
    n[c + 1] += ny
    n[c + 2] += nz
  }
  for (let i = 0; i < n.length; i += 3) {
    const x = n[i],
      y = n[i + 1],
      z = n[i + 2]
    const inv = 1 / (Math.sqrt(x * x + y * y + z * z) || 1)
    n[i] = x * inv
    n[i + 1] = y * inv
    n[i + 2] = z * inv
  }
  g.setAttribute('normal', new T.BufferAttribute(n, 3))
}
