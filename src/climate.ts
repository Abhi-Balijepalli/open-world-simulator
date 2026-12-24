import * as T from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import skyURL from '../assets/environment/belfast_sunset_puresky_2k.hdr?url'

// Sunset is fixed for every weather state. The camera, shadows, reflections
// and map share a single solar direction in the rotated Seattle grid.
const sunset = {
  az: 3.07,
  el: 0.056,
  tint: 0xff9953,
  sun: 3.95,
  ambient: 1.17,
  haze: 0xb497c5,
  density: 0.000247,
  cloud: 0,
  night: 0.72,
}

export const conditions = [
  { ...sunset, name: 'Violet sunset' },
  { ...sunset, name: 'Marine mist', cloud: 0.39, sun: 1.65, haze: 0xbea4be, density: 0.00089 },
]
export const skyUniforms = {
  solar: { value: new T.Vector3() },
  horizon: { value: new T.Color() },
  skyMap: { value: null as T.Texture | null },
  hasSky: { value: false },
  storm: { value: 0 },
  darkness: { value: 0 },
  downpour: { value: 0 },
  highDetail: { value: 2 },
}
export function daylight(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  sun: T.DirectionalLight,
  fill: T.HemisphereLight,
  fog: T.FogExp2,
) {
  const u = skyUniforms
  new HDRLoader().load(skyURL, (map) => {
    map.mapping = T.EquirectangularReflectionMapping
    map.wrapS = T.RepeatWrapping
    u.skyMap.value = map
    u.hasSky.value = true
  })
  scene.add(sun.target)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.86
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
      fill.color.set(0xb7baff)
      fill.groundColor.set(0xce96a2)
      scene.environmentRotation.y = 0.688 - cfg.az
      const size = [512, 1024, 2048, 4096][quality]
      if (size !== sun.shadow.mapSize.x) {
        sun.shadow.mapSize.set(size, size)
        sun.shadow.map?.dispose()
        sun.shadow.map = null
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
      (1 - cfg.night * 0.87) *
      (1 - cfg.cloud * 0.58)
    fog.color.set(wet ? 0x064957 : cfg.haze)
    const above = Math.max(0, eye.y - 320)
    fog.density = wet ? 0.016 : cfg.density / (1 + above * 0.0012)
  }
}
