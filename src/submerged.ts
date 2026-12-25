import * as T from 'three'

// Clip the same world-space triangles used by the landmark sweeps. A
// support that can block ascent must also be visible from the channel.
// Share one double-sided batch, keeping the dry parts out of the dive view.
export function submergedFaces(data: Float32Array) {
  const xyz: number[] = [],
    uv: number[] = [],
    colors: number[] = []
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  const ab = new T.Vector3(),
    ac = new T.Vector3()
  const points = Array.from({ length: 4 }, () => new T.Vector3())
  let count = 0
  function clip(start: T.Vector3, end: T.Vector3) {
    if (start.y <= 0) points[count++].copy(start)
    if ((start.y < 0 && end.y > 0) || (start.y > 0 && end.y < 0)) {
      const p = points[count++].lerpVectors(start, end, start.y / (start.y - end.y))
      p.y = 0
    }
  }
  for (let i = 0; i < data.length; i += 9) {
    const low = Math.min(data[i + 1], data[i + 4], data[i + 7])
    // Include a flush underside that blocks ascent at the interface.
    if (low >= 0 && Math.max(data[i + 1], data[i + 4], data[i + 7]) > 0) continue
    a.fromArray(data, i)
    b.fromArray(data, i + 3)
    c.fromArray(data, i + 6)
    count = 0
    clip(a, b)
    clip(b, c)
    clip(c, a)
    const normal = ab.subVectors(b, a).cross(ac.subVectors(c, a))
    if (normal.lengthSq() < 1e-10) continue
    const side = Math.max(Math.abs(normal.x), Math.abs(normal.z))
    const flat = side < Math.abs(normal.y)
    for (let k = 2; k < count; k++) {
      for (const p of [points[0], points[k - 1], points[k]]) {
        xyz.push(p.x, p.y, p.z)
        uv.push(
          (flat || Math.abs(normal.z) > Math.abs(normal.x) ? p.x : p.z) * 1.5,
          (flat ? p.z : p.y) * 1.5,
        )
        const growth = T.MathUtils.smoothstep(p.y, -1.8, 0)
        colors.push(0.48 - growth * 0.18, 0.51 + growth * 0.04, 0.45 - growth * 0.13)
      }
    }
  }
  if (!xyz.length) return
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}
