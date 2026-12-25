import * as T from 'three'
import { bedHeight } from './bathymetry.ts'
import { random, type Player } from './world.ts'
import type { Engine } from './thrustVector.ts'

// An angled jet can skim above a downslope or meet an upslope much
// sooner than its height directly over the floor would imply.
const reach = 2.35
function contact({ position, axis }: Engine) {
  let gap = position.y - bedHeight(position.x, position.z)
  if (gap <= 0) return 0
  const step = reach / 6
  for (let i = 1; i <= 6; i++) {
    const d = step * i
    const next =
      position.y + axis.y * d - bedHeight(position.x + axis.x * d, position.z + axis.z * d)
    if (next <= 0) return step * (i - 1 + gap / (gap - next))
    gap = next
  }
  return reach
}

// Only the part of the plume that strikes sediment stirs up a cloud.
// Slow particles roll away from the impact and settle after the pilot leaves.
export function bedWash(parent: T.Group, field: T.DataTexture) {
  const n = 96,
    rgba = new Uint8Array(n * n * 4)
  const waves = field.image.data as Uint8Array
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = Math.floor(i / n)
    const p = (y * 256 + x) * 4
    const r = Math.hypot(x - 47.5, y - 47.5) / 48
    const d = T.MathUtils.smoothstep(1 - r, 0.02, 0.87)
    rgba.fill(255, i * 4, i * 4 + 3)
    rgba[i * 4 + 3] = d * (0.28 * waves[p + 2] + 0.66 * waves[p + 3] + 0.06 * waves[p])
  }
  const map = new T.DataTexture(rgba, n, n)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const count = 80
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({
      map,
      color: 0x9ba994,
      depthWrite: false,
      transparent: true,
      opacity: 0.15,
    }),
    count,
  )
  mesh.frustumCulled = mesh.visible = false
  mesh.count = 0
  mesh.name = 'Disturbed sediment'
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(mesh)
  const grains = Array.from({ length: count }, () => ({
    age: 4,
    life: 0,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    radius: 0,
    rise: 0,
  }))
  const prev = new T.Vector3(),
    m = new T.Matrix4(),
    size = new T.Vector3(),
    at = new T.Vector3()
  const rand = random(143)
  // A shared fractional count can assign every grain to the same boot
  // when the frame interval happens to divide the emission rate.
  const carry = new Float64Array(4)
  let next = 0
  return (dt: number, camera: T.Camera, p: Player, engines: readonly Engine[] | undefined) => {
    at.set(p.x, p.y, p.z)
    const reset = !(dt > 0 && dt <= 0.15 && p.y < 0 && Number.isFinite(at.lengthSq()))
    if (reset || prev.distanceToSquared(at) > 64) {
      for (const grain of grains) grain.age = grain.life
      mesh.visible = false
      mesh.count = 0
      carry.fill(0)
    }
    prev.copy(at)
    if (reset) return
    if (engines && p.y - bedHeight(p.x, p.z) < 3.5) {
      for (let i = 0; i < carry.length; i++) {
        const e = engines[i]
        if (!e) {
          carry[i] = 0
          continue
        }
        const { axis, position, level } = e
        if (
          axis.y > -0.25 ||
          axis.y < -1.001 ||
          level < 0.05 ||
          prev.distanceToSquared(position) > 16 ||
          !Number.isFinite(level + position.x + position.y + position.z + axis.x + axis.y + axis.z)
        ) {
          carry[i] = 0
          continue
        }
        const flight = contact(e)
        const strength =
          Math.min(1, level * 1.45) * -axis.y * (1 - T.MathUtils.smoothstep(flight, 0.15, reach))
        if (!strength) {
          carry[i] = 0
          continue
        }
        carry[i] += dt * strength * 26
        while (carry[i] >= 1) {
          carry[i]--
          const item = grains[next++ % count],
            angle = rand() * Math.PI * 2
          item.age = -dt + carry[i] / (26 * strength)
          item.life = 1.1 + rand() * 1.55
          item.x = position.x + axis.x * flight
          item.z = position.z + axis.z * flight
          item.y = bedHeight(item.x, item.z)
          const speed = 0.38 + rand() * 1.11
          item.vx = axis.x * 0.6 + Math.cos(angle) * speed
          item.vz = axis.z * 0.6 + Math.sin(angle) * speed
          item.rise = 0.2 + rand() * 0.34
          item.radius = (0.65 + rand() * 1.32) * Math.sqrt(strength)
        }
      }
    } else carry.fill(0)
    let active = 0
    for (const q of grains) {
      q.age += dt
      if (q.age >= q.life) continue
      const u = q.age / q.life,
        dist = 1 - Math.exp(-q.age * 1.95)
      const x = q.x + q.vx * dist,
        z = q.z + q.vz * dist
      const y = Math.max(q.y, bedHeight(x, z)) + 0.05 + q.rise * Math.sin(u * Math.PI)
      const width = q.radius * (0.22 + dist) * (1 - u * u)
      at.set(x, y, z)
      size.set(width, width * (0.35 + 0.4 * u), 1)
      mesh.setMatrixAt(active++, m.compose(at, camera.quaternion, size))
    }
    mesh.count = active
    mesh.visible = active > 0
    if (active) mesh.instanceMatrix.needsUpdate = true
  }
}
