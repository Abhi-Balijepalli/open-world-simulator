import * as T from 'three'
import type { Engine } from './thrustVector.ts'
import type { Player } from './world.ts'

const { smoothstep, lerp } = T.MathUtils
const samples = 24,
  interval = 1 / 240

// Very short lived, low-density vapor. The bright near field is rendered
// independently by the nozzle volume. Blur the edges and break the cold
// shear layer into strands without a screen-space blur pass.
function vapor() {
  const w = 64,
    h = 256,
    data = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const u = (((i % w) + 0.5) / w) * 2 - 1,
      v = (2 * Math.PI * (Math.floor(i / w) + 0.5)) / h
    const curl = u + 0.087 * Math.sin(v * 2 + u * 3) + 0.044 * Math.sin(v * 7 + u * 6)
    const streak =
      0.52 +
      0.26 * Math.sin(35 * curl + v * 2) +
      0.16 * Math.sin(v * 9 - 61 * curl) +
      0.06 * Math.sin(v * 31 + u * 24)
    const density = Math.exp(-curl * curl * 7) * streak + 0.22 * Math.exp(-curl * curl * 32)
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255
    data[i * 4 + 3] = Math.min(255, density * 255)
  }
  const map = new T.DataTexture(data, w, h)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.wrapT = T.RepeatWrapping
  map.generateMipmaps = map.needsUpdate = true
  return map
}

function sample() {
  return { point: new T.Vector3(), axis: new T.Vector3(), strength: 0 }
}

// Emissions are left in the world at a fixed time interval, interpolating
// between actual nozzle positions for low refresh rates. The wake therefore
// curves through turns and peels away from the pilot as the engines cut.
export function jetWake(rig: T.Group) {
  const geo = new T.BufferGeometry()
  const n = (samples + 1) * 2
  const streaks = 6,
    vertices = 2 * n + streaks * 8
  const pos = new T.BufferAttribute(new Float32Array(vertices * 3), 3).setUsage(T.DynamicDrawUsage)
  const tint = new T.BufferAttribute(new Float32Array(vertices * 4), 4).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(vertices * 2), 2).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', pos)
  geo.setAttribute('color', tint)
  geo.setAttribute('uv', uv)
  const faces = []
  for (let i = 0; i < 2 * n; i += 2)
    if (i % n < n - 2) faces.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  for (let i = 2 * n; i < vertices; i += 4) faces.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  geo.setIndex(faces)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      map: vapor(),
      depthWrite: false,
      transparent: true,
      vertexColors: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      fog: false,
      toneMapped: false,
    }),
  )
  mesh.name = 'Jet wake'
  mesh.matrixWorldAutoUpdate = mesh.frustumCulled = mesh.visible = false
  rig.add(mesh)
  const streams = Array.from({ length: 2 }, () => ({
    last: sample(),
    history: Array.from({ length: samples }, sample),
    now: sample(),
  }))
  const streakSide = new T.Vector3(),
    drift = new T.Vector3(),
    perp = new T.Vector3(),
    next = new T.Vector3()
  const tangent = new T.Vector3(),
    side = new T.Vector3(),
    eye = new T.Vector3(),
    center = new T.Vector3(),
    lastCenter = new T.Vector3()
  let live = 0,
    cursor = 0,
    remainder = 0,
    initialized = false
  function reset() {
    mesh.visible = initialized = false
    live = cursor = remainder = 0
    for (const s of streams) for (const q of s.history) q.strength = 0
  }
  function update(dt: number, time: number, camera: T.Camera, p: Player, engines: Engine[]) {
    const density = Math.exp(-Math.max(0, p.y) / 8500)
    const moving = smoothstep(p.speed, 30, 95) * Math.sqrt(density)
    if (
      p.y < 0 ||
      dt > 0.12 ||
      (initialized && engines[0].position.distanceTo(streams[0].last.point) > dt * 480 + 2)
    )
      reset()
    for (let j = 0; j < 2; j++) {
      const e = engines[j],
        s = streams[j]
      s.now.point.copy(e.position)
      s.now.axis.copy(e.axis)
      s.now.strength = p.y < 0 ? 0 : moving * smoothstep(e.level, 0.65, 2.15)
      if (s.now.strength > 0.001) live = samples * interval
      if (!initialized) {
        s.last.point.copy(e.position)
        s.last.axis.copy(e.axis)
        s.last.strength = 0
      }
    }
    if (live <= 0) {
      mesh.visible = initialized = false
      return
    }
    if (!initialized) {
      for (const s of streams)
        for (const q of s.history) {
          q.point.copy(s.now.point)
          q.axis.copy(s.now.axis)
          q.strength = 0
        }
    }
    live -= dt
    initialized = true
    remainder += dt
    while (remainder >= interval) {
      remainder -= interval
      cursor = (cursor + 1) % samples
      const k = 1 - remainder / Math.max(dt, 1e-6)
      for (const { last, now, history } of streams) {
        const q = history[cursor]
        q.point.lerpVectors(last.point, now.point, k)
        q.axis.lerpVectors(last.axis, now.axis, k).normalize()
        q.strength = lerp(last.strength, now.strength, k)
      }
    }
    for (let j = 0; j < 2; j++) {
      const { last, now, history } = streams[j]
      last.point.copy(now.point)
      last.axis.copy(now.axis)
      last.strength = now.strength
      for (let k = 0; k <= samples; k++) {
        const q = k ? history[(cursor + 1 - k + samples) % samples] : now
        const age = k ? (k - 1) * interval + remainder : 0
        const a = age / (interval * samples)
        center.copy(q.point).addScaledVector(q.axis, 0.32 + 1.26 * (1 - Math.exp(-age * 63)))
        center.y += a * a * (0.11 + 0.13 * Math.sin(66 * (time - age) + j))
        tangent.subVectors(center, lastCenter)
        if (!k || tangent.lengthSq() < 1e-10) tangent.copy(q.axis)
        lastCenter.copy(center)
        eye.subVectors(camera.position, center)
        side.crossVectors(tangent, eye).normalize()
        const width = 0.105 + 0.145 * q.strength + a * (0.69 + 0.17 * Math.sin(78 * (time - age)))
        const fade =
          q.strength * (1 - a) ** 2 * smoothstep(a, 0, 0.115) * smoothstep(eye.length(), 0.92, 3.25)
        const index = j * n + k * 2
        for (let l = 0; l < 2; l++) {
          const r = (l * 2 - 1) * width
          pos.setXYZ(index + l, center.x + r * side.x, center.y + r * side.y, center.z + r * side.z)
          tint.setXYZW(index + l, 0.24 + a * 0.31, 0.61 + a * 0.15, 1, fade * 0.235)
          uv.setXY(index + l, l, a * 1.4 - time * 4 + j * 0.39)
        }
      }
      // Give each hot filament its boot's orientation at emission time.
      for (let r = 0; r < streaks; r++) {
        const seed = r * 9.718 + j * 61.27
        const f = (time * (9.2 + (r % 3) * 2) + seed) % 1
        const phase = f * 7.5
        const index = Math.floor(phase)
        const origin = history[(cursor - index + samples) % samples]
        const prev = history[(cursor - index - 1 + samples) % samples]
        const blend = phase - index
        const distance = f * (1.8 + (r % 4) * 0.49)
        const angle = seed + Math.floor(time * 9) * 0.05
        drift.lerpVectors(origin.axis, prev.axis, blend).normalize()
        perp.set(Math.cos(angle), Math.sin(angle), Math.sin(seed))
        perp.addScaledVector(drift, -perp.dot(drift)).normalize()
        drift.addScaledVector(perp, 0.06 + 0.11 * Math.abs(Math.sin(seed)))
        next.lerpVectors(origin.point, prev.point, blend).addScaledVector(drift, 0.55 + distance)
        eye.subVectors(camera.position, next)
        streakSide.crossVectors(drift, eye).normalize()
        const hot = lerp(origin.strength, prev.strength, blend)
        const alpha = hot * hot * Math.sin(f * Math.PI) ** 2 * smoothstep(eye.length(), 0.73, 2.05)
        const length = 0.047 + f * 0.181
        for (let l = 0; l < 4; l++) {
          const i = 2 * n + 4 * (j * streaks + r) + l
          const span = (l % 2 ? 1 : -1) * 0.016
          center
            .copy(next)
            .addScaledVector(streakSide, span)
            .addScaledVector(drift, l >= 2 ? length : 0)
          pos.setXYZ(i, center.x, center.y, center.z)
          uv.setXY(i, l % 2, 0.13 + 0.055 * (l >= 2 ? 1 : 0))
          tint.setXYZW(i, 1, 0.68, 0.33, l < 2 ? alpha : 0)
        }
      }
    }
    pos.needsUpdate = tint.needsUpdate = uv.needsUpdate = true
    mesh.visible = true
  }
  return { update, reset, mesh }
}
