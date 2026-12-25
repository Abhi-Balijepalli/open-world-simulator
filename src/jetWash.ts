import * as T from 'three'
import type { Engine } from './thrustVector.ts'
import { clamp, land, random, type Player } from './world.ts'

type Floor = (x: number, z: number) => number
type Contact = {
  water: boolean
  x: number
  y: number
  z: number
  vx: number
  vz: number
  strength: number
}
const { smoothstep } = T.MathUtils

// The street height field extends offshore. Choose the receiver anew along
// each ray so a banked nozzle can clear a seawall or cross a sloping curb.
export function jetContact(engine: Engine, floor: Floor) {
  const { position: p, axis: d, level } = engine
  if (!Number.isFinite(p.x + p.y + p.z + d.x + d.y + d.z + level)) return
  if (!(level > 0.04 && d.y < -0.2 && p.y < 190 && p.y > -1.2)) return
  const reach = 3.3 + 1.72 * level
  function height(t: number) {
    const x = p.x + d.x * t,
      z = p.z + d.z * t
    return land(x, z) ? floor(x, z) : 0
  }
  const start = height(0)
  if (p.y > start + reach + 6 || (land(p.x, p.z) && p.y < start - 0.09)) return
  // At the floating waterline the pilot's boots are just below the surface.
  // The weakened jet agitates the water overhead but no dry land.
  let lo = 0,
    hi = 0
  if (p.y > start) {
    while (hi < reach) {
      hi = Math.min(reach, hi + 0.62)
      if (p.y + d.y * hi <= height(hi)) break
      lo = hi
    }
    if (lo === hi) return
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2
      if (p.y + d.y * mid <= height(mid)) hi = mid
      else lo = mid
    }
  }
  const x = p.x + d.x * hi,
    z = p.z + d.z * hi,
    y = height(hi)
  if (hi > 0 && Math.abs(p.y + d.y * hi - y) > 0.21) return
  const submerged = p.y < 0 ? 0.63 * smoothstep(p.y, -1.2, -0.14) : 1
  const strength = clamp(
    level * 0.82 * -d.y * (1 - smoothstep(0.16, 1, hi / reach)) * submerged,
    0,
    1,
  )
  if (strength < 0.035) return
  const push = 1.15 + strength * 2.45
  return { water: !land(x, z), x, y, z, vx: d.x * push, vz: d.z * push, strength }
}

// Upper half is broken foam across the crest, lower half a soft spray mote.
// Wrapping the first coordinate keeps the crest continuous at its seam.
function washMap() {
  const n = 128,
    h = 256,
    data = new Uint8Array(n * h * 4),
    rand = random(301)
  for (let i = 0; i < n * h; i++) {
    const u = ((i % n) + 0.5) / n,
      a = u * Math.PI * 2,
      v = (Math.floor(i / n) + 0.5) / (h / 2)
    const r =
      v -
      0.48 +
      0.09 * Math.sin(a * 5) +
      0.05 * Math.cos(a * 13 + v * 5) +
      0.034 * Math.sin(a * 42 - v * 12)
    const froth =
      0.22 +
      0.35 * Math.sin(a * 4 + 3 * v) +
      0.3 * Math.sin(a * 11 - 7 * v) +
      0.29 * Math.sin(a * 35 + 19 * v)
    const crest =
      Math.exp(-r * r * 118) +
      0.55 * Math.exp(-r * r * 24) +
      0.32 * Math.exp(-490 * (r + 0.22) ** 2)
    const d = 4 * ((u - 0.5) ** 2 + (v - 1.5) ** 2)
    const mist =
      Math.max(0, 1 - d) *
      (0.21 + 0.39 * Math.sin(v * 51 + u * 9) * Math.sin(u * 61 + v * 6) + 1.48 * rand() ** 5)
    const alpha = v < 1 ? froth * crest * (0.08 + rand() ** 2 * 1.83) : mist
    data.fill(255, 4 * i, 4 * i + 3)
    data[i * 4 + 3] = 255 * clamp(alpha, 0, 1)
  }
  const map = new T.DataTexture(data, n, h)
  map.wrapS = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipMapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// Pool the surface bands and airborne droplets together. They use one
// transparent draw while active and never write to the water depth buffer.
const slots = 16,
  sides = 52,
  drops = 45,
  lifetime = 1.56
function waterWash(scene: T.Scene) {
  const quads = slots * (sides + drops + 1)
  const geometry = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(quads * 12), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(quads * 8), 2).setUsage(T.DynamicDrawUsage)
  const color = new T.BufferAttribute(new Float32Array(quads * 16), 4).setUsage(T.DynamicDrawUsage)
  const normal = new T.BufferAttribute(new Float32Array(quads * 12), 3)
  const indices = []
  for (let i = 0; i < quads; i++) {
    const j = i * 4
    indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
    for (let k = j; k < j + 4; k++) normal.setY(k, 1)
  }
  geometry.setIndex(indices)
  geometry.setAttribute('normal', normal)
  geometry.setAttribute('position', pos)
  geometry.setAttribute('color', color)
  geometry.setAttribute('uv', uv)
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      map: washMap(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  )
  mesh.name = 'Jet wash on water'
  mesh.visible = mesh.frustumCulled = false
  scene.add(mesh)
  const waves = Array.from({ length: slots }, () => ({
    water: true,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    strength: 0,
    age: lifetime,
    phase: 0,
  }))
  const right = new T.Vector3(),
    up = new T.Vector3()
  const rand = random(730)
  const spray = Array.from({ length: drops }, () => ({
    angle: rand() * Math.PI * 2,
    rise: 0.45 + rand() * 0.55,
    run: 0.5 + rand(),
    size: 0.008 + rand() * 0.028,
    delay: rand() * 0.18,
  }))
  let cursor = 0
  function splash(hit: Contact) {
    Object.assign(waves[cursor], hit, { age: 0, phase: rand() })
    cursor = (cursor + 1) % slots
  }
  function draw(dt: number, camera: T.Camera) {
    let j = 0
    mesh.visible = false
    right.set(1, 0, 0).applyQuaternion(camera.quaternion)
    up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    for (const w of waves) {
      if (w.age >= lifetime) continue
      w.age += dt
      if (
        w.age >= lifetime ||
        camera.position.y < 0 ||
        camera.position.distanceToSquared(w) > 36 * 36
      )
        continue
      const t = w.age,
        k = w.strength,
        phase = w.phase * Math.PI * 2
      const reach = 1 - Math.exp(-1.23 * t)
      const radius = 0.15 + reach * (1.87 + 1.43 * k)
      const x = w.x + w.vx * reach * 0.48,
        z = w.z + w.vz * reach * 0.48
      const alpha = (0.18 + 0.51 * k) * (1 - t / lifetime) ** 1.5
      const width = 0.26 + 0.34 * reach
      for (let i = 0; i < sides; i++) {
        for (let m = 0; m < 4; m++) {
          const u = (i + (m === 1 || m === 2 ? 1 : 0)) / sides,
            a = u * Math.PI * 2
          const dx = Math.cos(a),
            dz = Math.sin(a)
          const edge = m < 2 ? 0 : 1
          const drift = dx * w.vx + dz * w.vz
          const rr =
            radius * (1 + 0.042 * Math.sin(phase + 5 * a) + 0.037 * drift) + (edge - 0.5) * width
          pos.setXYZ(j, x + dx * rr, 0.012 + 0.025 * k * (1 - edge), z + dz * rr)
          const gaps = clamp(
            0.73 + 0.4 * Math.sin(7 * a + phase) + 0.41 * Math.cos(3 * a - phase) + 0.3 * drift,
            0,
            1.3,
          )
          color.setXYZW(j, 0.41, 0.66, 0.76, alpha * gaps)
          uv.setXY(j++, 3 * u + w.phase, edge * 0.5)
        }
      }
      // Churn directly under the jet, dispersed before the outer crest.
      const footprint = (0.28 + reach * 0.74) * (0.69 + k * 0.48)
      const dx = Math.cos(phase) * footprint,
        dz = Math.sin(phase) * footprint
      for (let m = 0; m < 4; m++) {
        const u = m === 1 || m === 2 ? 1 : 0,
          v = m < 2 ? 0 : 1
        const across = u * 2 - 1,
          forward = v * 2 - 1
        pos.setXYZ(j, x + across * dx - forward * dz, 0.017, z + across * dz + forward * dx)
        color.setXYZW(j, 0.43, 0.71, 0.76, alpha * Math.exp(-3.95 * t))
        uv.setXY(j++, u, 0.5 + 0.5 * v)
      }
      // The ballistic fan takes the horizontal component of the jet.
      for (const d of spray) {
        const tAir = (d.rise * (1.96 + 1.71 * k)) / 4.905
        const age = t - d.delay
        if (age < 0 || age >= tAir) continue
        const a = d.angle + phase
        const run = d.run * (1.03 + 1.9 * k)
        const vx = w.vx + run * Math.cos(a),
          vz = w.vz + run * Math.sin(a),
          vy = 4.905 * (tAir - 2 * age)
        const px = w.x + vx * age + 0.086 * Math.cos(a),
          pz = w.z + vz * age + 0.086 * Math.sin(a)
        const py = 0.021 + 4.905 * age * (tAir - age)
        const size = d.size * (0.65 + k)
        for (let m = 0; m < 4; m++) {
          const u = m === 1 || m === 2 ? 1 : 0,
            v = m < 2 ? 0 : 1
          const dx = (u - 0.5) * size,
            dy = (v - 0.5) * size
          // Stretch the glint along the instantaneous droplet velocity.
          const exposure = (v - 0.5) * 0.014
          pos.setXYZ(
            j,
            px + right.x * dx + up.x * dy + vx * exposure,
            Math.max(0, py + right.y * dx + up.y * dy + vy * exposure),
            pz + right.z * dx + up.z * dy + vz * exposure,
          )
          color.setXYZW(j, 0.68, 0.84, 0.91, Math.min(1, alpha * 1.3) * (1 - age / tAir))
          uv.setXY(j++, u, 0.5 + 0.5 * v)
        }
      }
    }
    if (!j) return
    mesh.visible = true
    geometry.setDrawRange(0, j * 1.5)
    pos.needsUpdate = color.needsUpdate = uv.needsUpdate = true
  }
  function clear() {
    for (const w of waves) w.age = lifetime
    geometry.setDrawRange(0, 0)
    mesh.visible = false
  }
  return { splash, draw, clear }
}

export function jetWash(scene: T.Scene, floor: Floor, emit: (contact: Contact) => void) {
  const water = waterWash(scene)
  const wait = [0, 0],
    rand = random(211)
  let lift = 0
  function tick(
    dt: number,
    camera: T.Camera,
    p: Pick<Player, 'y' | 'grounded'>,
    wasGrounded: boolean,
    engines?: readonly Engine[],
  ) {
    lift = wasGrounded && !p.grounded ? 0.17 : Math.max(0, lift - dt)
    for (let i = 0; i < 2; i++) {
      const e = engines?.[i]
      if (!e || p.grounded || p.y < 0 || e.level < 0.04) {
        wait[i] = 0
        continue
      }
      wait[i] -= dt
      if (wait[i] > 0) continue
      const hit = jetContact(e, floor)
      if (!hit) {
        wait[i] = 0
        continue
      }
      if (hit.water) {
        water.splash(hit)
        wait[i] += 0.288 - 0.076 * hit.strength + rand() * 0.05
      } else {
        hit.strength = Math.min(1, hit.strength * (1 + lift * 4))
        emit(hit)
        wait[i] = Math.max(0, wait[i] + 0.18 - 0.094 * hit.strength)
      }
    }
    water.draw(dt, camera)
  }
  return Object.assign(tick, {
    clear() {
      water.clear()
      wait.fill(0)
      lift = 0
    },
  })
}
