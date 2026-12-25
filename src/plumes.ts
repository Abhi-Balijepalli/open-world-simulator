import * as T from 'three'
import { clamp, random, terrainHeight } from './world.ts'
import type { Particle } from './particles.ts'

// Six scales of noise carve out the cloud and give its crest and core
// different light levels. Linear color, transparent perimeter, no image IO.
export function plumeTexture() {
  const rand = random(942)
  const n = 128
  const field = new Float32Array(n * n)
  for (let scale = 32; scale >= 1; scale /= 2) {
    const row = n / scale + 1
    const noise = Float32Array.from({ length: row * row }, () => rand() - 0.5)
    const mix = T.MathUtils.lerp
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = Math.floor(y / scale) * row + Math.floor(x / scale)
        const a = T.MathUtils.smoothstep(x % scale, 0, scale),
          b = T.MathUtils.smoothstep(y % scale, 0, scale)
        field[y * n + x] +=
          mix(mix(noise[i], noise[i + 1], a), mix(noise[i + row], noise[i + row + 1], a), b) *
          (scale / 32) ** 0.46
      }
  }
  const data = new Uint8Array(n * n * 4)
  for (let i = 0; i < field.length; i++) {
    const x = ((i % n) + 0.5) / n - 0.5,
      y = (Math.floor(i / n) + 0.5) / n - 0.5
    const r = 2 * Math.hypot(x, y)
    const density = clamp((0.82 - r + 0.44 * field[i]) * 2.1, 0, 1) * clamp(7 * (1 - r), 0, 1)
    const relief = field[i] - field[Math.min(field.length - 1, i + 4 * n + 2)]
    const light = clamp(0.87 - 0.32 * density + 0.84 * relief + 0.17 * field[i], 0.26, 1)
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.round(255 * light)
    data[i * 4 + 3] = Math.round(255 * density)
  }
  const map = new T.DataTexture(data, n, n)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipMapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// One sorted transparent draw in both renderers. Use vertex alpha so a
// nearby plume can fade without brightening a camera inside the dust.
export function plumes(scene: T.Scene, capacity: number) {
  const geo = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(
    T.DynamicDrawUsage,
  )
  const colors = new T.BufferAttribute(new Float32Array(capacity * 16), 4).setUsage(
    T.DynamicDrawUsage,
  )
  const uv = new T.BufferAttribute(new Float32Array(capacity * 8), 2)
  const normals = new T.BufferAttribute(new Float32Array(capacity * 12), 3)
  const indices = []
  for (let i = 0; i < capacity; i++) {
    const j = i * 4
    uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8)
    for (let k = j; k < j + 4; k++) normals.setZ(k, 1)
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  geo.setIndex(indices)
  geo.setAttribute('position', position)
  geo.setAttribute('normal', normals)
  geo.setAttribute('color', colors)
  geo.setAttribute('uv', uv)
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      map: plumeTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    }),
  )
  mesh.name = 'Drifting dust and vapor'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 1
  scene.add(mesh)
  const sun = scene.children.find((c) => c instanceof T.DirectionalLight)
  const color = new T.Color(),
    right = new T.Vector3(),
    up = new T.Vector3(),
    view = new T.Vector3()
  const order: Particle[] = []
  function draw(camera: T.Camera) {
    mesh.visible = false
    if (!order.length) return
    camera.getWorldDirection(view)
    right.set(1, 0, 0).applyQuaternion(camera.quaternion)
    up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    const offset = view.dot(camera.position)
    const depth = (q: Particle) => view.dot(q) - offset
    order.sort((a, b) => depth(b) - depth(a))
    let j = 0
    for (const q of order) {
      const smoke = q.kind === 'smoke',
        dust = q.kind === 'dust',
        dry = smoke || dust
      const life = 1 - q.age / q.life
      const size = dry ? q.size * (0.7 + Math.sqrt(q.age) * 1.75) : q.size * 2.5
      const fade = T.MathUtils.smoothstep(depth(q), 0.45 + size * 0.33, 1 + size * 1.38)
      const alpha = fade * (dry ? (smoke ? 0.51 : 0.29) * life ** 1.7 : life * 0.87)
      if (alpha < 0.008) continue
      // Lift the visual center as a plume mushrooms. Only the soft fringe
      // should intersect paving, even when the physical front hugs grade.
      const y =
        dry && q.source >= 0
          ? Math.max(q.y, terrainHeight(q.x, q.z) + size * (dust ? 0.235 : 0.34))
          : q.y
      const a = q.spin * (1 + 0.13 * q.age)
      const c = Math.cos(a) * size * 0.5,
        s = Math.sin(a) * size * 0.5
      const light = dry ? clamp(0.22 + (sun?.intensity ?? 2.8) * 0.31, 0.26, 1.16) : 1.2
      color
        .set(smoke ? 0x655f59 : dust ? 0xb1a293 : 0xc8efff)
        .multiplyScalar(light * (1.1 + q.spin * 0.12))
      for (let k = 0; k < 4; k++) {
        const u = k === 1 || k === 2 ? 1 : -1,
          v = k < 2 ? -1 : 1
        const dx = u * c - v * s,
          dy = (v * c + u * s) * (dust ? 0.76 : 1)
        const l = 1 + (0.71 * dy) / size
        position.setXYZ(
          j,
          q.x + right.x * dx + up.x * dy,
          y + right.y * dx + up.y * dy,
          q.z + right.z * dx + up.z * dy,
        )
        colors.setXYZW(j++, color.r * l, color.g * l, color.b * l, alpha)
      }
    }
    order.length = 0
    geo.setDrawRange(0, j * 1.5)
    mesh.visible = j > 0
    colors.needsUpdate = position.needsUpdate = true
  }
  return { order, draw, mesh }
}
