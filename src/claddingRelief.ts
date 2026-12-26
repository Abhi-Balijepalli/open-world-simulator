// The two existing cladding photos each supply a single linear RGBA
// texture. Store signed tangent slopes, diffuse gain and roughness together
// so mipmapping averages the relief away as a building recedes.
const linear = Float32Array.from({ length: 256 }, (_, i) => {
  const s = i / 255
  return s < 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
})

export const boards = 14

export function claddingRelief(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  siding: boolean,
) {
  const tone = new Float32Array(width * height)
  for (let i = 0, p = 0; i < tone.length; i++, p += 4)
    tone[i] =
      0.18 * linear[source[p]] + 0.72 * linear[source[p + 1]] + 0.1 * linear[source[p + 2]]

  // The grain in the siding is dark. Cast concrete has a paler, narrower
  // range around its mean. Keep each wall's average gain near one so that
  // the material does not replace mapped paint colors.
  const gain = siding ? 11.9 : 5.12
  const offset = siding ? 0.395 : -0.4
  const matte = siding ? 0.726 : 0.819
  const sx = siding ? 8.8 : 7.8
  const sy = siding ? 7.2 : 3.9
  // Write back over the source pixels. DataTexture starts at the bottom
  // left, whereas getImageData starts at the top left. A brighter texel
  // stands proud, so the normal points away from the brighter neighbor.
  for (let y = 0; y < height; y++) {
    const row = y * width
    const bottom = (y + 1 === height ? 0 : y + 1) * width
    const top = (y === 0 ? height - 1 : y - 1) * width
    // An overlapping plank leans out about 11 mm over a 188 mm course,
    // with a short, downward-facing lip. Centers of joints in the photo
    // sit half a board in from the edges of the tile.
    const joint = Math.abs((((y + 0.5) * boards) / height) % 1 - 0.5)
    const lap = siding ? 0.059 - 0.87 * Math.max(0, 1 - joint / 0.067) : 0
    for (let x = 0, p = (height - 1 - y) * width * 4; x < width; x++, p += 4) {
      const left = row + (x === 0 ? width - 1 : x - 1)
      const right = row + (x + 1 === width ? 0 : x + 1)
      const du = (tone[left] - tone[right]) * sx
      const dv = (tone[bottom + x] - tone[top + x]) * sy + lap
      const light = Math.min(1.45, Math.max(0.34, offset + gain * tone[row + x]))
      source[p] = 128 + du * 127
      source[p + 1] = 128 + dv * 127
      source[p + 2] = light * 170
      source[p + 3] = 255 * (matte + 0.31 * (1 - light) + 0.16 * (Math.abs(du) + Math.abs(dv)))
    }
  }
  return new Uint8Array(source.buffer, source.byteOffset, source.byteLength)
}
