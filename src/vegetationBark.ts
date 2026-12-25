import * as T from 'three'
import { clamp, random } from './world.ts'

// A seamless metre-wide sample of furrowed bark. Bent, split plates carry
// the broad relief. The finer surface grain and lichen vary independently.
export function barkMaterial() {
  const width = 512,
    height = 1024
  const pixels = new Uint8ClampedArray(width * height * 4)
  const rnd = random(9723)
  const table = Float32Array.from({ length: 65536 }, () => rnd())
  function grain(x: number, y: number, columns: number, rows: number) {
    const i = Math.floor((x *= columns)),
      j = Math.floor((y *= rows))
    const a = i & (columns - 1),
      b = (i + 1) & (columns - 1)
    const c = (j & (rows - 1)) * 256,
      d = ((j + 1) & (rows - 1)) * 256
    const u = x - i,
      v = y - j
    return (
      (table[a + c] * (1 - u) + table[b + c] * u) * (1 - v) +
      (table[a + d] * (1 - u) + table[b + d] * u) * v
    )
  }
  for (let i = 0; i < width * height; i++) {
    const x = (i % width) / width,
      y = Math.floor(i / width) / height
    const u = x + grain(x, y, 8, 4) * 0.067 + grain(x, y, 64, 32) * 0.008
    const plate = grain(u, y, 32, 8)
    const split = grain(u, y, 64, 16)
    const fiber = grain(u, y, 128, 64)
    const grainlets = grain(u + fiber * 0.004, y, 256, 128)
    const moss = clamp((grain(x, y, 16, 32) * 0.67 + fiber * 0.25 + rnd() * 0.16 - 0.67) * 6, 0, 1)
    const groove = Math.abs(plate + 0.32 * split + 0.092 * fiber - 0.686)
    const relief = clamp(groove * 11, 0, 1)
    const shade =
      59 +
      relief * 66 +
      (split - 0.5) * 48 +
      (fiber - 0.5) * 42 +
      (grainlets - 0.5) * 64 +
      rnd() * 29
    pixels[4 * i] = shade + 10 + moss * 29
    pixels[4 * i + 1] = shade - 4 + moss * 55
    pixels[4 * i + 2] = shade - 17 + moss * 42
    pixels[4 * i + 3] = 255
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), width, height)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  map.needsUpdate = true
  // The same red channel supplies the height of each plate without a
  // second image allocation. Soft skylight keeps detail on the shaded side.
  return new T.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.012,
    roughness: 0.91,
    vertexColors: true,
    emissiveMap: map,
    emissive: 0x2b3341,
  })
}
