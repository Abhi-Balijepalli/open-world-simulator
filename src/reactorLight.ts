import * as T from 'three'
import { aimDirection } from './reticle.ts'
import type { coreCharge } from './coreCharge'
import type { localSuit } from './localSuit'

type Settings = ReturnType<typeof coreCharge>
const forward = new T.Vector3(0, 0, 1)
const params = {
  transparent: true,
  depthWrite: false,
  fog: false,
  toneMapped: false,
  blending: T.AdditiveBlending,
  side: T.DoubleSide,
  forceSinglePass: true,
}

// Sample a linear-light core, a short corona and a faint optical streak.
// The same bounded texture and billboard geometry run on either renderer.
function profile(kind: 'bloom' | 'beam' | 'ring') {
  const w = 256,
    h = kind === 'beam' ? 2 : w
  const data = new Uint8Array(4 * w * h)
  for (let i = 0; i < w * h; i++) {
    const x = (((i % w) + 0.5) / w) * 2 - 1,
      y = ((Math.floor(i / w) + 0.5) / h) * 2 - 1
    const r = kind === 'beam' ? Math.abs(x) : Math.hypot(x, y)
    const v =
      kind === 'ring'
        ? Math.exp(-((r - 0.82) ** 2) * 1800) + 0.26 * Math.exp(-((r - 0.78) ** 2) * 130)
        : kind === 'beam'
          ? Math.exp(-r * r * 75) * 0.84 + Math.exp(-r * r * 6) * 0.24
          : Math.exp(-r * r * 360) +
            0.45 * Math.exp(-r * 9) +
            0.22 * Math.exp(-r * r * 5) +
            0.3 * Math.exp(-Math.abs(y) * 130 - Math.abs(x) * 4)
    const j = i * 4
    data[j] = data[j + 1] = data[j + 2] = 255
    data[j + 3] = Math.min(255, Math.round(255 * v))
  }
  const map = new T.DataTexture(data, w, h)
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

export function reactorLight(scene: T.Scene) {
  const group = new T.Group()
  group.name = 'Reactor discharge'
  group.visible = false
  scene.add(group)
  const iris = new T.PlaneGeometry(),
    bloom = profile('bloom'),
    ring = profile('ring')
  function layer(
    name: string,
    color: number,
    map: T.Texture | null = bloom,
    geometry: T.BufferGeometry = iris,
  ) {
    const material = new T.MeshBasicMaterial({ ...params, color, map })
    const mesh = new T.Mesh(geometry, material)
    mesh.name = name
    mesh.renderOrder = 6
    group.add(mesh)
    return mesh
  }
  const source = layer('Core bloom', 0x53ccff),
    lens = layer('Reactor lens', 0xddfbff)
  const aperture = layer('Charge arc', 0x5ddaff, ring)
  const plasma = layer('Beam sheath', 0x299aff, profile('beam'))
  const jet = layer(
    'Reactor beam',
    0xd2fcff,
    null,
    new T.CylinderGeometry(1.2, 0.61, 1, 16, 1, true).rotateX(Math.PI / 2),
  )
  const impact = layer('Impact bloom', 0xff923c)
  const center = layer('Impact flash', 0xfff8d6)
  const wave = layer('Pressure wave', 0xffcb79, ring)
  // These stay depth-tested against the pilot as the camera orbits. A dim
  // optical halo is independent of the much brighter discharge effect.
  const idle = layer('Reactor inlay', 0x78dfff)
  const eyes = [layer('Left visor light', 0x96eaff), layer('Right visor light', 0x96eaff)]
  scene.add(idle, ...eyes)
  function inlays(camera: T.Camera, actor?: ReturnType<ReturnType<typeof localSuit>['active']>) {
    const close =
      !!actor && actor.model.visible && camera.position.distanceToSquared(actor.emitter) < 100
    idle.visible = close && actor.inlays.core
    if (idle.visible && actor) {
      idle.position.copy(actor.inlays.flare)
      idle.quaternion.copy(camera.quaternion)
      idle.scale.set(0.65, 0.52, 1)
      idle.material.opacity = 0.39
    }
    const lenses = close && actor.inlays.eyes
    for (let i = 0; i < 2; i++) {
      const light = eyes[i]
      light.visible = !!lenses
      if (!lenses) continue
      light.position.copy(lenses[i])
      light.quaternion.copy(camera.quaternion)
      light.scale.set(0.23, 0.12, 1)
      light.material.opacity = 0.72
    }
  }
  idle.visible = eyes[0].visible = eyes[1].visible = false
  // Keep the light count fixed through charge/release to avoid recompilation.
  const blue = new T.PointLight(0x6dd6ff, 0, 3.6, 2)
  const amber = new T.PointLight(0xff923b, 0, 28, 2)
  blue.name = 'Reactor spill'
  amber.name = 'Impact spill'
  scene.add(blue, amber)
  const origin = new T.Vector3(),
    axis = new T.Vector3(),
    eye = new T.Vector3(),
    right = new T.Vector3(),
    normal = new T.Vector3(),
    basis = new T.Matrix4()
  function reset() {
    group.visible = false
    blue.intensity = amber.intensity = 0
  }
  function render(
    camera: T.PerspectiveCamera,
    emitter: T.Vector3,
    end: T.Vector3,
    s: Settings,
    first: boolean,
    hit: boolean,
    time: number,
    halo = emitter,
  ) {
    group.visible = true
    const { amount, age, power, blast } = s
    const drive = amount ** 1.6 + blast
    const flare = 1 + 0.04 * Math.cos(71 * time) + 0.09 * Math.sin(47 * time)
    const on = blast > 0
    const strength = (0.19 + 0.81 * power) * Math.min(1, blast * 2.5)
    const after = hit ? Math.max(0, 1 - age / 1.23) ** 2 * power : 0
    const flash = hit ? Math.exp(-age * 6) * (0.26 + 0.74 * power) : 0
    // Hidden helmet geometry still has a real chest socket. Only displace
    // the near end visually when the head camera is almost inside the beam.
    origin.copy(emitter)
    if (first) origin.set(0, -0.42, -0.32).applyQuaternion(camera.quaternion).add(camera.position)
    if (on) axis.subVectors(end, origin).normalize()
    else aimDirection(camera, axis)
    blue.position.copy(emitter).addScaledVector(axis, 0.33)
    blue.intensity = (amount ** 2 * 0.44 + blast * 1.7) * flare
    amber.position.copy(end).addScaledVector(axis, -2.8)
    amber.intensity = 3200 * flash + 550 * after
    const glow = (
      mesh: typeof source,
      p: T.Vector3,
      size: number,
      intensity: number,
      shape = 1,
    ) => {
      mesh.visible = intensity > 0.001
      if (!mesh.visible) return
      mesh.position.copy(p)
      mesh.quaternion.copy(camera.quaternion)
      mesh.scale.set(size * shape, size, 1)
      mesh.material.opacity = intensity
    }
    glow(source, halo, 1.3 + drive * 1.8, first ? 0 : drive * 0.83 * flare)
    glow(lens, halo, 0.26 + drive * 0.57, first ? 0 : drive * 1.28)
    glow(aperture, halo, 0.15 + 0.56 * (1 - amount), first ? 0 : 0.34 * amount)
    if (aperture.visible) {
      aperture.position.addScaledVector(axis, 0.045)
      aperture.quaternion.setFromUnitVectors(forward, axis)
    }
    const distance = end.distanceTo(origin)
    jet.visible = plasma.visible = on && distance > 0.05
    if (jet.visible) {
      jet.position.lerpVectors(origin, end, 0.5)
      jet.quaternion.setFromUnitVectors(forward, axis)
      const radius = (0.025 + 0.108 * power) * Math.sqrt(blast) * flare
      jet.material.opacity = Math.min(1, blast * 4)
      jet.scale.set(radius, radius, distance)
      // The beam is a 3D core plus a smooth camera-facing falloff that
      // remains perpendicular to its axis for oblique and chase angles.
      eye.subVectors(camera.position, origin)
      right.crossVectors(axis, eye)
      if (right.lengthSq() < 1e-8) right.set(1, 0, 0).applyQuaternion(camera.quaternion)
      right.normalize()
      normal.crossVectors(right, axis).normalize()
      plasma.quaternion.setFromRotationMatrix(basis.makeBasis(right, axis, normal))
      plasma.position.copy(jet.position)
      plasma.scale.set(radius * 18, distance, 1)
      plasma.material.opacity = 1.24 * Math.sqrt(blast)
    }
    if (!hit) {
      impact.visible = wave.visible = center.visible = false
      return
    }
    eye.subVectors(camera.position, end).normalize()
    const point = normal.copy(end).addScaledVector(eye, Math.min(1.7, distance * 0.15))
    const scale = Math.min(1, distance / 15) * (0.48 + power * 0.52)
    glow(impact, point, scale * (13 + 17 * flash), after * 0.56 + flash * 0.7)
    glow(center, point, scale * (4.2 + 9 * flash), (strength + flash) * flare)
    const span = Math.min(age / 0.53, 1)
    glow(wave, point, scale * (1 + 23 * span), 0.56 * power * (1 - span) ** 2)
    if (wave.visible) wave.quaternion.setFromUnitVectors(forward, axis)
  }
  return { render, reset, inlays }
}
