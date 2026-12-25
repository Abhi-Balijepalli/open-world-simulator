import * as T from 'three'

// Districts are packed once. Write each material directly into its final
// range, avoiding a large flattened JS array and a scan to infer its type.
export function districtIndices(g: T.BufferGeometry, faces: number[][]) {
  const count = faces.reduce((n, group) => n + group.length, 0)
  // WebGL reserves 65535 for primitive restart.
  const index =
    g.getAttribute('position').count > 65535 ? new Uint32Array(count) : new Uint16Array(count)
  let start = 0
  for (let material = 0; material < faces.length; material++) {
    const group = faces[material]
    if (!group.length) continue
    g.addGroup(start, group.length, material)
    index.set(group, start)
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
