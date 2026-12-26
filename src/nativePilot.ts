import * as T from 'three'
import { MeshBasicNodeMaterial, MeshPhysicalNodeMaterial } from 'three/webgpu'
import {
  frontFacing,
  uint,
  materialColor,
  mix,
  modelViewMatrix,
  normalWorld,
  output,
  positionLocal,
  positionWorld,
  reflectVector,
  uniform,
  vec3,
  vec4,
  wgslFn,
} from 'three/tsl'
import { exhaustLight } from './thrusters'
import { skyUniforms } from './climate'
import { lampPower } from './nativeLamp'
import { jetLights, pilotLamps, pilotContact, pilotTransmission } from './pilotLighting'

// WebGPU does not run WebGL's onBeforeCompile hook. Keep the artist's
// embedded PBR maps, clearcoat and emissive inlays. Add the same easterly
// sky fill, low western light and two nearest real lamp positions.
function finish(source: T.MeshStandardMaterial) {
  const m = new MeshPhysicalNodeMaterial()
  Object.assign(m, source)
  const solar = uniform(skyUniforms.solar.value)
  const mist = uniform(0).onRenderUpdate(() => skyUniforms.storm.value)
  const open = vec3(solar.x.negate(), 0.68, solar.z.negate()).normalize()
  const r = reflectVector
  const sky = r.y.smoothstep(-0.14, 0.42)
  const day = solar.y.smoothstep(0.07, 0.44)
  const upperSky = mix(vec3(0.28, 0.39, 0.56), vec3(0.43, 0.63, 0.89), day)
  const sunColor = mix(vec3(1.55, 0.63, 0.23), vec3(1.62, 1.32, 0.95), day)
  const dusk = mix(vec3(0.066, 0.073, 0.089), upperSky, sky)
  const western = r.dot(solar).max(0).pow(10).mul(mist.oneMinus())
  const eastern = r.dot(open).max(0).pow(5)
  const facing = normalWorld.dot(open).smoothstep(-0.53, 0.91)
  const pigment = materialColor.rgb
  const red = pigment.r
    .smoothstep(0.048, 0.16)
    .mul(pigment.g.max(pigment.b).div(pigment.r.max(0.001)).smoothstep(0.13, 0.36).oneMinus())
  const paint = mix(
    pigment,
    vec3(pigment.r.mul(1.18), pigment.g.mul(0.88).add(pigment.r.mul(0.019)), pigment.b.mul(0.62)),
    red,
  )
  m.colorNode = paint
  let light = dusk
    .add(vec3(0.18, 0.201, 0.235).mul(facing))
    .add(vec3(0.54, 0.73, 1).mul(eastern))
    .add(sunColor.mul(western))
    .mul(uniform(pilotTransmission))
  for (const position of pilotLamps) {
    const delta = uniform(position).sub(positionWorld)
    const d2 = delta.dot(delta)
    const dir = delta.div(d2.add(0.03).sqrt())
    const beam = dir.y.smoothstep(0.27, 0.76).mul(d2.smoothstep(225, 576).oneMinus())
    const watts = beam.mul(238).mul(lampPower).div(d2.add(2.6))
    const highlight = dir.dot(r).max(0).pow(45)
    const strength = normalWorld.dot(dir).max(0).mul(0.11).add(highlight.mul(0.65))
    light = light.add(vec3(1, 0.555, 0.236).mul(watts.mul(strength)))
  }
  for (const source of jetLights) {
    const jet = uniform(source)
    const d = jet.xyz.sub(positionWorld)
    const dist = d.dot(d).add(0.014)
    const dir = d.div(dist.sqrt())
    const rim = dir.dot(r).max(0).pow(14)
    const weight = dir.dot(normalWorld).max(0).mul(0.22).add(rim.mul(1.6))
    const contribution = weight.mul(jet.w.mul(0.041).div(dist))
    light = light.add(vec3(0.16, 0.62, 1).mul(contribution))
  }
  const reflected = light.mul(paint.mul(0.77).add(0.035))
  m.outputNode = vec4(output.rgb.add(reflected), output.a)
  return m
}

// Translate the shared radiance model once. All locals are immutable
// except the accumulated light and the integration counter.
const jetColor = wgslFn(`
fn nozzleRadiance(point:vec3f, eye:vec3f, aspect:f32, drive:vec4f, front:bool)->vec3f {
  ${exhaustLight
    .replace('vec3 glow =', 'var glow =')
    .replace('int i=', 'var i=')
    .replaceAll(/\b(float|vec[23]|bool) /g, 'let ')
    .replaceAll('float(', 'f32(')
    .replaceAll('vec2(', 'vec2f(')
    .replaceAll('vec3(', 'vec3f(')}
}
`)

function plume(source: T.ShaderMaterial) {
  const m = new MeshBasicNodeMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    toneMapped: false,
    forceSinglePass: true,
    fog: false,
  })
  const drive = uniform(source.uniforms.drive.value as T.Vector4)
  const x = modelViewMatrix.element(uint(0)).xyz
  const y = modelViewMatrix.element(uint(1)).xyz
  const z = modelViewMatrix.element(uint(2)).xyz
  const c = modelViewMatrix.element(uint(3)).xyz.negate()
  const eye = vec3(c.dot(x).div(x.dot(x)), c.dot(y).div(y.dot(y)), c.dot(z).div(z.dot(z)))
  const aspect = y.length().div(x.length())
  m.colorNode = jetColor({ point: positionLocal, eye, aspect, drive, front: frontFacing })
  m.opacityNode = drive.y
  return m
}
export function nativePilot(...roots: T.Object3D[]) {
  const cache = new Map<T.Material, T.Material>()
  const convert = (source: T.Material) => {
    const old = cache.get(source)
    if (old) return old
    const result =
      source instanceof T.MeshStandardMaterial
        ? finish(source)
        : source instanceof T.ShaderMaterial && source.uniforms.drive
          ? plume(source)
          : source
    cache.set(source, result)
    return result
  }
  for (const root of roots)
    root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      // Leave the wrist meter's live material bindings intact.
      if (!(o instanceof T.SkinnedMesh) && !o.userData.fx) return
      o.material = Array.isArray(o.material) ? o.material.map(convert) : convert(o.material)
    })
}

// Same support and lamp as cityLight. Evaluate on the sloped receiver so
// a decal cannot float above a ramp or bridge a curb.
const contact = wgslFn(`
fn footOcclusion(p:vec3f, pilot:vec3f, axis:vec2f, left:vec3f, right:vec3f, lamp:vec3f, power:f32)->f32{
  let d=p-pilot;
  let r2=dot(d.xz,d.xz);
  if(r2>=25. || d.y>=-.78 || d.y < -4.15){return 1.;}
  let lift=max(0.,-d.y-1.03);
  let soles=max(seatedSole(d-left,axis),seatedSole(d-right,axis));
  let ambient=exp(-r2/(.21+lift*.49))*.57+soles*.60;
  let direction=pilot.xz-lamp.xz;
  let offset=clamp(dot(d.xz,direction)/(dot(direction,direction)+.01),0.,.31);
  let projected=d.xz-direction*offset;
  let shade=exp(-dot(projected,projected)/(.082+offset*.41))*(1.-smoothstep(.09,.35,offset));
  let beam=(1.-smoothstep(8.,17.,length(direction)))*step(0.,lamp.y-pilot.y);
  return 1.-min(.93,max(ambient,beam*shade*.66*power))*(1.-smoothstep(.02,2.95,lift));
}
fn seatedSole(d:vec3f, axis:vec2f)->f32 {
  let x=dot(d.xz,axis)*8.4;
  let y=dot(d.xz,vec2f(-axis.y,axis.x))*4.9;
  return exp(-x*x-y*y)*(1.-smoothstep(.035,.24,-d.y));
}
`)
export function contactShadow() {
  const { pilotPosition, pilotAxis, boot } = pilotContact
  const shade = contact({
    p: positionWorld,
    pilot: uniform(pilotPosition),
    axis: uniform(pilotAxis),
    left: uniform(boot[0]),
    right: uniform(boot[1]),
    lamp: uniform(pilotLamps[0]),
    power: lampPower,
  })
  return vec4(output.rgb.mul(shade), output.a)
}
