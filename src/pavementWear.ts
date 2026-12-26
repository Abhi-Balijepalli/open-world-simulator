import * as T from 'three'

// Shared linear channels: mineral brightness, fading binder, tar, stone tint.
// Wrap every stamp at tile boundaries, including the ends of the crack paths.
const size = 256
const index = (x: number, y: number) => ((y & 255) * size + (x & 255)) * 4

function generateWear() {
  let seed = 0x2e984ebb
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const pixels = new Uint8ClampedArray(size * size * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 73 + random() * 87
    pixels[i + 3] = 128
  }

  // Long, connected areas of eroded paint interspersed with small pinholes.
  for (const [step, amplitude] of [
    [32, 117],
    [8, 88],
    [2, 50],
  ]) {
    const width = size / step
    const noise = Float32Array.from({ length: width ** 2 }, random)
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / step) * width
      const next = (row + width) % noise.length
      const v = (y % step) / step
      for (let x = 0; x < size; x++) {
        const a = Math.floor(x / step)
        const b = (a + 1) % width
        const u = (x % step) / step
        const near = noise[row + a] * (1 - u) + noise[row + b] * u
        const far = noise[next + a] * (1 - u) + noise[next + b] * u
        pixels[index(x, y) + 1] += ((1 - v) * near + v * far) * amplitude
      }
    }
  }
  // Crushed gravel. Each facet has a lit upper lip and recessed lower edge.
  for (let i = 0; i < 13500; i++) {
    const x = random() * size
    const y = random() * size
    const radius = 0.65 + 2.2 * random() ** 2
    const tilt = random() - 0.5
    const elongation = 0.75 + random() * 0.95
    const gray = 62 + 136 * random()
    const tint = random() * 255
    for (let j = -3; j <= 3; j++) {
      const dy = (Math.floor(y) + j - y) / radius
      for (let k = -3; k <= 3; k++) {
        const dx = ((Math.floor(x) + k - x) / radius + dy * tilt) * elongation
        if (dx * dx + dy * dy > 1) continue
        const offset = index(Math.floor(x) + k, Math.floor(y) + j)
        pixels[offset] = gray - 56 * (dy + 0.42 * dx)
        pixels[offset + 3] = tint
      }
    }
  }

  function split(x: number, y: number, direction: number, steps: number, width: number) {
    let heading = direction
    for (let j = 0; j < steps; j++) {
      if (j % 4 === 0) heading = 0.65 * heading + 0.35 * direction + 1.32 * (random() - 0.5)
      x += Math.cos(heading) + 0.47 * (random() - 0.5)
      y += Math.sin(heading) + 0.47 * (random() - 0.5)
      const radius = width * (1 - (j / steps) ** 3) + random() * 0.25
      for (let a = Math.floor(y) - 1; a <= y + 2; a++) {
        for (let b = Math.floor(x) - 1; b <= x + 2; b++) {
          const coverage = radius + 0.5 - Math.sqrt((x - b) ** 2 + (y - a) ** 2)
          const offset = index(b, a) + 2
          pixels[offset] = Math.max(pixels[offset], 255 * coverage)
        }
      }
      if (width > 0.6 && random() < 0.035) {
        split(x, y, heading + Math.sign(random() - 0.5) * 1.16, 13 + 28 * random(), 0.36)
      }
    }
  }
  for (let i = 0; i < 7; i++) {
    split(
      random() * size,
      random() * size,
      random() * 6.28,
      73 + 76 * random(),
      0.64 + random() * 0.44,
    )
  }
  return new Uint8Array(pixels.buffer)
}

export const surfaceWear = new T.DataTexture(generateWear(), size, size)
surfaceWear.wrapS = surfaceWear.wrapT = T.RepeatWrapping
surfaceWear.magFilter = T.LinearFilter
surfaceWear.minFilter = T.LinearMipmapLinearFilter
surfaceWear.generateMipmaps = true
surfaceWear.anisotropy = 4
surfaceWear.needsUpdate = true

// Incommensurate repeats give 8–30 mm aggregate and a second layer of
// coarser gravel. These four masks are neutral (zero) beyond street level.
export const fineRepeat = 1.57
export const coarseRepeat = 6.93
export const wearGLSL = /* glsl */ `
  uniform sampler2D surfaceWear;
  vec4 wearAt(vec2 p,vec2 dx,vec2 dz,float strength){
    if(strength<=0.)return vec4(0.);
    vec4 chip=textureGrad(surfaceWear,p/${fineRepeat},dx/${fineRepeat},dz/${fineRepeat});
    vec4 stain=textureGrad(surfaceWear,p/${coarseRepeat},dx/${coarseRepeat},dz/${coarseRepeat});
    float mineral=chip.r-.5+.38*(chip.g-.5)+.37*(stain.g-.5);
    float flake=smoothstep(.51,.70,.42*chip.g+.29*chip.r+.29*stain.g);
    float tar=max(chip.b*.42,stain.b)*smoothstep(.21,.5,chip.g);
    return vec4(mineral,flake,tar,stain.r-.5+.3*(stain.a-.5))*strength;
  }`

export const wearWGSL = /* wgsl */ `
fn wearAt(chip:vec4f,stain:vec4f,strength:f32) -> vec4f {
  let mineral=chip.r-.5+.38*(chip.g-.5)+.37*(stain.g-.5);
  let flake=smoothstep(.51,.70,.42*chip.g+.29*chip.r+.29*stain.g);
  let tar=max(chip.b*.42,stain.b)*smoothstep(.21,.5,chip.g);
  return vec4f(mineral,flake,tar,stain.r-.5+.3*(stain.a-.5))*strength;
}`

// Interbay uses an ordinary transparent material. Bake the same wear into
// its 8 m hardstand tiles without an extra pass or per-fragment lighting.
export function freightPaving() {
  const side = size * 2
  const data = new Uint8ClampedArray(side * side * 4)
  const masks = surfaceWear.image.data
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = (y * side + x) * 4
      const chip = index(x, y)
      const stain = index(y >> 1, x >> 1)
      const edge = Math.min(x, y, side - 1 - x, side - 1 - y)
      const joint = edge === 0 ? 38 : edge === 1 ? -8 : 0
      const dust = (masks[stain + 1] - 127) * 0.29
      const hue = (masks[chip + 3] - 127) * 0.076
      const seal = Math.max(masks[stain + 2] * 0.17, masks[chip + 2] * 0.095)
      const value = 129 + (masks[chip] - 127) * 0.49 + dust - seal - joint
      data[i] = value + hue
      data[i + 1] = value * 0.98
      data[i + 2] = value * 0.946 - hue
      data[i + 3] = 255
    }
  }
  const texture = new T.DataTexture(new Uint8Array(data.buffer), side, side)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}
