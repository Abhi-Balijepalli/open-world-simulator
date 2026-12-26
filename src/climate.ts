import { worldTextures } from './worldTextures.ts'
import { margin } from './flightArea'
import * as T from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import skyURL from '../assets/environment/belfast_sunset_puresky_2k.hdr?url'

// Sunset is fixed for every weather state. The camera, shadows, reflections
// and map share a single solar direction in the rotated Seattle grid.
const sunset = {
  az: -2.55,
  el: 0.052,
  tint: 0xffbd81,
  sun: 4.14,
  ambient: 1.27,
  haze: 0x647a91,
  density: 0.000157,
  cloud: 0,
  aurora: 0,
  night: 0.57,
}

export const conditions = [
  { ...sunset, name: 'Puget Sound sunset' },
  {
    ...sunset,
    name: 'Marine mist',
    cloud: 0.39,
    sun: 1.12,
    haze: 0x89919e,
    density: 0.00074,
    ambient: 1.44,
  },
  {
    ...sunset,
    name: 'Aurora dusk',
    cloud: 0.112,
    sun: 2.54,
    tint: 0xffb68f,
    ambient: 1.42,
    haze: 0x677e9f,
    density: 0.000255,
    night: 0.74,
    aurora: 1,
  },
]
export const skyUniforms = {
  solar: { value: new T.Vector3() },
  horizon: { value: new T.Color() },
  skyMap: { value: null as T.Texture | null },
  hasSky: { value: false },
  storm: { value: 0 },
  aurora: { value: 0 },
  darkness: { value: 0 },
  highDetail: { value: 2 },
}
export function daylight(
  renderer: Pick<T.WebGLRenderer, 'toneMapping' | 'toneMappingExposure'>,
  scene: T.Scene,
  sun: T.DirectionalLight,
  fill: T.HemisphereLight,
  fog: T.FogExp2,
) {
  const bank = new T.Color(0x94a2ab)
  const u = skyUniforms
  new HDRLoader(worldTextures.manager).load(skyURL, (map) => {
    map.mapping = T.EquirectangularReflectionMapping
    map.wrapS = T.RepeatWrapping
    u.skyMap.value = map
    u.hasSky.value = true
  })
  scene.add(sun.target)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.79
  const target = new T.Vector3(Infinity, Infinity, Infinity)
  let previous = -1,
    detail = -1
  return (t: number, camera: T.Camera, quality: number, index: number, wet: boolean) => {
    const cfg = conditions[index] ?? conditions[0]
    const eye = camera.position
    const switched = previous !== index || detail !== quality
    if (switched) {
      previous = index
      detail = quality
      u.solar.value.set(
        Math.cos(cfg.az) * Math.cos(cfg.el),
        Math.sin(cfg.el),
        Math.sin(cfg.az) * Math.cos(cfg.el),
      )
      u.horizon.value.set(cfg.haze)
      u.highDetail.value = quality
      u.storm.value = cfg.cloud
      u.darkness.value = cfg.night
      sun.color.set(cfg.tint)
      sun.intensity = cfg.sun
      fill.intensity = cfg.ambient
      fill.color.set(cfg.aurora ? 0xa7dcef : 0xbad6fb)
      fill.groundColor.set(cfg.aurora ? 0x967ea9 : 0xb0a8a5)
      scene.environmentRotation.y = 0.688 - cfg.az
      const size = [512, 1024, 2048, 4096][quality]
      if (size !== sun.shadow.mapSize.x) {
        sun.shadow.mapSize.set(size, size)
        const map = sun.shadow.map
        if (renderer instanceof T.WebGLRenderer) {
          map?.dispose()
          sun.shadow.map = null
        } else if (quality === 0) {
          // No shadow pass runs in Performance. Retire the large atlas now.
          map?.setSize(size, size)
        } else if (map && map.width !== size) {
          // WebGPU's ShadowNode resizes its own target. Three r180 can
          // reuse static meshes' bindings to the retired textures. Release
          // those material bindings once, before the new atlas is drawn.
          const receivers = new Set<T.Material>()
          scene.traverse((mesh) => {
            if (!(mesh instanceof T.Mesh) || !mesh.receiveShadow) return
            if (Array.isArray(mesh.material)) mesh.material.forEach((m) => receivers.add(m))
            else receivers.add(mesh.material)
          })
          for (const material of receivers) material.dispose()
        }
      }
    }
    // Re-center the cached sun atlas as the pilot moves. Quantized steps
    // avoid a full city shadow pass every animation frame.
    const extent = eye.y < 105 ? 250 : 720
    const x = Math.round(eye.x / 90) * 90,
      z = Math.round(eye.z / 90) * 90
    if (switched || x !== target.x || z !== target.z || extent !== target.y) {
      target.set(x, extent, z)
      sun.target.position.set(x, 65, z)
      sun.position.copy(sun.target.position).addScaledVector(u.solar.value, 1650)
      Object.assign(sun.shadow.camera, {
        left: -extent,
        right: extent,
        top: extent,
        bottom: -extent,
        near: 10,
        far: 3400,
      })
      sun.shadow.camera.updateProjectionMatrix()
      sun.shadow.normalBias = (extent / Math.max(512, sun.shadow.mapSize.x)) * 0.65
      sun.shadow.bias = -0.000026
      sun.shadow.needsUpdate = true
    }
    scene.environment = quality >= 1 ? u.skyMap.value : null
    scene.environmentIntensity =
      (quality === 1 ? 0.38 : quality === 2 ? 0.49 : 0.52) *
      (0.53 - cfg.night * 0.5) *
      (1 - cfg.cloud * 0.58)
    const edge = margin(eye).haze
    // Suppress the outer imagery seam behind the same marine layer used
    // by the sky and Sound, while leaving the user's weather setting intact.
    u.aurora.value = cfg.aurora * (1 - edge)
    u.storm.value = cfg.cloud + (0.76 - cfg.cloud) * edge
    u.horizon.value.set(cfg.haze).lerp(bank, edge)
    if (!wet) {
      fog.color.copy(u.horizon.value)
      const above = Math.max(0, eye.y - 320)
      fog.density = cfg.density / (1 + above * 0.0012) + edge * edge * 0.013
    }
  }
}
