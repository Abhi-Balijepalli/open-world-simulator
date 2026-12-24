import * as T from 'three'
import { emitter, integrate, type SecondaryContact } from './particles'
import { clamp, type Player } from './world'

export function particles(scene: T.Scene) {
  const { emit, pool } = emitter()
  const data = new T.Object3D()
  const solid = new T.InstancedMesh(new T.DodecahedronGeometry(0.66), new T.MeshLambertMaterial(), 1800)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const c = canvas.getContext('2d')!,
    g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, '#fff9')
  g.addColorStop(0.47, '#fff4')
  g.addColorStop(1, '#fff0')
  c.fillStyle = g
  c.fillRect(0, 0, 64, 64)
  const mist = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas), depthWrite: false, transparent: true }),
    1800,
  )
  const colors = {
    steel: 0x737577,
    smoke: 0x534f4d,
    glass: 0xb1efff,
    concrete: 0x978677,
    dust: 0xdac3a8,
    spray: 0xd7ffff,
    spark: 0xffb632,
    bubble: 0xb3ffff,
  }
  const color = new T.Color()
  solid.frustumCulled = mist.frustumCulled = false
  scene.add(solid, mist)
  let remainder = 0
  function tick(dt: number, camera: T.Camera, contact?: SecondaryContact) {
    remainder += dt
    while (remainder >= 1 / 120) {
      for (const q of pool) if (q.age < q.life) integrate(q, 1 / 120, contact)
      remainder -= 1 / 120
    }
    solid.count = mist.count = 0
    for (const q of pool) {
      if (q.age >= q.life) continue
      const dust = q.kind === 'dust',
        fog = dust || q.kind === 'spray' || q.kind === 'bubble'
      const mesh = fog ? mist : solid
      const s = q.size * (1 + (dust ? 3 * q.age : 0)) * clamp((q.life - q.age) * 2, 0, 1)
      data.position.set(q.x, q.y, q.z)
      if (fog) data.quaternion.copy(camera.quaternion)
      else data.rotation.set(q.age * q.spin, q.age * 0.63 * q.spin, 0)
      data.scale.set(s, q.kind === 'glass' ? s * 0.09 : s, q.kind === 'spark' ? s * 4 : s)
      data.updateMatrix()
      mesh.setMatrixAt(mesh.count, data.matrix)
      mesh.setColorAt(mesh.count++, color.set(colors[q.kind]))
    }
    for (const m of [solid, mist]) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
  function splash(p: Player, speed = p.speed) {
    const force = clamp(Math.abs(speed) * 0.22, 5, 44)
    emit('spray', p.x, 0.1, p.z, Math.round(force * 9), force)
    emit('bubble', p.x, -2, p.z, 90, force * 0.22)
  }
  return {
    emit,
    tick,
    splash,
    clear() {
      for (const q of pool) q.age = q.life
    },
  }
}
