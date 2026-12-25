import { bayCounts, floorPitch } from './wallLayout'
import type { ShaderNodeObject } from 'three/src/nodes/tsl/TSLCore.js'
import type { Node } from 'three/webgpu'
import * as T from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import {
  attribute,
  equirectUV,
  reflectVector,
  float,
  cameraNear,
  cameraFar,
  positionView,
  viewZToLogarithmicDepth,
  cameraPosition,
  mix,
  normalMap,
  normalWorldGeometry,
  positionWorld,
  texture,
  sampler,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  wgslFn,
} from 'three/tsl'
import { skyUniforms } from './climate'

// Match the room grid and occupancy distribution in facades.ts. Compute
// once per fragment for the diffuse, emissive and roughness nodes.
const rooms = wgslFn(/* wgsl */ `
fn rooms(st:vec2f, span:vec2f, tint:vec3f, glass:f32, view:vec3f, face:vec3f, quality:f32)->vec4f {
  let cell=floor(st/span);
  let pane=fract(st/span);
  let lot=floor(tint.rg*86.);
  let suite=floor(cell*vec2f(.4,1.))+lot;
  let bright=roomNoise(cell+floor(tint.gb*43.));
  let floorLight=roomNoise(vec2f(cell.y,lot.x+lot.y));
  let shop=select(0.,1.,cell.y==0.);
  let occupied=smoothstep(.662,.731,roomNoise(suite)*.53+roomNoise(cell+lot)*.32+floorLight*.15+shop*.223);
  let distanceM=length(view);
  let far=smoothstep(280.,1850.,distanceM);
  let fade=smoothstep(34.,200.,distanceM);
  let lit=mix(occupied,.018+.037*floorLight,far*.46);
  let cold=smoothstep(.71,.92,roomNoise(suite+123.4));
  var interior=.55;
  var tintScale=.80+.30*bright;
  if(fade<1. && quality>.5 && glass>.015){
    // Intersect the viewing ray with the back wall, ceiling or reveals.
    // Working in wall-local metres keeps the room fixed during a flyby.
    let direction=normalize(view);
    let along=vec3f(face.z,0.,-face.x);
    let ray=vec3f(dot(direction,along),direction.y,max(.04,-dot(direction,face)))
      / vec3f(span,3.6+bright*2.);
    let origin=vec3f(pane,0.);
    let travel=(step(vec3f(0.),ray)-origin)/select(min(ray,vec3f(-.000001)),max(ray,vec3f(.000001)),ray>=vec3f(0.));
    let hit=clamp(origin+ray*min(travel.x,min(travel.y,travel.z)),vec3f(0.),vec3f(1.));
    let lightPanel=(1.-smoothstep(.073,.095,abs(hit.x-.5)))*step(.19,hit.z)*step(hit.z,.83);
    var shade=mix(.61,1.,step(.999,hit.z))*(.5+.5*hit.y);
    shade=mix(shade,.32+1.73*lightPanel,step(.999,hit.y));
    shade=mix(.077,shade,step(.001,hit.y));
    let desk=step(hit.y,.315)*step(.26,hit.x)*step(hit.x,.8)*step(.24,hit.z);
    let shelf=step(.51,hit.y)*step(hit.y,.58)*step(.09,hit.z);
    let divider=step(.043,fract(hit.x*3.+.2))*step(.07,fract(hit.z*5.+.3));
    shade*=1.-shop*(shelf*.79+.17*(1.-divider));
    // A recessed light pool and small fittings break up the blank side
    // walls at street level. Keep them in room space through parallax.
    let wall=step(.001,hit.y)*step(hit.y,.999);
    let u=select(hit.z,hit.x,hit.z>.999);
    let pool=1.-smoothstep(.02,.55,length(vec2f(u-.38-bright*.21,hit.y-.78)));
    let panel=abs(vec2f(u-.41-bright*.17,hit.y-.55));
    let frameEdge=max(panel.x-.18,panel.y-.116);
    let picture=1.-smoothstep(-.005,.005,frameEdge);
    let art=select(.62,.12,frameEdge>-.013);
    shade*=1.+wall*(.52*pool-.16);
    shade*=1.-picture*(1.-art)*step(.38,bright);
    let roller=step(.48,bright)*smoothstep(1.08-bright*.54,1.10-bright*.54,pane.y);
    let frame=smoothstep(.015,.095,min(pane.x,1.-pane.x));
    shade=mix(shade*(1.-desk*.8)*frame,.69+.12*cos(pane.y*93.),roller);
    interior=mix(shade,.55,fade);
    tintScale*=mix(.24+shade*.68,1.,fade);
  }
  let blind=smoothstep(.16,.22,pane.y+bright*.53);
  let emission=(.71+bright*.76+shop*.31)*interior*mix(.59,1.,blind)*lit;
  let roughness=select(.82,.115+.063*bright+.12*fade,quality>.5);
  return vec4f(tintScale,emission,cold,roughness);
}
fn roomNoise(p:vec2f)->f32 {
  var v=fract(p.xyx*vec3f(.1031,.103,.0973));
  v+=vec3f(dot(v,v.yzx+33.33));
  return fract((v.x+v.y)*v.z);
}
`)

// Walk the existing roof-height atlas. Its contents change on destruction
// and repair. Distances are world metres, mip levels grow with ray length.
const surroundings = wgslFn(/* wgsl */ `
fn district(pt:vec3f, face:vec3f, view:vec3f, sun:vec3f, glass:f32,
  quality:f32, atlas:vec4f, roofs:texture_2d<f32>, smp:sampler)->vec4f {
  let distanceM=length(view);
  if(quality<.5 || distanceM>2150.){return vec4f(0.,0.,1.,1.);}
  let origin=pt+face*2.6;
  let tangent=vec2f(-face.z,face.x);
  let near=face.xz*11.;
  let mid=face.xz*25.;
  let far=face.xz*54.;
  let shade=.21*blocked(origin,near,1.,atlas,roofs,smp)
           +.24*blocked(origin,mid+tangent*15.,1.6,atlas,roofs,smp)
           +.24*blocked(origin,mid-tangent*15.,1.6,atlas,roofs,smp)
           +.31*blocked(origin,far,2.,atlas,roofs,smp);
  var shadow=0.;
  if(dot(face,sun)>.035){
    for(var i=0;i<6;i++){
      let stepM=15.*exp2(.91*f32(i));
      let p=origin+sun*stepM;
      let rise=roofAt(p.xz,.65+.36*f32(i),atlas,roofs,smp)-p.y;
      shadow=max(shadow,smoothstep(.4,7.+.048*stepM,rise));
      if(shadow>.99){break;}
    }
  }
  var sky=0.;
  var neighbor=0.;
  var obstruction=0.;
  if(quality>.5 && glass>.04){
    let direction=normalize(view);
    let ray=reflect(direction,face);
    let angle=1.-clamp(-dot(face,direction),0.,1.);
    let reflection=.216+.43*angle*angle*angle;
    if(quality>1.5) {
      // Find a roof along the mirror ray. Encode its lower windows and
      // cornice as reflected radiance, masked by its actual elevation.
      for(var i=0;i<8;i++){
        let stepM=6.*exp2(.782*f32(i));
        let p=origin+ray*stepM;
        let sample=textureSampleLevel(roofs,smp,(p.xz-atlas.xy)/atlas.z,.08+f32(i)*.102).rgb;
        let rise=sample.r*atlas.w-p.y;
        let cover=smoothstep(.01,2.4+stepM*.018,rise);
        if(cover>obstruction){
          let u=dot(p.xz,tangent);
          let floorY=(p.y-sample.g*255.)*.271;
          // Interpolated material IDs must never scale world positions.
          // At the Ship Canal even a 1% change moves the reflected
          // fenestration dozens of metres at a roof boundary.
          let uv=vec2f(u*.415,p.y*.271);
          let frame=abs(fract(uv)-.5);
          let window=(1.-smoothstep(.29,.455,frame.x))*(1.-smoothstep(.246,.39,frame.y));
          let occupied=step(.76,fract(sin(dot(floor(uv),vec2f(2.21,7.97)))*437.53));
          let storey=smoothstep(-.06,.23,floorY)*(1.-smoothstep(.72,1.,floorY));
          let glint=window*(occupied*.46+storey*.27-.088)*smoothstep(-.19,.2,floorY);
          let detail=1.-smoothstep(31.,107.,stepM+distanceM*.7);
          let value=.084+.072*sample.b+glint*detail+.095*(1.-smoothstep(0.,1.85,rise));
          neighbor=mix(neighbor,value,(cover-obstruction)/max(.001,1.-obstruction));
          obstruction=cover;
        }
        if(obstruction>.99){break;}
      }
    }
    sky=glass*(1.-obstruction)*smoothstep(-.27,.07,ray.y)*reflection;
    neighbor=glass*reflection*(neighbor*obstruction+.061*(1.-smoothstep(-.32,.12,ray.y)));
  }
  let fade=1.-smoothstep(1450.,2150.,distanceM);
  let shelter=1.-fade*(.51*shade+.22*glass*obstruction);
  let warmth=1.-fade*shadow*mix(.35,.74,smoothstep(205.,820.,distanceM));
  return vec4f(sky*fade,neighbor*fade,shelter,warmth);
}
fn roofAt(p:vec2f, lod:f32, atlas:vec4f, roofs:texture_2d<f32>, smp:sampler)->f32 {
  let st=(p-atlas.xy)/atlas.z;
  if(any(st<vec2f(0.)) || any(st>vec2f(1.))){return 0.;}
  return textureSampleLevel(roofs,smp,st,lod).r*atlas.w;
}
fn blocked(origin:vec3f, offset:vec2f, lod:f32, atlas:vec4f, roofs:texture_2d<f32>, smp:sampler)->f32 {
  let rise=roofAt(origin.xz+offset,lod,atlas,roofs,smp)-origin.y;
  return smoothstep(1.,3.+length(offset)*1.4,rise);
}
`)

const overcast = new T.DataTexture(new Uint8Array([96, 110, 128, 255]), 1, 1)
overcast.needsUpdate = true

function districtLighting(
  source: T.Material,
  material: MeshStandardNodeMaterial,
  mask: ShaderNodeObject<Node>,
  emission: ShaderNodeObject<Node>,
  color: ShaderNodeObject<Node>,
) {
  const skyline = source.userData.skyline
  const view = positionWorld.sub(cameraPosition)
  const quality = uniform(2).onRenderUpdate(() => skyUniforms.highDetail.value)
  if (skyline) {
    const roofs = texture(skyline.map)
    const sun = uniform(skyUniforms.solar.value)
    const district = surroundings({
      pt: positionWorld,
      face: normalWorldGeometry,
      view,
      sun,
      glass: mask,
      quality,
      atlas: vec4(skyline.west, skyline.north, skyline.span, skyline.ceiling),
      roofs,
      smp: sampler(roofs),
    })
    // Sample the same sunset panorama and azimuth as the sky. Fade
    // warm reflections with the marine layer, leaving room lights on.
    const panorama = equirectUV(reflectVector)
    const yaw = sun.z.atan(sun.x).mul(1 / (Math.PI * 2))
    const skyUV = vec2(panorama.x.add(0.109375).sub(yaw).fract(), panorama.y.max(0.502))
    const clouds = texture(overcast, skyUV)
      .level(float(0))
      .onRenderUpdate(() => skyUniforms.skyMap.value ?? overcast)
    const west = reflectVector.dot(sun).max(0).pow(4)
    const mist = uniform(0).onRenderUpdate(() => skyUniforms.storm.value)
    const sunset = mix(vec3(0.175, 0.254, 0.395), vec3(0.89, 0.31, 0.124), west)
    const sky = mix(sunset, vec3(0.32, 0.36, 0.41), mist).mul(
      clouds.rgb.min(1.7).mul(1.2).add(0.305),
    )
    const opposite = mix(
      vec3(0.47, 0.515, 0.61),
      vec3(0.85, 0.482, 0.25),
      district.y.smoothstep(0.043, 0.12),
    )
    material.aoNode = district.z
    material.colorNode = color.mul(district.w)
    material.emissiveNode = emission.add(sky.mul(district.x)).add(opposite.mul(district.y))
  } else {
    material.colorNode = color
    material.emissiveNode = emission
  }
}

// Keep glazing bars, transoms and door furniture on the street plane.
// Sample the interior on a plane behind it, with a bounded reveal so
// neighboring tiles never leak into the shop at grazing angles.
const shopView = wgslFn(/* wgsl */ `
fn displayWindow(st:vec2f, direction:vec3f, normal:vec3f, quality:f32)->vec4f{
  let local=fract(st.x*8.);
  let row=(st.y-.6875)*3.2;
  let house=step(6.,floor(st.x*8.))*(1.-step(7.,floor(st.x*8.)))*(1.-step(.6875,st.y));
  let glass=step(.375,st.y)*(1.-house);
  let opening=step(0.,row)*(1.-smoothstep(.802,.839,row))*smoothstep(.018,.045,min(local,1.-local));
  let incidence=abs(dot(normal,direction));
  let along=dot(vec3f(normal.z,0.,-normal.x),direction);
  let offset=vec2f((.5-local)*.34+along*.129,(.48-row)*.13+direction.y*.049);
  let parallax=st+offset*vec2f(.125,.3125)*opening*step(.5,quality);
  return vec4f(parallax,glass,1.-.46*glass*pow(1.-incidence,2.));
}
`)

function storefront(source: T.MeshStandardMaterial) {
  const material = new MeshStandardNodeMaterial({ vertexColors: true, flatShading: true })
  const view = shopView({
    st: uv(),
    direction: positionWorld.sub(cameraPosition).normalize(),
    normal: normalWorldGeometry,
    quality: uniform(2).onRenderUpdate(() => skyUniforms.highDetail.value),
  })
  const color = texture(source.map!, view.xy).rgb.mul(view.w)
  const emission = texture(source.emissiveMap!, view.xy)
    .rgb.mul(vec3(source.emissive.r, source.emissive.g, source.emissive.b))
    .mul(view.w)
  material.roughnessNode = mix(source.roughness, 0.145, view.z)
  material.metalnessNode = mix(source.metalness, 0.35, view.z)
  districtLighting(source, material, view.z, emission, color)
  return material
}

function frontage(source: T.Material): T.Material {
  if (source instanceof T.MeshStandardMaterial && source.userData.storefront)
    return storefront(source)
  if (!(source instanceof T.MeshStandardMaterial) || !source.userData.facade || !source.map)
    return source
  const { glass, width, style, mineral, brick } = source.userData.facade
  const material = new MeshStandardNodeMaterial({
    vertexColors: true,
    map: source.map,
  })
  // Coincident walls from overlapping outlines otherwise alternate at the
  // same depth. Native rendering writes logarithmic fragment depth explicitly,
  // so apply the material ordering there. Keep source vertices untouched.
  material.depthNode = float(viewZToLogarithmicDepth(positionView.z, cameraNear, cameraFar)).add(
    style * 2e-7,
  )
  // Sloping streets expose the base below the reference grade. Keep
  // the plinth continuous instead of repeating a basement window row.
  const wallUV = vec2(uv().x.div(width), uv().y.div(width).max(0.002))
  const coverage = texture(glass, wallUV)
  const mask = coverage.r
  const wall = coverage.g
  const quality = uniform(2).onRenderUpdate(() => skyUniforms.highDetail.value)
  const night = uniform(0.57).onRenderUpdate(() => skyUniforms.darkness.value)
  const view = positionWorld.sub(cameraPosition)
  // The continuous vertex tint shades the building. Its flat counterpart
  // seeds the rooms without interpolating through different occupancy states.
  const room = rooms({
    st: uv(),
    span: vec2(width / bayCounts[style], floorPitch(style)),
    tint: varying(attribute('color', 'vec3'), 'lotTone').setInterpolation('flat'),
    glass: mask,
    view,
    face: normalWorldGeometry,
    quality,
  })
  const tint = mix(vec3(1, 0.585, 0.264), vec3(0.69, 0.82, 1), room.z)
  const grain = texture(mineral, uv().mul(brick ? 1 : 0.38)).rgb
  const finish = brick ? texture(brick.finish, uv()) : undefined
  const surface = finish
    ? grain.mul(finish.r.mul(0.52).add(1.04))
    : grain.mul(1.34).add(0.68).min(1.26)
  const color = texture(source.map, wallUV)
    .rgb.mul(mix(1, room.x, mask))
    .mul(mix(vec3(1), surface, wall))
  if (brick) {
    const detail = texture(brick.normal, uv()).rgb
    material.normalNode = normalMap(mix(vec3(0.5, 0.5, 1), detail, wall.mul(0.74)))
  }
  const matte = finish ? mix(0.69, finish.g, wall) : mix(0.58, 0.86, wall)
  material.roughnessNode = mix(matte, room.w, mask)
  material.metalnessNode = mix(0.01, style === 0 ? 0.65 : 0.38, mask)
  const emission = tint.mul(room.y).mul(mask).mul(night)
  districtLighting(source, material, mask, emission, color)
  return material
}

// Batches share one material array. Leave the roofs, mechanical details,
// signs and original materials for detached fracture pieces untouched.
export function nativeFacades(scene: T.Scene) {
  const cache = new Map<T.Material[], T.Material[]>()
  scene.traverse((obj) => {
    if (!(obj instanceof T.Mesh) || !obj.userData.district || !Array.isArray(obj.material)) return
    const materials = obj.material
    if (!cache.has(materials)) cache.set(materials, materials.map(frontage))
    obj.material = cache.get(materials)!
  })
}
