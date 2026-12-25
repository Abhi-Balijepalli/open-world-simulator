import { surfaceSplash } from './splash.ts'
import { plumes } from './plumes.ts'
import { debris } from './debris.ts'
import * as T from 'three'
import {
  emitter,
  integrate,
  particleScale,
  type SupportHeight,
  type SecondaryContact,
} from './particles.ts'
import { clamp, land, terrainHeight, type Player } from './world.ts'

export function particles(scene: T.Scene) {
  const capacity = 1800
  const { emit, pool } = emitter(capacity)
  const data = new T.Object3D()
  // Perturb shared corners identically to keep the broken faces watertight.
  const rock = new T.IcosahedronGeometry(0.6)
  const corners = rock.getAttribute('position')
  for (let i = 0; i < corners.count; i++) {
    const x = corners.getX(i),
      y = corners.getY(i),
      z = corners.getZ(i)
    const k = 0.97 + 0.33 * Math.sin(45 * x + 23 * y - 6 * z + 1.1)
    corners.setXYZ(i, x * k + 0.19 * y, y * k, z * k)
  }
  rock.computeVertexNormals()
  const solid = new T.InstancedMesh(rock, new T.MeshLambertMaterial(), capacity)
  const panes = new T.InstancedMesh(
    new T.TetrahedronGeometry(0.72),
    new T.MeshStandardMaterial({
      metalness: 0.4,
      roughness: 0.13,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    }),
    capacity,
  )
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(0.64),
    new T.MeshBasicMaterial({
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    capacity,
  )
  const slabs = new T.InstancedMesh(
    new T.BoxGeometry(1.13, 0.18, 0.72),
    new T.MeshLambertMaterial(),
    capacity,
  )
  const mist = plumes(scene, capacity)
  const water = surfaceSplash(scene)
  const colors = {
    panel: 0xaba49c,
    steel: 0x686969,
    glass: 0xcde4f1,
    concrete: 0x998e83,
    spark: 0xffab58,
  }
  const color = new T.Color(),
    tilt = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    velocity = new T.Vector3()
  solid.name = 'Fractured concrete'
  panes.name = 'Glass shards'
  slabs.name = 'Broken floor panels'
  sparks.name = 'Incandescent chips'
  const meshes = [solid, slabs, panes, sparks]
  for (const m of meshes) {
    m.geometry.computeBoundingBox()
    m.frustumCulled = false
    m.count = 0
    m.setColorAt(0, color)
    scene.add(m)
  }
  const ring = new T.Mesh(
    new T.RingGeometry(0.94, 1, 96),
    new T.MeshBasicMaterial({
      color: 0xeafcff,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
  )
  ring.visible = false
  scene.add(ring)
  let wave = 0,
    maxRadius = 0,
    duration = 0
  function pressure(
    x: number,
    y: number,
    z: number,
    radius: number,
    life: number,
    axis: T.Vector3,
  ) {
    ring.position.set(x, y, z)
    ring.quaternion.setFromUnitVectors(velocity.set(0, 0, 1), axis)
    ring.visible = true
    maxRadius = radius
    wave = duration = life
  }

  let skim = 0,
    remainder = 0,
    wake = 0,
    supersonic = false
  function propulsion(dt: number, p: Player, hasEngines: boolean) {
    const mach = p.speed / (343 - 48 * clamp(p.y / 11000, 0, 1))
    if (!supersonic && mach >= 1) {
      pressure(p.x, p.y, p.z, 24, 0.65, new T.Vector3(p.vx, p.vy, p.vz).normalize())
      emit('spray', p.x, p.y, p.z, 52, 10)
    }
    supersonic = mach >= (supersonic ? 0.94 : 1)
    wake += dt
    if (wake < 0.04) return
    wake %= 0.04
    // The underwater wake follows individual nozzle positions in diveWake.
    if (p.grounded || p.y < 0) return
    if (hasEngines) {
      // Street particles already resolve the individual nozzle contacts.
      return
    } else if (!land(p.x, p.z)) {
      if (p.y < 3 && p.speed > 1 && skim <= 0) {
        water.splash(p, 1)
        skim = 0.58
      }
    } else {
      const floor = terrainHeight(p.x, p.z)
      if (p.y - floor < 3.1 && Math.abs(p.vy) > 1) emit('dust', p.x, floor + 0.4, p.z, 1, 3)
    }
  }
  function tick(
    dt: number,
    camera: T.Camera,
    contact?: SecondaryContact,
    player?: Player,
    hasEngines = false,
    supportHeight?: SupportHeight,
  ) {
    if (!Number.isFinite(dt) || dt < 0) return
    skim -= dt
    if (player) propulsion(dt, player, hasEngines)
    water.tick(dt, camera)
    if (ring.visible) {
      wave = Math.max(0, wave - dt)
      ring.scale.setScalar(maxRadius * (1 - (wave / duration) ** 2))
      ring.material.opacity = 0.57 * (wave / duration) ** 2
      ring.visible = wave > 0
    }
    // Limit physics catch-up after a suspended tab. Surface timing uses
    // the full interval so old splashes expire before rendering resumes.
    remainder += Math.min(dt, 0.25)
    while (remainder >= 1 / 120) {
      for (const q of pool) if (q.age < q.life) integrate(q, 1 / 120, contact, supportHeight)
      remainder -= 1 / 120
    }
    for (const m of meshes) m.count = 0
    for (const q of pool) {
      if (q.age >= q.life) continue
      if (q.kind === 'dust' || q.kind === 'smoke' || q.kind === 'spray' || q.kind === 'bubble') {
        mist.order.push(q)
        continue
      }
      const mesh =
        q.kind === 'spark'
          ? sparks
          : q.kind === 'glass'
            ? panes
            : q.kind === 'panel'
              ? slabs
              : solid
      const life = 1 - q.age / q.life
      const s = particleScale(q)
      data.position.set(q.x, q.y, q.z)
      color.set(colors[q.kind]).multiplyScalar(0.86 + q.spin * 0.065)
      if (mesh === sparks) {
        velocity.set(q.vx, q.vy, q.vz)
        data.scale.set(s, s + 0.025 * velocity.length(), s)
        data.quaternion.setFromUnitVectors(up, velocity.normalize())
        color.multiplyScalar(0.9 + 2.8 * life)
      } else {
        const t = q.age
        if (q.sleep) data.rotation.set(0, q.spin * 8, 0)
        else data.rotation.set(t * q.spin, t * 0.63 * q.spin, q.spin)
        if (q.kind === 'panel') data.scale.set(s, s, s * (0.9 + 0.16 * q.spin))
        else if (q.kind === 'steel') data.scale.set(s * 0.21, s * 0.18, s * 1.35)
        else if (q.kind === 'glass') data.scale.set(s * 0.66, s * 0.06, s * 1.6)
        else data.scale.set(s * (0.63 + 0.14 * q.spin), s * 0.77, s * (0.82 - 0.11 * q.spin))
        if (q.sleep && q.restHeight !== undefined) {
          // The lowest vertex stays on the supporting plane throughout the fade.
          const normal = velocity.set(-(q.slopeX ?? 0), 1, -(q.slopeZ ?? 0)).normalize()
          data.quaternion.premultiply(tilt.setFromUnitVectors(up, normal))
          data.position.y =
            q.restHeight - (mesh.geometry.boundingBox!.min.y * data.scale.y) / normal.y
        }
      }
      data.updateMatrix()
      mesh.setMatrixAt(mesh.count, data.matrix)
      mesh.setColorAt(mesh.count++, color)
    }
    for (const m of meshes) {
      m.visible = m.count > 0
      if (!m.visible) continue
      m.instanceMatrix.needsUpdate = true
      m.instanceColor!.needsUpdate = true
    }
    mist.draw(camera)
  }
  function splash(p: Player, speed = p.speed) {
    water.splash(p, speed)
    skim = 0.58
  }
  function clearWater() {
    water.clear()
    skim = wake = 0
  }
  return {
    ...debris(emit),
    emit,
    tick,
    splash,
    clearWater,
    clear() {
      for (const q of pool) q.age = q.life
      for (const m of meshes) {
        m.visible = false
        m.count = 0
      }
      mist.mesh.geometry.setDrawRange(0, 0)
      mist.mesh.visible = ring.visible = supersonic = false
      clearWater()
      remainder = 0
    },
  }
}
