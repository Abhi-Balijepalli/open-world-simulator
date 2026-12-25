import { MeshBasicNodeMaterial } from 'three/webgpu'
import { cameraPosition, positionWorld, sampler, texture, uniform, wgslFn, vec4 } from 'three/tsl'
import { BackSide } from 'three'
import { columnLight, type Column } from './waterColumn'

// Keep refraction, extinction and the integration interval identical to WebGL.
const radiance = wgslFn(`
fn underwaterLight(point:vec3f,eye:vec3f,solar:vec3f,water:vec3f,weather:vec2f,
    waves:texture_2d<f32>, repeatSampler:sampler, sky:texture_2d<f32>, skySampler:sampler)->vec3f {
  ${columnLight
    .replace('float sum =', 'var sum =')
    .replace('int i=', 'var i=')
    .replaceAll(/\b(float|vec[234]) /g, 'let ')
    .replaceAll('float(', 'f32(')
    .replaceAll('vec2(', 'vec2f(')
    .replaceAll('vec3(', 'vec3f(')
    .replaceAll('atan(', 'atan2(')
    .replaceAll('textureLod(waves,', 'textureSampleLevel(waves, repeatSampler,')
    .replaceAll('textureLod(sky,', 'textureSampleLevel(sky, skySampler,')}
}`)

export const nativeColumn: Column = (field, weather, water, solar, sky) => {
  const waves = texture(field),
    image = texture(sky())
  const material = new MeshBasicNodeMaterial({ fog: false, side: BackSide, depthWrite: false })
  material.fragmentNode = vec4(
    radiance({
      point: positionWorld,
      eye: cameraPosition,
      solar: uniform(solar),
      water: uniform(water),
      weather: uniform(weather),
      waves,
      repeatSampler: sampler(waves),
      sky: image,
      skySampler: sampler(image),
    }),
    1,
  )
  material.onBeforeRender = () => {
    image.value = sky()
  }
  return material
}
