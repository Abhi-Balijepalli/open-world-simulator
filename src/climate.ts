import * as T from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import skyURL from '../assets/environment/kloofendal_48d_2k.hdr?url'
import { random } from './world'

export const conditions = [
  {
    name: 'Summer afternoon',
    az: -2.74,
    el: 0.83,
    sun: 3.8,
    tint: 0xffecd3,
    ambient: 1.42,
    haze: 0xb5cde0,
    density: 0.00019,
    cloud: 0,
    night: 0,
    rain: 0,
  },
  {
    name: 'Golden hour',
    az: 2.81,
    el: 0.2,
    sun: 4.65,
    tint: 0xffc17a,
    ambient: 1.05,
    haze: 0xecd0b9,
    density: 0.000226,
    cloud: 0,
    night: 0.1,
    rain: 0,
  },
  {
    name: 'Pacific overcast',
    az: -2.81,
    el: 0.7,
    sun: 0.65,
    tint: 0xfff5e7,
    ambient: 2.45,
    haze: 0xc2cdd6,
    density: 0.00042,
    cloud: 0.92,
    night: 0,
    rain: 0,
  },
  {
    name: 'Morning fog',
    az: 0.54,
    el: 0.25,
    sun: 1.45,
    tint: 0xffe2bd,
    ambient: 2,
    haze: 0xb6c2c6,
    density: 0.00145,
    cloud: 0.8,
    night: 0.06,
    rain: 0,
  },
  {
    name: 'Drizzle',
    az: 2.63,
    el: 0.26,
    sun: 0.5,
    tint: 0xffefe6,
    ambient: 1.81,
    haze: 0x8fa5b7,
    density: 0.00068,
    cloud: 1,
    night: 0.2,
    rain: 0.36,
  },
  {
    name: 'Rainy evening',
    az: 2.6,
    el: 0.14,
    sun: 0.43,
    tint: 0xffcaa5,
    ambient: 0.82,
    haze: 0x526984,
    density: 0.00091,
    cloud: 1,
    night: 0.72,
    rain: 1,
  },
  {
    name: 'Blue hour',
    az: 2.59,
    el: 0.1,
    sun: 0.55,
    tint: 0xfbc1aa,
    ambient: 0.63,
    haze: 0x516691,
    density: 0.00037,
    cloud: 0.17,
    night: 0.78,
    rain: 0,
  },
  {
    name: 'Night',
    az: -2.7,
    el: 0.7,
    sun: 0.19,
    tint: 0xaec9ff,
    ambient: 0.24,
    haze: 0x101c34,
    density: 0.00032,
    cloud: 0.03,
    night: 1,
    rain: 0,
  },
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
function rain(scene: T.Scene) {
  const rand = random(818),
    count = 4700
  const geom = new T.BufferGeometry(),
    xyz = new Float32Array(count * 6)
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 3; j++) xyz[6 * i + j] = xyz[6 * i + 3 + j] = (rand() - 0.5) * 34
  }
  geom.setAttribute('position', new T.BufferAttribute(xyz, 3))
  const mat = new T.ShaderMaterial({
    uniforms: { elapsed: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float elapsed; varying float alpha;
      void main(){
       vec3 p=mod(position+elapsed*vec3(1.45,-15.,-.95)+17.,34.)-17.;
       if (gl_VertexID % 2 == 1) p+=vec3(-.027,.25,0.);
       alpha=(1.-smoothstep(6.,16.,length(p)))*smoothstep(.6,2.,length(p));
       gl_Position=projectionMatrix*viewMatrix*vec4(p+cameraPosition,1.);
      }`,
    fragmentShader: `varying float alpha; void main(){gl_FragColor=vec4(.77,.87,.99,.28*alpha);}`,
  })
  const drops = new T.LineSegments(geom, mat)
  drops.frustumCulled = false
  scene.add(drops)
  return (t: number, amount: number) => {
    drops.visible = amount > 0
    geom.setDrawRange(0, 2 * Math.floor(count * amount))
    mat.uniforms.elapsed.value = t
  }
}

export function daylight(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  sun: T.DirectionalLight,
  fill: T.HemisphereLight,
  fog: T.FogExp2,
) {
  const precipitation = rain(scene)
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
      u.downpour.value = cfg.rain
      sun.color.set(cfg.tint)
      sun.intensity = cfg.sun
      fill.intensity = cfg.ambient
      fill.color.set(0xc9e3ff)
      fill.groundColor.set(0xaba399)
      scene.environmentRotation.y = 0.595 - cfg.az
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
      (quality === 1 ? 0.46 : quality === 2 ? 0.67 : 0.8) *
      (1 - cfg.night * 0.87) *
      (1 - cfg.cloud * 0.58)
    fog.color.set(wet ? 0x064957 : cfg.haze)
    const above = Math.max(0, eye.y - 320)
    fog.density = wet ? 0.016 : cfg.density / (1 + above * 0.0012)
    precipitation(t, wet ? 0 : cfg.rain * (1 - T.MathUtils.smoothstep(eye.y, 800, 2200)))
  }
}
