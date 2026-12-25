import * as T from 'three'
import { clamp, random, type Player } from './world.ts'

const sectors = 84,
  drops = 190,
  slots = 3,
  tau = Math.PI * 2

// Repeating broken whitewater and a separate refracting drop. Keeping
// both in one atlas lets the entire impact share a transparent draw.
function surfaceMap() {
  const n = 128,
    pixels = new Uint8Array(n * n * 8),
    rand = random(140)
  for (let k = 0; k < n * n * 2; k++) {
    const u = ((k % n) + 0.5) / n,
      v = (Math.floor(k / n) + 0.5) / n,
      a = u * tau
    const x = 2 * u - 1,
      y = 2 * v - 3
    const r = Math.hypot(x, y)
    const line = v - 0.5 + 0.078 * Math.sin(7 * a) + 0.064 * Math.sin(19 * a + 12 * v)
    const churn = Math.sin(21 * a + 11 * v) * Math.cos(7 * a - 16 * v)
    const froth =
      (0.42 + 0.41 * churn + 1.13 * rand() ** 3) *
      (Math.exp(-line * line * 21) + 0.47 * Math.exp(-88 * (line + 0.18) ** 2))
    const glint =
      0.24 +
      0.53 * Math.exp(-30 * (r - 0.71) ** 2) +
      0.76 * Math.exp(-9 * ((x + 0.32) ** 2 + (y - 0.34) ** 2))
    pixels.fill(255, 4 * k, 4 * k + 3)
    pixels[4 * k + 3] =
      255 * clamp(v < 1 ? froth : glint * (1 - T.MathUtils.smoothstep(r, 0.82, 0.99)), 0, 1)
  }
  const map = new T.DataTexture(pixels, n, n * 2)
  map.wrapS = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

export function surfaceSplash(scene: T.Scene) {
  const rand = random(51)
  const impacts = Array.from({ length: slots }, () => ({
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    age: 2,
    k: 0,
    phase: 0,
  }))
  const spray = Array.from({ length: drops }, () => ({
    angle: tau * rand(),
    rise: 0.36 + 0.64 * rand(),
    run: 0.4 + rand(),
    delay: 0.14 * rand(),
    size: 0.003 + 0.008 * rand() ** 2,
  }))
  const geo = new T.BufferGeometry(),
    total = slots * (sectors * 2 + drops)
  const dynamic = (n: number) =>
    new T.BufferAttribute(new Float32Array(total * 4 * n), n).setUsage(T.DynamicDrawUsage)
  const pos = dynamic(3),
    uv = dynamic(2),
    color = dynamic(4)
  const faces = []
  for (let i = 0; i < total * 4; i += 4) faces.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  geo.setIndex(faces)
  geo.setDrawRange(0, 0)
  geo.setAttribute('position', pos)
  geo.setAttribute('uv', uv)
  geo.setAttribute('color', color)
  const normal = new T.BufferAttribute(new Float32Array(total * 12), 3)
  for (let i = 0; i < normal.count; i++) normal.setY(i, 1)
  geo.setAttribute('normal', normal)
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      map: surfaceMap(),
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexColors: true,
    }),
  )
  mesh.name = 'Surface splash'
  mesh.visible = mesh.frustumCulled = false
  scene.add(mesh)
  let cursor = 0
  function splash(p: Player, speed = p.speed) {
    if (!Number.isFinite(p.x + p.z + p.vx + p.vz + speed)) return
    const w = impacts[cursor]
    cursor = (cursor + 1) % slots
    w.x = p.x
    w.z = p.z
    w.k = clamp(Math.sqrt(Math.abs(speed) / 84), 0.08, 1)
    w.age = 0
    w.phase = tau * rand()
    const carry = Math.min(0.105, 3 / Math.max(1, Math.hypot(p.vx, p.vz)))
    w.vx = p.vx * carry
    w.vz = p.vz * carry
  }
  const side = new T.Vector3(),
    velocity = new T.Vector3(),
    view = new T.Vector3()
  function tick(dt: number, camera: T.Camera) {
    if (!Number.isFinite(dt) || dt < 0) return
    let j = 0
    view.setFromMatrixColumn(camera.matrixWorld, 2)
    for (const w of impacts) {
      if (w.age >= 2) continue
      w.age += dt
      const { age: t, k, phase } = w
      if (t >= 2 || camera.position.y < 0 || camera.position.distanceToSquared(w) > 10000) continue
      const travel = 1 - Math.exp(-1.65 * t)
      const x = w.x + w.vx * travel * 0.37,
        z = w.z + w.vz * travel * 0.37
      const radius = 0.21 + travel * (1.9 + 4 * k)
      const height = Math.max(0, t * (1.72 + 1.87 * k - 4.905 * t))
      const fade = (0.42 + 0.53 * k) * (1 - t * 0.5) ** 2
      // A lifting fringe curls away from the expanding footprint. Cut
      // holes in the sheet before its tips fall back into the foam.
      for (let band = 0; band < (height > 0.002 ? 2 : 1); band++) {
        for (let i = 0; i < sectors; i++)
          for (let m = 0; m < 4; m++) {
            const u = (i + (m % 2)) / sectors,
              v = m >> 1,
              a = tau * u
            const chop =
              0.5 + 0.25 * Math.sin(11 * a + phase) + 0.25 * Math.cos(19 * a - phase + 2 * t)
            const rim = radius * (0.95 + 0.067 * chop + 0.05 * Math.cos(5 * a + phase))
            const rr = band
              ? rim - 0.09 + v * height * 0.42
              : rim + (v - 0.5) * (0.49 + 0.74 * travel)
            const y = band
              ? 0.02 + height * v * (0.34 + 1.29 * chop)
              : 0.017 + 0.036 * chop * (1 - v)
            pos.setXYZ(j, x + rr * Math.cos(a), y, z + rr * Math.sin(a))
            uv.setXY(j, u * 3 + w.phase * 0.5, v * 0.5)
            color.setXYZW(
              j++,
              0.52,
              0.79,
              0.9,
              Math.min(1, fade * (0.35 + chop) * (band ? 1.3 : 1)),
            )
          }
      }
      // A ballistic fan. Stretch each millimetre-scale drop along its
      // instantaneous velocity for a short camera exposure.
      for (let i = 0; i < 72 + 118 * k; i++) {
        const d = spray[i],
          time = t - d.delay
        const vy = d.rise * (2.25 + 4.4 * k)
        const py = 0.026 + time * (vy - 4.905 * time)
        if (time < 0 || py < 0.026) continue
        const a = d.angle + phase,
          dx = Math.cos(a),
          dz = Math.sin(a),
          speed = d.run * (1.86 + 3.4 * k)
        velocity.set(dx * speed + w.vx, vy - 9.81 * time, dz * speed + w.vz)
        const px = w.x + dx * (0.18 + d.delay * 2) + velocity.x * time
        const pz = w.z + dz * (0.18 + d.delay * 2) + velocity.z * time
        side.crossVectors(view, velocity).normalize()
        const size = d.size * (1 + 0.5 * k)
        const alpha = 0.92 * (1 - T.MathUtils.smoothstep((time * 4.905) / vy, 0.73, 1))
        for (let m = 0; m < 4; m++) {
          const u = m % 2,
            v = m >> 1,
            width = (u * 2 - 1) * size,
            exposure = (v * 2 - 1) * 0.005
          pos.setXYZ(
            j,
            px + side.x * width + velocity.x * exposure,
            Math.max(0, py + side.y * width + velocity.y * exposure),
            pz + side.z * width + velocity.z * exposure,
          )
          uv.setXY(j, u, 0.5 + 0.5 * v)
          color.setXYZW(j++, 0.76, 0.9, 1, alpha)
        }
      }
    }
    geo.setDrawRange(0, j * 1.5)
    mesh.visible = j > 0
    if (j) pos.needsUpdate = uv.needsUpdate = color.needsUpdate = true
  }
  return {
    splash,
    tick,
    clear() {
      for (const w of impacts) w.age = 2
      geo.setDrawRange(0, 0)
      mesh.visible = false
    },
  }
}
