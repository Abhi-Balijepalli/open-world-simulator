import * as T from 'three'
import { bedHeight } from './bathymetry.ts'
import type { Engine } from './thrustVector.ts'
import { random, type Player } from './world.ts'

const { smoothstep } = T.MathUtils
const capacity = 768
const tau = Math.PI * 2

// A water/air interface has a clear centre, a band of internal reflection
// and small, asymmetric reflections of daylight. The second half of this
// atlas is unresolved aerated water closest to a running nozzle.
function atlas() {
  const n = 96
  const pixels = new Uint8Array(n * n * 8)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (2 * i + 1) / n - 1
      const y = (2 * j + 1) / n - 1
      const r = Math.hypot(x, y)
      const edge = 1 - smoothstep(r, 0.91, 0.99)
      const rim = Math.exp(-420 * (r - 0.858) ** 2)
      const light = Math.exp(-48 * (r - 0.68) ** 2) * smoothstep(y - 0.35 * x, 0.36, 0.81)
      const spark = Math.exp(-140 * ((x + 0.37) ** 2 + 1.8 * (y - 0.52) ** 2))
      const arc = Math.exp(-130 * (r - 0.82) ** 2) * smoothstep(0.25 * x - y, 0.59, 0.83)
      const sky = Math.min(1, 0.53 * rim + light * 0.86 + spark + arc * 0.78)
      const k = 4 * (i + 2 * n * j)
      pixels[k] = 6 + sky * 179 + spark * 65
      pixels[k + 1] = 29 + sky * 223
      pixels[k + 2] = 50 + sky * 205
      pixels[k + 3] =
        edge * Math.min(240, 8 + 85 * smoothstep(r, 0.53, 0.84) + sky * 113 + spark * 77)
      const curl = Math.sin(19 * x + 7 * Math.sin(y * 8)) + Math.sin(27 * y - 4 * Math.cos(x * 12))
      const mist = k + n * 4
      pixels[mist] = 99
      pixels[mist + 1] = 198
      pixels[mist + 2] = 237
      pixels[mist + 3] = edge * Math.exp(-r * r * 3.9) * (147 + 43 * curl)
    }
  const map = new T.DataTexture(pixels, 2 * n, n)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

function outlet() {
  return { origin: new T.Vector3(), axis: new T.Vector3(), running: false, remainder: 0 }
}

// One transparent batch in world space. The suit can rotate, leave the
// camera or cut its engines without moving already detached bubbles.
export function diveWake(parent: T.Group) {
  const geo = new T.BufferGeometry()
  const attr = (n: number) =>
    new T.BufferAttribute(new Float32Array(capacity * 4 * n), n).setUsage(T.DynamicDrawUsage)
  const pos = attr(3),
    tint = attr(4),
    uv = attr(2)
  geo.setAttribute('position', pos)
  geo.setAttribute('uv', uv)
  geo.setAttribute('color', tint)
  const faces = []
  for (let i = 0; i < 4 * capacity; i += 4) faces.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  geo.setIndex(faces)
  geo.setDrawRange(0, 0)
  const normal = new T.BufferAttribute(new Float32Array(capacity * 12), 3)
  for (let i = 0; i < normal.count; i++) normal.setZ(i, 1)
  geo.setAttribute('normal', normal)
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      map: atlas(),
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    }),
  )
  mesh.name = 'Submerged propwash'
  mesh.matrixWorldAutoUpdate = mesh.frustumCulled = mesh.visible = false
  parent.add(mesh)

  const pool = Array.from({ length: capacity }, () => ({
    at: new T.Vector3(),
    velocity: new T.Vector3(),
    age: 0,
    life: 0,
    phase: 0,
    drag: 0,
    rise: 0,
    radius: 0,
    pressure: 0,
    mist: false,
  }))
  const rand = random(9810)
  const outlets = Array.from({ length: 4 }, outlet)
  const body = new T.Vector3(),
    last = new T.Vector3(),
    origin = new T.Vector3(),
    axis = new T.Vector3()
  const right = new T.Vector3(),
    up = new T.Vector3(),
    eye = new T.Vector3()
  let live = false,
    cursor = 0,
    air = 0,
    remainder = 0

  function release(p: Player, delay: number, jet: number, mist = false) {
    if (origin.y >= 0) return
    const q = pool[cursor]
    cursor = (cursor + 1) % capacity
    q.at.copy(origin)
    q.pressure = 10.3 - origin.y
    q.mist = mist
    q.radius = mist ? 0.061 + rand() * 0.036 : 0.011 + 0.033 * rand() ** 2
    q.age = -delay
    q.phase = rand() * tau
    q.life = mist ? 0.16 + 0.21 * rand() : 1.1 + rand() * 1.85
    q.rise = mist ? 0.09 : 0.13 + q.radius * 10
    q.drag = mist ? 6 + rand() * 3 : 6 + rand() * 6
    // Faster jets widen the turbulent mixing layer as they slow.
    const spread = jet ? 1.15 + jet * (0.12 + 0.16 * rand()) : 1.6
    const carry = jet ? 0.12 : 0.21
    q.velocity.set(
      (rand() - 0.5) * spread + p.vx * carry,
      (rand() - 0.5) * spread + p.vy * carry,
      (rand() - 0.5) * spread + p.vz * carry,
    )
    q.velocity.addScaledVector(axis, jet * (0.71 + 0.58 * rand()))
  }

  return (
    dt: number,
    camera: T.Camera,
    p: Player,
    engines: readonly Engine[] | undefined,
    quality: number,
  ) => {
    body.set(p.x, p.y, p.z)
    if (
      !Number.isFinite(dt + p.speed + p.x + p.y + p.z + p.vx + p.vy + p.vz) ||
      dt <= 0 ||
      p.y >= 0 ||
      dt > 0.15 ||
      (live && body.distanceTo(last) > 3 + dt * 110)
    ) {
      if (live) {
        for (const q of pool) q.life = q.age = 0
        for (const s of outlets) s.running = false
      }
      mesh.visible = live = false
      geo.setDrawRange(0, 0)
      remainder = air = 0
      return
    }
    const density = quality === 0 ? 0.38 : quality === 1 ? 0.64 : quality === 2 ? 1 : 1.2
    if (!live) {
      last.copy(body)
      air = p.vy < -1 ? 1 : 0.18
      live = true
    }

    // Resample the actual animated nozzles between display frames. Each
    // emission is integrated only for the fraction of its first frame
    // spent in the water, even when crossing the surface at boost speed.
    for (let i = 0; i < outlets.length; i++) {
      const s = outlets[i],
        e = engines?.[i]
      if (
        !e ||
        e.level < 0.015 ||
        e.position.y >= 0 ||
        // Ignore a stale socket if the actor has just warped or changed rigs.
        body.distanceToSquared(e.position) > 16 ||
        !(e.axis.x ** 2 + e.axis.y ** 2 + e.axis.z ** 2 > 0.001) ||
        !Number.isFinite(
          e.level + e.position.x + e.position.y + e.position.z + e.axis.x + e.axis.y + e.axis.z,
        )
      ) {
        s.running = false
        continue
      }
      if (!s.running || s.origin.distanceTo(e.position) > 3 + dt * 110) {
        s.origin.copy(e.position)
        s.axis.copy(e.axis)
        s.running = true
        s.remainder = 0.85
      }
      const level = Math.min(2.4, e.level)
      const rate = (28 + 74 * level + Math.min(40, p.speed) * 2.2) * density
      s.remainder += dt * rate
      while (s.remainder >= 1) {
        s.remainder--
        const before = s.remainder / rate
        const u = 1 - before / dt
        origin.lerpVectors(s.origin, e.position, u)
        axis.lerpVectors(s.axis, e.axis, u).normalize()
        origin.addScaledVector(axis, 0.03)
        release(p, dt - before, 4.5 + 6 * level, rand() < 0.33)
      }
      s.origin.copy(e.position)
      s.axis.copy(e.axis)
    }
    // Trapped air sheds at the shoulders and seams on entry. A small
    // residual stream also follows an unrigged player's movement.
    // Integrate the decaying trapped-air supply over this interval.
    const released = air * -Math.expm1(-3.1 * dt)
    const amount =
      ((185 * released) / 3.1 + dt * Math.min(40, p.speed) * (engines?.length ? 0.24 : 1.35)) *
      density
    remainder += amount
    while (remainder >= 1) {
      remainder--
      const u = 1 - remainder / amount
      origin.lerpVectors(last, body, u)
      const angle = rand() * tau
      origin.x += Math.sin(angle) * 0.27
      origin.z += Math.cos(angle) * 0.27
      origin.y += rand() * 0.95 - 0.47
      release(p, u * dt, 0)
    }
    air -= released
    last.copy(body)

    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
    eye.setFromMatrixPosition(camera.matrixWorld)
    let count = 0
    for (const q of pool) {
      if (q.age >= q.life) continue
      const h = dt + Math.min(0, q.age)
      q.age += dt
      // Integrate exponential entrainment exactly before adding buoyancy
      // and slower oscillation as bubbles separate from the propwash.
      const decay = Math.exp(-h * q.drag)
      q.at.addScaledVector(q.velocity, (1 - decay) / q.drag)
      q.velocity.multiplyScalar(decay)
      const drift = h * (1 - Math.exp(-q.age * 6))
      q.at.y += q.rise * drift
      q.at.x += drift * (0.085 + 0.17 * Math.sin(q.phase + 7 * q.age))
      q.at.z += drift * (0.05 + 0.13 * Math.cos(q.phase + 5 * q.age))
      if (q.at.y >= 0 || q.age >= q.life) {
        q.life = 0
        continue
      }
      // A downward jet spreads across the sediment. Redirect the lost
      // vertical speed outwards before the air rises clear of the bed.
      const bed = q.at.y < -2.5 ? bedHeight(q.at.x, q.at.z) : -Infinity
      if (q.at.y < bed + q.radius) {
        q.at.y = bed + q.radius
        if (q.velocity.y < 0) {
          const kick = Math.min(3, -q.velocity.y * 0.55)
          q.velocity.x += Math.cos(q.phase) * kick
          q.velocity.z += Math.sin(q.phase) * kick
          q.velocity.y = kick * 0.16
        }
      }
      const range = q.at.distanceTo(eye)
      const fade =
        smoothstep(range, 0.26, 1.15) *
        (1 - smoothstep(range, 11, 26)) *
        (1 - smoothstep(q.age / q.life, 0.57, 1))
      if (!fade) continue
      // Radius follows the cube root of the pressure ratio. A little
      // oblate wobble breaks up the silhouettes of the larger pockets.
      const radius = q.mist
        ? q.radius + q.age * 0.79
        : q.radius * Math.cbrt(q.pressure / (10.3 - q.at.y)) * (1 - 0.38 * Math.exp(-24 * q.age))
      const squash = q.mist ? 1 : 0.9 + 0.085 * Math.sin(q.phase + 11 * q.age)
      const alpha = fade * (q.mist ? 0.16 : 0.89) * smoothstep(-q.at.y, 0, radius)
      // A tilted billboard can reach above its centre by more than its
      // radius. Allow for its diagonal and the local seabed slope.
      const size = Math.min(radius, -q.at.y * 0.7, (q.at.y - bed) * 0.58)
      for (let corner = 0; corner < 4; corner++) {
        const u = corner % 2,
          v = corner >> 1
        const w = (2 * u - 1) * size,
          h = (2 * v - 1) * size * squash
        const k = count * 4 + corner
        pos.setXYZ(
          k,
          q.at.x + w * right.x + h * up.x,
          q.at.y + w * right.y + h * up.y,
          q.at.z + w * right.z + h * up.z,
        )
        uv.setXY(k, (u + Number(q.mist)) * 0.5, v)
        tint.setXYZW(k, 0.82, 0.98, 1, alpha)
      }
      count++
    }
    geo.setDrawRange(0, count * 6)
    mesh.visible = count > 0
    if (count) pos.needsUpdate = uv.needsUpdate = tint.needsUpdate = true
  }
}
