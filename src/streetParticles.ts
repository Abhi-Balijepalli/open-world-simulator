/** Contact point (m), source velocity (m/s) and normalized contact strength. */
export type StreetEmitter = (
  kind: 'foot' | 'tire',
  x: number,
  y: number,
  z: number,
  vx: number,
  vz: number,
  strength: number,
) => void

import * as T from 'three'
import { jetWash } from './jetWash.ts'
import type { Engine } from './thrustVector.ts'
import { pavementHeight, pavementKind } from './urbanSurface'
import { capacity, gpuDynamics, stepStreet, stride } from './streetDynamics'
import { clamp, land, random, sole, type Player } from './world'

// Jet exhaust carries grit along its projected axis. Passing footsteps
// and rolling tires leave a small wake behind the moving contact instead.
const response = {
  foot: { scatter: 0.055, trail: -0.19, lift: 0.53, kick: 0.45, pressure: 0.52, span: 0.38 },
  tire: { scatter: 0.055, trail: -0.092, lift: 0.62, kick: 0.39, pressure: 1.9, span: 0.38 },
  impact: { scatter: 0.62, trail: 0.025, lift: 2.41, kick: 2.8, pressure: 6.5, span: 0.75 },
  jet: { scatter: 0.19, trail: 1, lift: 1.72, kick: 1.4, pressure: 4, span: 0.49 },
}
type Contact = keyof typeof response

function dustMap() {
  const size = 64,
    pixels = new Uint8Array(size * size * 4)
  const noise = random(530)
  for (let i = 0; i < size * size; i++) {
    const r = Math.hypot((i % size) - 31.5, Math.floor(i / size) - 31.5) / 32
    pixels.fill(255, i * 4, i * 4 + 3)
    pixels[i * 4 + 3] = Math.max(0, 1 - r * r) ** 3 * (164 + noise() * 91)
  }
  const map = new T.DataTexture(pixels, size, size)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

// The same three compact instance batches render both the GPU simulation
// snapshots and the fallback solver. The existing depth buffer occludes them.
function display(scene: T.Scene, state: Float32Array) {
  const grit = new T.InstancedMesh(
    new T.OctahedronGeometry(0.57),
    new T.MeshLambertMaterial(),
    capacity,
  )
  const dust = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map: dustMap(),
      transparent: true,
      opacity: 0.17,
      depthWrite: false,
    }),
    capacity,
  )
  const leaf = new T.InstancedMesh(
    new T.OctahedronGeometry(0.6),
    new T.MeshLambertMaterial(),
    capacity,
  )
  const batches = [grit, dust, leaf]
  const dyes = [
    [0x675e52, 0x362f2c, 0x929181],
    [0xcab89b, 0xe7c69d, 0xb1aaa1],
    [0xb76420, 0x935124, 0xd48f32],
  ].map((row) => row.map((c) => new T.Color(c)))
  batches.forEach((m, i) => {
    m.name = ['Loose road grit', 'Street dust', 'Windblown leaves'][i]
    // Select the tinted instance shader during startup, even if the
    // first visible impact only happens after a long flight.
    m.setColorAt(0, dyes[i][0])
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.frustumCulled = false
    m.visible = false
    m.count = 0
    scene.add(m)
  })
  const item = new T.Object3D()
  return (camera: T.Camera) => {
    for (const m of batches) m.count = 0
    let active = 0,
      bounces = 0
    for (let i = 0; i < state.length; i += stride) {
      const left = state[i + 3]
      if (left <= 0) continue
      const x = state[i],
        y = state[i + 1],
        z = state[i + 2]
      if (
        (x - camera.position.x) ** 2 + (y - camera.position.y) ** 2 + (z - camera.position.z) ** 2 >
        80 ** 2
      )
        continue
      const kind = state[i + 12],
        b = batches[kind],
        tint = state[i + 14],
        age = state[i + 7] - left
      const size = state[i + 13] * Math.min(1, left * 9)
      item.position.set(x, y, z)
      if (kind === 1) {
        item.quaternion.copy(camera.quaternion)
        item.scale.setScalar(size * (0.46 + age * 1.8) * Math.min(1, left * 3.2))
      } else {
        const spin = tint * 14 + age * (kind === 2 ? 8 : 23)
        item.rotation.set(spin * 0.72, tint * 5 + age * 2.4, spin * 0.87)
        if (kind === 2) item.scale.set(size, 0.075 * size, 0.57 * size)
        else item.scale.set(size, 0.64 * size, 0.97 * size)
      }
      item.updateMatrix()
      b.setColorAt(b.count, dyes[kind][Math.min(2, Math.floor(tint * 3))])
      b.setMatrixAt(b.count++, item.matrix)
      active++
      bounces += state[i + 15]
    }
    for (const b of batches) {
      b.visible = b.count > 0
      if (b.visible) {
        b.instanceMatrix.needsUpdate = true
        b.instanceColor!.needsUpdate = true
      }
    }
    return { active, bounces }
  }
}

export function streetParticles(
  scene: T.Scene,
  device?: GPUDevice,
  disturb?: (x: number, y: number, z: number, strength: number) => void,
) {
  const state = new Float32Array(stride * capacity)
  const spawns = new Float32Array(state.length)
  const draw = display(scene, state)
  const wash = jetWash(scene, pavementHeight, ({ x, y, z, vx, vz, strength }) =>
    emit('jet', x, y, z, vx, vz, strength),
  )
  const rand = random(49358)
  let cursor = 0,
    pending = 0,
    remaining = 0,
    nextStep = 0,
    nextJet = 0
  const counts = {
    foot: 0,
    tire: 0,
    impact: 0,
    jet: 0,
    steps: 0,
    emitted: 0,
    active: 0,
    bounces: 0,
  }
  let gpu: Awaited<ReturnType<typeof gpuDynamics>> | undefined
  const fallback = (error: unknown) => {
    gpu?.dispose()
    gpu = undefined
    console.warn('Street particles switched to CPU', error)
  }
  async function start() {
    if (new URLSearchParams(location.search).get('renderer') === 'webgl') return
    const adapter = device ? undefined : await navigator.gpu?.requestAdapter()
    const hardware = device ?? (await adapter?.requestDevice())
    if (hardware) gpu = await gpuDynamics(hardware, state, fallback)
  }
  void start().catch(fallback)

  function emit(
    kind: Contact,
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    strength: number,
  ) {
    if (!Number.isFinite(x + y + z + vx + vz + strength) || pending >= capacity) return
    const floor = pavementHeight(x, z)
    const surface = pavementKind(x, z)
    if (Math.abs(floor - y) > 0.39) return
    const k = clamp(strength, 0, 1)
    if (kind === 'jet' || kind === 'impact') disturb?.(x, y, z, k)
    const blast = kind === 'impact',
      jet = kind === 'jet',
      tire = kind === 'tire'
    // Approximate the local tangent under a contact, clamping discontinuities
    // at a curb. These short-lived motes travel only a few metres.
    const sx = clamp((pavementHeight(x + 0.35, z) - floor) / 0.35, -0.19, 0.19)
    const sz = clamp((pavementHeight(x, z + 0.35) - floor) / 0.35, -0.19, 0.19)
    const number = jet
      ? 3 + Math.ceil(7 * k)
      : blast
        ? Math.ceil(8 + 20 * k)
        : tire
          ? 2 + Math.floor(3 * k)
          : 3
    const { scatter, trail, lift, kick: base, pressure, span } = response[kind]
    counts[kind]++
    for (let n = 0; n < number && pending < capacity; n++) {
      const i = cursor * stride
      const dust = n === 0 || ((jet || blast) && n % 3 === 0)
      const leaf =
        !dust && rand() < (surface === 'ground' ? 0.31 : surface === 'concrete' ? 0.093 : 0.036)
      const a = rand() * 2 * Math.PI,
        cos = Math.cos(a),
        sin = Math.sin(a)
      const kick = (0.35 + 0.65 * rand()) * (base + pressure * k)
      const radius = rand() * scatter
      const life = (dust ? 0.44 : leaf ? 0.78 : 0.32) + rand() * span
      const size =
        (dust ? 0.3 : leaf ? 0.091 : 0.02) *
        (0.6 + 0.74 * rand()) *
        (blast ? 1.7 : jet && dust ? 1.52 : 1)
      const ground = floor + radius * (cos * sx + sin * sz)
      spawns.set(
        [
          x + radius * cos,
          ground + (dust ? 0.049 : 0.012),
          z + radius * sin,
          life,
          vx * trail + cos * kick,
          lift * (0.36 + k) * (0.42 + 0.7 * rand()),
          vz * trail + sin * kick,
          life,
          ground,
          sx,
          sz,
          dust ? 2.65 : leaf ? 0.91 : 0.22,
          dust ? 1 : leaf ? 2 : 0,
          size,
          rand(),
          0,
        ],
        i,
      )
      cursor = (cursor + 1) % capacity
      pending++
      counts.emitted++
      remaining = Math.max(remaining, life + 0.09)
    }
  }
  function update(
    dt: number,
    camera: T.Camera,
    p: Player,
    previousYSpeed: number,
    wasGrounded: boolean,
    engines?: readonly Engine[],
    scenic = false,
  ) {
    if (!scenic) wash(dt, camera, p, wasGrounded, engines)
    const speed = Math.hypot(p.vx, p.vz)
    if (
      !scenic &&
      (p.grounded || !engines) &&
      p.y > 0 &&
      p.y < 180 &&
      (speed > 0.25 || p.vy !== 0 || (!wasGrounded && p.grounded))
    ) {
      const floor = pavementHeight(p.x, p.z)
      const gap = p.y - sole - floor
      if (gap >= -0.16 && gap < 5.4 && land(p.x, p.z)) {
        if (p.grounded && !wasGrounded && previousYSpeed < -3) {
          emit('impact', p.x, floor, p.z, p.vx, p.vz, -previousYSpeed / 44)
        } else if (p.grounded && speed > 0.4) {
          nextStep -= speed * dt
          if (nextStep <= 0) {
            nextStep += 0.78
            emit('foot', p.x, floor, p.z, p.vx, p.vz, speed / 6)
          }
        } else if (!p.grounded && (speed > 4 || Math.abs(p.vy) > 1.8)) {
          nextJet -= dt
          if (nextJet <= 0) {
            nextJet = 0.045
            const pressure = (1 - gap / 5.4) * Math.min(1, (speed + Math.abs(p.vy) * 1.65) / 32)
            emit('impact', p.x, floor, p.z, p.vx, p.vz, pressure)
          }
        }
      }
    }
    if (remaining <= 0) return
    const start = (cursor - pending + capacity) % capacity
    if (gpu) {
      gpu.step(dt, spawns, start, pending)
    } else {
      for (let j = 0; j < pending; j++) {
        const i = ((start + j) % capacity) * stride
        state.set(spawns.subarray(i, i + stride), i)
      }
      stepStreet(state, dt)
    }
    pending = 0
    counts.steps++
    remaining -= dt
    if (remaining <= 0) state.fill(0)
    Object.assign(counts, draw(camera))
  }
  return {
    emit,
    update,
    clearWater: wash.clear,
    stats: () => ({ ...counts, backend: gpu ? 'webgpu' : 'cpu', capacity }),
  }
}
