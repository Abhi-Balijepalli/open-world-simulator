import { siteFinishWGSL } from './groundFinish.ts'
import { eveningWGSL } from './eveningGlass'
import { roomFurniture } from './roomFurniture'
import { apertures, roomWGSL, planSize, windowPlan } from './windowRooms'
import { bayCounts, floorPitch } from './wallLayout'
import type { ShaderNodeObject } from 'three/src/nodes/tsl/TSLCore.js'
import type { Node } from 'three/webgpu'
import * as T from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import {
  attribute,
  Fn,
  If,
  equirectUV,
  reflectVector,
  float,
  cameraNear,
  cameraFar,
  positionView,
  viewZToLogarithmicDepth,
  cameraPosition,
  cameraViewMatrix,
  mix,
  normalMap,
  normalGeometry,
  positionLocal,
  normalViewGeometry,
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
import { lampResponse } from './nativeLamp'

const rooms = wgslFn(roomWGSL)
const eveningGlass = wgslFn(eveningWGSL)

// Walk the existing roof-height atlas. Its contents change on destruction
// and repair. Distances are world metres, mip levels grow with ray length.
const surroundings = wgslFn(/* wgsl */ `
fn district(pt:vec3f, face:vec3f, view:vec3f, sun:vec3f, glass:f32,
  quality:f32, atlas:vec4f, roofs:texture_2d<f32>, smp:sampler)->vec4f {
  let distanceM=length(view);
  if(quality<.5 || distanceM>4600.){return vec4f(0.,0.,1.,1.);}
  let origin=pt+face*2.6;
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
  // Beyond the detailed reflection field, keep the low sun occluded
  // behind towers instead of lighting every west face through the block.
  let light=1.-smoothstep(3300.,4600.,distanceM);
  let warmth=1.-light*shadow*mix(.35,.81,smoothstep(205.,820.,distanceM));
  if(distanceM>2150.){return vec4f(0.,0.,1.,warmth);}
  let tangent=vec2f(-face.z,face.x);
  let near=face.xz*11.;
  let mid=face.xz*25.;
  let far=face.xz*54.;
  let shade=.21*blocked(origin,near,1.,atlas,roofs,smp)
           +.24*blocked(origin,mid+tangent*15.,1.6,atlas,roofs,smp)
           +.24*blocked(origin,mid-tangent*15.,1.6,atlas,roofs,smp)
           +.31*blocked(origin,far,2.,atlas,roofs,smp);
  var sky=0.;
  var neighbor=0.;
  var obstruction=0.;
  if(quality>.5 && glass>.04){
    let direction=normalize(view);
    let ray=reflect(direction,face);
    let angle=1.-clamp(-dot(face,direction),0.,1.);
    let reflection=.143+.52*angle*angle*angle*angle*angle;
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
          // Beyond the existing fade the cornice and material still
          // contribute, but the procedural window grid contributes zero.
          let detail=1.-smoothstep(31.,107.,stepM+distanceM*.7);
          var glint=0.;
          if(detail>0.){
            let u=dot(p.xz,tangent);
            let floorY=(p.y-sample.g*255.)*.271;
            // Keep positions independent of interpolated material IDs.
            let uv=vec2f(u*.415,p.y*.271);
            let frame=abs(fract(uv)-.5);
            let window=(1.-smoothstep(.29,.455,frame.x))*(1.-smoothstep(.246,.39,frame.y));
            let occupied=step(.76,fract(sin(dot(floor(uv),vec2f(2.21,7.97)))*437.53));
            let storey=smoothstep(-.06,.23,floorY)*(1.-smoothstep(.72,1.,floorY));
            glint=window*(occupied*.46+storey*.27-.088)*smoothstep(-.19,.2,floorY);
          }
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
    const mist = uniform(0).onRenderUpdate(() => skyUniforms.storm.value)
    const sky = Fn(() => {
      // Resolve normals (including screen derivatives) before branching.
      // Opaque trim and obstructed glass skip the panorama projection and
      // explicit-LOD fetch. Reflected buildings and lit rooms stay active.
      const ray = vec3(0).toVar()
      ray.assign(reflectVector)
      const light = vec3(0).toVar()
      If(district.x.greaterThan(0), () => {
        const panorama = equirectUV(ray)
        const yaw = sun.z.atan(sun.x).mul(1 / (Math.PI * 2))
        const skyUV = vec2(panorama.x.add(0.109375).sub(yaw).fract(), panorama.y.max(0.502))
        const clouds = texture(overcast, skyUV)
          .level(float(0))
          .onRenderUpdate(() => skyUniforms.skyMap.value ?? overcast)
        const west = ray.dot(sun).max(0).pow(4)
        const day = sun.y.smoothstep(0.07, 0.44)
        const upper = mix(vec3(0.143, 0.282, 0.477), vec3(0.224, 0.487, 0.826), day)
        const toward = mix(vec3(0.91, 0.39, 0.193), vec3(1.18, 0.91, 0.62), day)
        const sunset = mix(upper, toward, west)
        light.assign(
          mix(sunset, vec3(0.32, 0.36, 0.41), mist).mul(clouds.rgb.min(1.7).mul(1.2).add(0.305)),
        )
      })
      return light
    })()
    const opposite = mix(
      vec3(0.47, 0.515, 0.61),
      vec3(0.85, 0.482, 0.25),
      district.y.smoothstep(0.043, 0.12),
    )
    material.aoNode = district.z
    material.colorNode = color.mul(district.w)
    const horizon = eveningGlass({
      view,
      face: normalWorldGeometry,
      sun,
      height: positionWorld.y,
      mist,
      pane: mask,
      transmission: district.w,
    })
    material.emissiveNode = emission
      .add(sky.mul(district.x))
      .add(opposite.mul(district.y))
      .add(horizon)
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
  let emission = texture(source.emissiveMap!, view.xy)
    .rgb.mul(vec3(source.emissive.r, source.emissive.g, source.emissive.b))
    .mul(view.w)
  if (source.userData.pools) {
    const direct = lampResponse(source.userData.pools, mix(0.38, 0.91, view.z))
    const bounce = color
      .mul(attribute('color', 'vec3'))
      .mul(direct.x)
      .mul(mix(0.93, 0.12, view.z))
    const shine = direct.y.mul(mix(0.093, 1.18, view.z))
    emission = emission.add(vec3(1, 0.626, 0.337).mul(bounce.add(shine)))
  }
  material.roughnessNode = mix(source.roughness, 0.145, view.z)
  material.metalnessNode = mix(source.metalness, 0.35, view.z)
  districtLighting(source, material, view.z, emission, color)
  return material
}

function frontage(source: T.Material): T.Material {
  if (source instanceof T.MeshStandardMaterial && source.userData.shingles && source.map) {
    const roof = new MeshStandardNodeMaterial({
      vertexColors: true,
      roughness: source.roughness,
      metalness: source.metalness,
    })
    const y = normalWorldGeometry.y.abs()
    const pitched = y.greaterThanEqual(0.35).and(y.lessThan(0.99999)).select(float(1), float(0))
    const st = uv().div(24)
    const tiles = texture(source.userData.shingles, st).rgb.mul(vec3(2.29, 2.44, 2.61))
    roof.colorNode = mix(texture(source.map, st).rgb, tiles, pitched)
    return roof
  }
  if (source instanceof T.MeshStandardMaterial && source.userData.storefront)
    return storefront(source)
  if (!(source instanceof T.MeshStandardMaterial) || !source.userData.facade || !source.map)
    return source
  const { glass, width, style, mineral, brick, grainScale, grainOffset } = source.userData.facade
  const material = new MeshStandardNodeMaterial({
    vertexColors: style === 0,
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
  // Flat chromaticity and the plane offset are constant at all four
  // corners, regardless of which vertex provokes a flat interpolation.
  const tone = attribute('color', 'vec3')
  const plane = attribute('position', 'vec3').xz.dot(attribute('normal', 'vec3').xz)
  const address = vec2(0.178, 0.513)
    .mul(plane)
    .add(tone.rg.mul(123.7).div(tone.b.max(0.01)))
    .floor()
  const lot = varying(address, 'roomLot').setInterpolation('flat')
  const span = vec2(width / bayCounts[style], floorPitch(style))
  const planUV = uv().div(span).floor().add(lot).add(0.5).div(planSize)
  const opening = apertures[style]
  const interiors = texture(roomFurniture())
  const room = rooms({
    interiors,
    interiorSampler: sampler(interiors),
    st: uv(),
    span,
    apertureSize: vec4(opening[0], opening[1], opening[2], opening[3]),
    plan: texture(windowPlan(), planUV).level(float(0)),
    glass: mask,
    view,
    face: normalWorldGeometry,
    quality,
  })
  const tint = mix(vec3(1, 0.535, 0.215), vec3(0.61, 0.806, 1), room.z)
  const finish = brick ? texture(brick.finish, uv()) : undefined
  let albedo = texture(source.map, wallUV).rgb.mul(mix(1, room.x, mask))
  let matte: ShaderNodeObject<Node> = float(0.58)
  if (finish) {
    const surface = texture(mineral, uv()).rgb.mul(finish.r.mul(0.52).add(1.04))
    albedo = albedo.mul(mix(vec3(1), surface, wall))
    matte = mix(0.69, finish.g, wall)
    const detail = texture(brick.normal, uv()).rgb
    material.normalNode = normalMap(mix(vec3(0.5, 0.5, 1), detail, wall.mul(0.74)))
  } else if (mineral) {
    const phase = vec2(lot.x.mul(0.381966).fract(), grainOffset)
    const relief = texture(mineral, uv().mul(vec2(grainScale.x, grainScale.y)).add(phase))
    albedo = albedo.mul(mix(1, relief.b.mul(1.5), wall))
    matte = mix(0.58, relief.a, wall)
    // Upright bays have a known tangent along the wall. The cross products
    // also fade relief on horizontal returns without a tangent buffer.
    const slope = relief.rg.mul(255).sub(128).mul(wall.div(127))
    const face = normalViewGeometry
    const along = cameraViewMatrix[1].xyz.cross(face)
    material.normalNode = face
      .add(along.mul(slope.x))
      .add(face.cross(along).mul(slope.y))
      .normalize()
  }
  // Keep paint and mortar off the panes and metal window frames.
  const color = style === 0 ? albedo : albedo.mul(mix(vec3(0.86), tone, wall))
  material.roughnessNode = mix(
    matte,
    room.w.mul(0.225).add(0.139),
    mask.mul(quality.greaterThan(0.5).select(float(1), float(0))),
  )
  material.metalnessNode = mix(0.01, style === 0 ? 0.65 : 0.38, mask)
  const emission = tint.mul(room.y).mul(mask).mul(night)
  districtLighting(source, material, mask.mul(room.w.mul(-0.52).add(1)), emission, color)
  return material
}

// The campus batches bake positions and normals in site metres. Mirror the
// WebGL material here because native rendering skips onBeforeCompile.
function campusConcrete(source: T.MeshStandardMaterial) {
  const sample = wgslFn(/* wgsl */ `
fn siteConcrete(p:vec3f, n:vec3f, scan:texture_2d<f32>, smp:sampler)->f32 {
  let wall = vec2f(select(p.x,p.z,abs(n.x)>abs(n.z)),p.y);
  let st = select(wall,p.xz,abs(n.y)>.78);
  let grain = textureSample(scan,smp,st*.31).r-.5;
  let stain = textureSample(scan,smp,st*.0035).r-.5;
  let streak = textureSample(scan,smp,st*vec2f(.043,.0019)).r-.5;
  return siteFinish(st,p.y,n.y,grain,stain,streak);
}
${siteFinishWGSL}`)
  const mat = new MeshStandardNodeMaterial({
    vertexColors: true,
    metalness: source.metalness,
    roughness: source.roughness,
  })
  const scan = texture(source.userData.campusAggregate)
  mat.colorNode = vec3(sample({ p: positionLocal, n: normalGeometry, scan, smp: sampler(scan) }))
  return mat
}

// Batches share one material array. Convert each wall, roof and storefront
// shader once. Keep the remaining district materials and their indices.
export function nativeFacades(scene: T.Scene) {
  const cache = new Map<T.Material[], T.Material[]>()
  let site: T.Material | undefined
  scene.traverse((obj) => {
    if (obj instanceof T.Mesh && obj.material?.userData?.campusAggregate) {
      obj.material = site ??= campusConcrete(obj.material)
      return
    }
    if (!(obj instanceof T.Mesh) || !obj.userData.district || !Array.isArray(obj.material)) return
    const materials = obj.material
    if (!cache.has(materials)) cache.set(materials, materials.map(frontage))
    obj.material = cache.get(materials)!
  })
}
