// Reuse the original vertices so the elevation, normals, UVs and coastline
// stay in a single buffer. A coarse cell at a fine edge gets a fan containing
// each intermediate edge vertex. No skirts or cracks at tile boundaries.
export function terrainIndices(
  nx: number,
  nz: number,
  source: number[],
  positions: Float32Array,
  stride: 2 | 4,
  city: boolean,
) {
  const pitch = nx + 1
  const present = new Uint8Array(pitch * nz)
  for (let j = 0; j < source.length; j += 6) present[source[j]] = 1
  const cols = Math.ceil(nx / stride)
  const rows = Math.ceil(nz / stride)
  const simple = new Uint8Array(cols * rows)
  for (let z = 0; z + stride <= nz; z += stride) {
    for (let x = 0; x + stride <= nx; x += stride) {
      let complete = true,
        min = Infinity,
        max = -Infinity
      for (let v = 0; v <= stride; v++) {
        for (let u = 0; u <= stride; u++) {
          const index = (v + z) * pitch + x + u
          if (u < stride && v < stride && !present[index]) complete = false
          const y = positions[3 * index + 1]
          min = Math.min(min, y)
          max = Math.max(max, y)
        }
      }
      // Leave nested cutouts, sea-level crossings and high peaks untouched.
      if (!complete || (city ? min <= 3 : min <= 0 && max >= 0) || max > 1100) continue
      // Retain crests that would drop below the four sampled corners.
      // A steep, continuous grade still gets the normal distance reduction.
      if (city) {
        const first = 3 * (z * pitch + x) + 1
        const last = first + 3 * stride * pitch
        const highestCorner = Math.max(
          positions[first],
          positions[first + 3 * stride],
          positions[last],
          positions[last + 3 * stride],
        )
        if (max - highestCorner > 0.75) continue
      }
      simple[(z / stride) * cols + x / stride] = 1
    }
  }
  const out: number[] = []
  for (let z = 0; z < nz; z += stride) {
    for (let x = 0; x < nx; x += stride) {
      const cell = (z / stride) * cols + x / stride
      if (!simple[cell]) {
        for (let v = z; v < Math.min(nz, z + stride); v++)
          for (let u = x; u < Math.min(nx, x + stride); u++) {
            const i = v * pitch + u
            if (present[i]) out.push(i, i + pitch, i + 1, i + 1, i + pitch, i + pitch + 1)
          }
        continue
      }
      const a = z * pitch + x,
        b = a + stride * pitch,
        c = b + stride,
        d = a + stride
      const left = x > 0 && simple[cell - 1]
      const right = x + stride < nx && simple[cell + 1]
      const top = z > 0 && simple[cell - cols]
      const bottom = z + stride < nz && simple[cell + cols]
      if (left && right && top && bottom) {
        out.push(a, b, d, d, b, c)
      } else {
        const mid = (a + c) / 2
        function connect(start: number, end: number, step: number) {
          for (let i = start; i !== end; i += step) out.push(mid, i, i + step)
        }
        connect(a, b, left ? b - a : pitch)
        connect(b, c, bottom ? c - b : 1)
        connect(c, d, right ? d - c : -pitch)
        connect(d, a, top ? a - d : -1)
      }
    }
  }
  return out
}

export function terrainStride(region: string, distance: number, quality: number) {
  if (region === 'ranges') return quality < 2 ? 4 : quality === 2 ? 2 : 1
  if (region === 'sound') {
    if (distance < [1100, 1900, 3100, 5200][quality]) return 1
    return quality < 2 ? 4 : 2
  }
  if ((region !== 'city' && region !== 'north') || distance < [760, 1180, 1610, 2600][quality])
    return 1
  return quality === 0 && distance > 2200 ? 4 : 2
}
