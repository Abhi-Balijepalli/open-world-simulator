import * as T from 'three'
import { type Player, random } from './world'
import { skyUniforms } from './climate'
import { pilotTransmission } from './pilotLighting'
import { type Column, column, swell } from './waterColumn'
import { diveWake } from './diveWake'
import { caustics } from './caustics'
import { bedWash } from './bedWash'
import { bedHeight } from './bathymetry'
import { seabed } from './seabed'
import { shoal } from './shoal'
import type { localSuit } from './localSuit'
import type { damage } from './damage'

type Pilot = ReturnType<ReturnType<typeof localSuit>['active']>
const layer = 3

// Suspended plankton and silt make movement visible even out over deep water.
// Wrap the volume, not the individual coordinates relative to the pilot.
function suspension(parent: T.Group) {
  const count = 1980,
    extent = 22
  const rand = random(325)
  const shape = new T.PlaneGeometry()
  const rgba = new Uint8Array(32 * 32 * 4)
  for (let i = 0; i < 1024; i++) {
    const d2 = ((i % 32) - 15.5) ** 2 + (Math.floor(i / 32) - 15.5) ** 2
    rgba.fill(255, 4 * i, 4 * i + 3)
    rgba[4 * i + 3] = 202 * Math.exp(-d2 * 0.026) + 50 * Math.exp(-d2 * 0.14)
  }
  const map = new T.DataTexture(rgba, 32, 32)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const silt = new T.InstancedMesh(
    shape,
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      fog: false,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
    count,
  )
  silt.name = 'Suspended sediment'
  silt.frustumCulled = false
  parent.add(silt)
  const grains = Array.from({ length: count }, () => ({
    x: rand() * extent,
    y: rand() * extent,
    z: rand() * extent,
    phase: rand() * 6.283,
    size: 0.02 + 0.062 * rand() ** 3,
    speed: 0.018 + rand() * 0.056,
    scatter: 0.1 + rand() ** 4 * 0.58,
  }))
  const matrix = new T.Matrix4(),
    point = new T.Vector3(),
    scale = new T.Vector3(),
    tint = new T.Color()
  const wrap = (v: number) => v - extent * Math.round(v / extent)
  return (t: number, camera: T.Camera, quality: number, light: number) => {
    const eye = camera.position
    let n = 0
    const max = [680, 1120, 1690, count][quality]
    for (let i = 0; i < max; i++) {
      const g = grains[i],
        phase = g.phase + t * 0.27
      point.set(
        wrap(g.x - eye.x + t * 0.096 + 0.16 * Math.sin(phase)),
        wrap(g.y - eye.y - t * g.speed + 0.09 * Math.cos(phase)),
        wrap(g.z - eye.z + t * 0.032 + 0.14 * Math.cos(phase * 0.9)),
      )
      const r = point.length()
      if (r > 11 || r < 0.39 || eye.y + point.y > 0) continue
      const falloff =
        T.MathUtils.smoothstep(r, 0.39, 1.15) * (1 - T.MathUtils.smoothstep(r, 4.3, 11))
      scale.set(g.size * (0.6 + 0.35 * Math.sin(phase)), g.size, 1)
      silt.setMatrixAt(n, matrix.compose(point.add(eye), camera.quaternion, scale))
      silt.setColorAt(
        n++,
        tint.setRGB(0.57, 0.93, 0.89).multiplyScalar(falloff * g.scatter * light),
      )
    }
    silt.count = n
    silt.instanceMatrix.needsUpdate = true
    silt.instanceColor!.needsUpdate = true
  }
}

export function dive(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  fog: T.FogExp2,
  physics: Pick<ReturnType<typeof damage>, 'foundations' | 'lightRange'>,
  native?: Column,
) {
  const group = new T.Group()
  group.name = 'Below the Sound'
  group.visible = false
  scene.add(group)
  const waves = swell(),
    weather = new T.Vector2(),
    water = new T.Color()
  const glass = (native ?? column)(
    waves,
    weather,
    water,
    skyUniforms.solar.value,
    () => skyUniforms.skyMap.value ?? waves,
  )
  const vault = new T.Mesh(new T.SphereGeometry(104, 32, 16), glass)
  vault.name = 'Refracted surface'
  vault.renderOrder = 9
  const fill = new T.HemisphereLight(0xb0f6ea, 0x416c87, 1.3)
  const light = new T.DirectionalLight(0xb8f5ef, 2.35)
  light.position.set(-0.58, 0.85, -0.39)
  const lamp = new T.SpotLight(0xd6f8ff, 72, 22, 0.58, 0.91)
  lamp.name = 'Dive light'
  group.add(vault, fill, light, lamp, lamp.target)
  const bottom = seabed(group, physics.foundations()),
    fish = shoal(group),
    wake = diveWake(group),
    motes = suspension(group)
  const project = caustics(group)
  const stir = bedWash(group, waves)
  // Exclude the daylight city, including the airborne jets and lens sprites.
  // The suit and its first-person rig remain on both layers across a reload.
  group.traverse((o) => o.layers.set(layer))
  const both = (o: T.Object3D) => o.layers.enable(layer)
  camera.children.forEach((o) => o.traverse(both))
  scene.children.forEach((o) => {
    if (/^Shoulder (jet|plume)/.test(o.name)) o.traverse(both)
  })
  let pilot: Pilot
  const aim = new T.Vector3()
  return (t: number, dt: number, p: Player, actor: Pilot, quality: number, scenic: boolean) => {
    if (actor !== pilot) {
      pilot = actor
      actor?.model.traverse(both)
      actor?.hands.traverse(both)
    }
    if (p.y >= 0) {
      if (group.visible) {
        pilotTransmission.setScalar(1)
        camera.layers.set(0)
        group.visible = false
        wake(0, camera, p, undefined, quality)
        stir(0, camera, p, undefined)
      }
      return
    }
    group.visible = true
    camera.layers.set(layer)
    const eye = camera.position
    const h = Math.max(0, -eye.y)
    const cloud = skyUniforms.storm.value
    const transmission = Math.exp(-0.046 * h) * (1 - 0.56 * cloud)
    const strength = 0.085 + 0.915 * transmission
    pilotTransmission.set(
      0.095 + 0.48 * transmission,
      0.38 + 0.51 * transmission,
      0.44 + 0.5 * transmission,
    )
    water.setRGB(0.006 * strength, 0.125 * strength, 0.137 * strength ** 0.8)
    fog.color.copy(water)
    fog.density = 0.056 + 0.016 * (1 - strength)
    scene.environmentIntensity = 0.028 + 0.074 * transmission
    weather.set(t, cloud)
    vault.position.copy(eye)
    fill.intensity = 0.24 + 1.76 * transmission
    light.intensity = 0.19 + (quality ? 1.96 : 2.77) * transmission
    project(t, eye, transmission, quality)
    camera.getWorldDirection(aim)
    // Extend the beam past the gloves in open water, retracting the
    // emitter into the pilot envelope under low ceilings and near walls.
    lamp.position.set(p.x, Math.min(-0.07, p.y + 0.38), p.z)
    const reach = 3.5
    const range = physics.lightRange(lamp.position, aim, reach)
    const extension = T.MathUtils.smoothstep(range, 0.8, 2.5) * 0.55
    lamp.position.addScaledVector(aim, extension)
    lamp.position.y = Math.min(-0.07, lamp.position.y)
    lamp.target.position.copy(lamp.position).addScaledVector(aim, 8)
    lamp.target.position.y -= 1.05
    // Reduce glare when the range to the illuminated sand closes.
    const clearance = p.y - bedHeight(p.x, p.z)
    const gain = 0.39 + 0.61 * T.MathUtils.smoothstep(clearance, 1, 4.5)
    lamp.intensity = (72 + 105 * (1 - strength)) * gain * Math.max(0.012, (range / reach) ** 2)
    bottom(t, camera, quality)
    fish(t, camera, p, quality)
    const engines = scenic ? undefined : actor?.drive.engines
    wake(scenic ? 0 : dt, camera, p, engines, quality)
    stir(scenic ? 0 : dt, camera, p, engines)
    motes(t, camera, quality, 0.43 + 0.62 * strength)
  }
}
