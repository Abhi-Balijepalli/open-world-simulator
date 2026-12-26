import {
  cameraPosition,
  float,
  normalWorld,
  positionWorld,
  texture,
  textureLoad,
  uniform,
  vec2,
  wgslFn,
} from 'three/tsl'
import type { Texture } from 'three'
import { lampGrid, lightCells, lightPitch, type lampSources } from './lampField'
import { skyUniforms } from './climate'
import { lobe } from './lampResponse'

export const lampPower = uniform(1).onRenderUpdate(() => skyUniforms.lampPower.value)

export function lampEnergy(pools: Texture) {
  const { west, north, span } = lampGrid
  return texture(pools, positionWorld.xz.sub(vec2(west, north)).div(span)).r.mul(lampPower)
}

const strikes = wgslFn(`
fn localStreetLights(positions:texture_2d<f32>, origin:vec2f, point:vec3f, n:vec3f,
    viewer:vec3f, gloss:f32, quality:f32) -> vec2f {
  let eye=viewer-point;
  let depth=length(eye);
  if (quality<.5 || depth>=108.) {return vec2f(0.);}
  let view=eye/max(.001,depth);
  let cell=vec2i((point.xz-origin)/${lightPitch}.+${lightCells / 2}.);
  var result=vec2f(0.);
  for(var slot=0;slot<2;slot++){
    let source=textureLoad(positions,vec2i(cell.x*2+slot,cell.y),0);
    ${lobe.replaceAll(/\b(float|vec3) /g, 'let ').replace('vec2(', 'vec2f(')}
  }
  return result*(1.-smoothstep(76.,108.,depth));
}`)

export function lampResponse(pools: Texture, gloss: ReturnType<typeof float>) {
  const { origin, map } = pools.userData.sources as ReturnType<typeof lampSources>
  return strikes({
    positions: textureLoad(map),
    origin: uniform(origin),
    point: positionWorld,
    n: normalWorld,
    viewer: cameraPosition,
    gloss,
    quality: uniform(2).onRenderUpdate(() => skyUniforms.highDetail.value),
  }).mul(lampPower)
}
