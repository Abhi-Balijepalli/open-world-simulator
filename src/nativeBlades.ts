import { DoubleSide, MeshLambertNodeMaterial } from 'three/webgpu'
import {
  attribute,
  normalGeometry,
  transformNormalToView,
  varying,
  positionGeometry,
  cameraPosition,
  uniform,
  mix,
  vec3,
  wgslFn,
} from 'three/tsl'

const wind = wgslFn(/* wgsl */ `
fn windOnGrass(pos:vec3f, root:vec4f, tuft:vec4f, eye:vec3f, t:f32) -> vec3f {
  let phase=dot(root.xz,vec2f(.71,.46))+t*1.74;
  let bend=sin(phase)*.068+sin(phase*1.7+root.x*2.2)*.035;
  let d=distance(eye,root.xyz);
  let fade=1.-smoothstep(.62*tuft.z,tuft.z,d);
  var lean=mat2x2f(tuft.x,tuft.y,-tuft.y,tuft.x)*pos.xz;
  lean+=vec2f(1.,.51)*bend*pos.y*pos.y*11.;
  return root.xyz+vec3f(lean.x,pos.y*fade,lean.y)*root.w;
}
`)
export function nativeBlades(time: { value: number }) {
  const material = new MeshLambertNodeMaterial({ side: DoubleSide })
  const tuft = attribute('tuft', 'vec4')
  const color = attribute('color', 'vec3').mul(
    mix(vec3(0.71, 0.86, 0.84), vec3(1.48, 1.15, 0.79), tuft.w),
  )
  material.positionNode = wind({
    pos: positionGeometry,
    root: attribute('root', 'vec4'),
    tuft,
    eye: cameraPosition,
    t: uniform(0).onRenderUpdate(() => time.value),
  })
  const n = normalGeometry
  const bent = vec3(n.x.mul(tuft.x).sub(n.z.mul(tuft.y)), n.y, n.x.mul(tuft.y).add(n.z.mul(tuft.x)))
  material.normalNode = varying(transformNormalToView(bent)).normalize()
  material.colorNode = color
  Object.assign(material, { emissiveNode: color.mul(vec3(0.098, 0.117, 0.131)) })
  return material
}
