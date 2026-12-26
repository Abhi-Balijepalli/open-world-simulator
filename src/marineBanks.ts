import * as T from 'three'
import { random } from './world.ts'

// Generate once, in linear space. Each lobe has an irregular leading edge,
// dense belly and translucent sunlit crown. Fade to zero on all four sides.
function mist() {
  const rand = random(348)
  const field = Float32Array.from({ length: 4096 }, rand)
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y)
    const u = T.MathUtils.smoothstep(x - i, 0, 1),
      v = T.MathUtils.smoothstep(y - j, 0, 1)
    const row = (j: number) =>
      T.MathUtils.lerp(field[(i & 63) + 64 * (j & 63)], field[((i + 1) & 63) + 64 * (j & 63)], u)
    return T.MathUtils.lerp(row(j), row(j + 1), v)
  }
  const data = new Uint8Array(256 * 128 * 4)
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 256; i++) {
      const x = i / 255,
        y = j / 127
      const drift =
        0.55 * noise(x * 7, y * 3) +
        0.3 * noise(x * 16, y * 6) +
        0.11 * noise(x * 38, y * 15) +
        0.04 * noise(x * 97, y * 38)
      const height = 2 * y - 1 + 0.48 * (0.5 - drift)
      const falloff = Math.max(0, 1 - ((2 * x - 1) ** 2 + height * height)) ** 2
      const a = falloff * T.MathUtils.smoothstep(drift, 0.14, 0.74) * Math.sin(y * Math.PI)
      const k = (j * 256 + i) * 4
      data[k] = 145 + 100 * y
      data[k + 1] = 178 + 49 * y
      data[k + 2] = 217
      data[k + 3] = Math.round(255 * a)
    }
  const texture = new T.DataTexture(data, 256, 128)
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

// Low-lying fog over Elliott Bay, Salmon Bay, the Ship Canal and Lake Union.
// Billow centres stay in world space. Thin the nearest slices before the
// camera crosses them. The continuous distance fog handles the last metres.
export function marineBanks(scene: T.Scene) {
  const rng = random(65501)
  const lobes = [
    [-1090, 1290],
    [-1140, 2450],
    [-660, 880],
    [-1960, 310],
    [-2420, -1120],
    [-1460, -2920],
    [-570, -5420],
    [560, -4650],
    [1390, -2560],
    [1540, -980],
  ].flatMap(([x, z]) =>
    Array.from({ length: 6 }, () => ({
      x: x + 1250 * (rng() - 0.5),
      z: z + 1130 * (rng() - 0.5),
      y: 16 + rng() * 67,
      w: 790 + rng() * 1050,
      h: 90 + 120 * rng(),
      phase: rng() * 6.283,
    })),
  )
  const mat = new T.MeshBasicMaterial({
    map: mist(),
    transparent: true,
    depthWrite: false,
    fog: false,
  })
  const banks = new T.InstancedMesh(new T.PlaneGeometry(), mat, lobes.length)
  banks.name = 'Coastal fog'
  banks.frustumCulled = false
  banks.visible = false
  banks.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(banks)
  const m = new T.Matrix4()
  return (t: number, eye: T.Vector3, cloud: number, aurora: number) => {
    banks.visible = eye.y > 0 && eye.y < 820 && (cloud > 0 || aurora > 0)
    if (!banks.visible) return
    const smooth = T.MathUtils.smoothstep
    mat.opacity =
      (0.42 * cloud + 0.22 * aurora) * smooth(eye.y, 0, 7) * (1 - smooth(eye.y, 310, 820))
    mat.color.set(aurora ? 0x9bc5ee : 0xc8d7e6)
    let count = 0
    for (const b of lobes) {
      const k = b.phase + 0.013 * t
      const x = b.x + 192 * Math.sin(k),
        z = b.z + 78 * Math.sin(k * 1.8)
      const dx = eye.x - x,
        dz = eye.z - z
      const r = Math.hypot(dx, dz)
      const fade = smooth(r, 145, 540) * (1 - smooth(r, 2300, 3400))
      if (!fade) continue
      m.makeRotationY(Math.atan2(dx, dz))
      m.scale(scale.set(b.w * fade, b.h * fade, 1))
      m.setPosition(x, b.y + 9 * Math.sin(k * 2.3), z)
      banks.setMatrixAt(count++, m)
    }
    banks.count = count
    banks.instanceMatrix.needsUpdate = true
  }
}
const scale = new T.Vector3()
