import { ridgeWGSL } from './ridgeLight.ts'
import { lampEnergy, lampResponse } from './nativeLamp'
import { pavementBounce } from './nativeFrontageLight'
import { contactShadow } from './nativePilot'
import { nativeBlades } from './nativeBlades'
import type * as T from 'three'
import { MeshLambertNodeMaterial } from 'three/webgpu'
import {
  attribute,
  float,
  mix,
  positionView,
  positionWorld,
  texture,
  textureLoad,
  sampler,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  output,
  wgslFn,
} from 'three/tsl'
import { streetUniforms } from './streetInk'
import { coarseRepeat, fineRepeat, wearWGSL } from './pavementWear.ts'
import { pavingFinishWGSL, turfWGSL } from './groundFinish.ts'
import { sheet } from './streets'
import { skyUniforms } from './climate'

const cells = streetUniforms.streetCells.value
// streetProfiles rounds up the last partial row and column of the map.
const cellSize = Math.ceil(sheet.size / cells.image.width)

// The contact map carries visibility in red, pavement reflectance in green,
// coverage in blue. Lamp irradiance comes from the actual fixtures.
const ground = wgslFn(/* wgsl */ `
fn streetGround(p:vec2f, photo:vec3f, field:vec4f, footprint:vec2f,
  grain:f32, blade:vec3f, fold:f32, broadTone:f32, stoneTone:f32, plants:f32, closeUp:f32,
  distanceToEye:f32, quality:f32, cells:texture_2d<u32>, refs:texture_2d<u32>,
  profiles:texture_2d<f32>, scan:texture_2d<f32>, smp:sampler,
  wearMap:texture_2d<f32>, wearSampler:sampler) -> vec4f {
  let sharp=1.-smoothstep(.24,.86,max(footprint.x,footprint.y));
  let coverage=clamp(field.b/max(.05,field.r),0.,1.);
  var road=mix(coverage,smoothstep(.3,.7,coverage),sharp);
  let raw=field.g/max(.01,field.b);
  let tone=.115+.30*smoothstep(.24,.31,raw)+.11*smoothstep(.163,.205,raw);
  let reflectance=mix(raw,tone,.72*sharp);
  let soil=mix(vec3f(.188,.184,.177),vec3f(.076,.121,.045),plants);
  var base=mix(soil,photo,.46);
  let dx=dpdx(p);
  let dz=dpdy(p);
  var abrasion=vec4f(0.);
  if(quality>.5){
    base=mix(base,soil,closeUp*.72)*mix(grain,.49+blade.g*4.5,plants);
    if(closeUp*plants>.001){
      let fleck=textureSampleGrad(wearMap,wearSampler,p/23.,dx/23.,dz/23.).g;
      let turf=turfColor(p,blade,fold,broadTone,stoneTone,fleck);
      base=mix(base,turf,closeUp*plants*.94);
    }
    let strength=1.-smoothstep(29.,98.,distanceToEye);
    if(strength>0.){
      let chip=textureSampleGrad(wearMap,wearSampler,p/${fineRepeat},dx/${fineRepeat},dz/${fineRepeat});
      let stain=textureSampleGrad(wearMap,wearSampler,p/${coarseRepeat},dx/${coarseRepeat},dz/${coarseRepeat});
      abrasion=wearAt(chip,stain,strength);
      let gravel=(1.-smoothstep(.035,.29,plants))*(1.-smoothstep(.17,.28,photo.g));
      let chips=vec3f(1.48,1.26,1.05)*abrasion.w+vec3f(.83*abrasion.x);
      base*=max(vec3f(.2),1.+gravel*chips);
    }
  }
  let color=mix(vec3f(.9,.95,1.04),vec3f(1.,.98,.92),smoothstep(.15,.32,reflectance));
  var surface=mix(base,color*reflectance*grain,road);
  let radius=select(select(760.,390.,quality<1.5),185.,quality<.5);
  let detail=1.-smoothstep(radius*.58,radius,distanceToEye);
  if(detail>0.){
    let closeStreet=detailStreet(p,dx,dz,grain,quality,abrasion,cells,refs,profiles,scan,smp);
    road=mix(road,closeStreet.a,detail);
    surface=mix(surface,mix(base,closeStreet.rgb,closeStreet.a),detail);
  }
  return vec4f(surface*max(.65,field.r),road);
}
${wearWGSL}
${turfWGSL}
${pavingFinishWGSL}
// Box-filter road paint over a world-space pixel footprint.
fn stripe(d:f32, r:f32, px:f32) -> f32 {
  return clamp(.5+(r-abs(d))/px,0.,min(1.,2.*r/px));
}
fn repeatMark(x:f32, period:f32, width:f32, px:f32) -> f32 {
  let d=(fract(x/period+.5)-.5)*period;
  return mix(stripe(d,.5*width,px),width/period,smoothstep(.5,1.,px/period));
}
fn asphaltAt(tile:vec2f, p:vec2f, mip:f32, scan:texture_2d<f32>, smp:sampler) -> f32 {
  var h=fract(tile.xyx*vec3f(.1031,.103,.0973));
  h+=vec3f(dot(h,h.yzx+33.33));
  let offset=fract((h.xx+h.yz)*h.zy);
  let uv=select(mat2x2f(.6,.8,-.8,.6)*p/2.43,mat2x2f(.8,-.6,.6,.8)*p/3.,offset.x>.5);
  return textureSampleLevel(scan,smp,uv+offset,mip).g;
}
fn aggregate(p:vec2f, dx:vec2f, dz:vec2f, scan:texture_2d<f32>, smp:sampler) -> f32 {
  let tile=floor(p/2.7);
  let q=fract(p/2.7);
  let flip=step(1.,q.x+q.y);
  let b=abs(q-flip);
  let w=vec3f(1.-b.x-b.y,b);
  let density=f32(textureDimensions(scan,0).x)/2.7;
  let mip=.5*log2(max(1.,abs(dx.x*dz.y-dx.y*dz.x)*density*density));
  let samples=vec3f(
    asphaltAt(tile+flip,p,mip,scan,smp),
    asphaltAt(tile+vec2f(1.-flip,flip),p,mip,scan,smp),
    asphaltAt(tile+vec2f(flip,1.-flip),p,mip,scan,smp));
  return dot(w*w,samples)/dot(w,w);
}

// The shared SDOT index packs a 24-bit offset and an 8-bit count per cell.
// Keep the edge and along-road coordinates in metres through turns and joins.
fn detailStreet(p:vec2f, dx:vec2f, dz:vec2f, grain:f32, quality:f32, abrasion:vec4f, cells:texture_2d<u32>, refs:texture_2d<u32>,
  profiles:texture_2d<f32>, scan:texture_2d<f32>, smp:sampler) -> vec4f {
  let cell=vec2i(floor((p-vec2f(${sheet.x}.,${sheet.z}.))/${cellSize}.));
  if(any(cell<vec2i(0)) || any(cell>=vec2i(textureDimensions(cells,0)))){return vec4f(0.);}
  let range=textureLoad(cells,cell,0).r;
  let first=range>>8u;
  let count=range&255u;
  let stride=textureDimensions(profiles,0).x/2u;
  var edge=7.;
  var adjacent=7.;
  var forward=vec2f(0.);
  var along=vec2f(0.);
  var reach=0.;
  var turn=0.;
  for(var i=first;i<first+count;i++){
    let id=textureLoad(refs,vec2u(i%1024u,i/1024u),0).r;
    let addr=vec2u((id%stride)*2u,id/stride);
    let axis=textureLoad(profiles,addr,0);
    let link=textureLoad(profiles,addr+vec2u(1u,0u),0);
    let delta=p-axis.xy;
    let t=clamp(dot(delta,axis.zw),0.,link.x);
    let d=length(delta-t*axis.zw)-link.y;
    if(abs(dot(axis.zw,forward))<.86){adjacent=min(adjacent,max(edge,d));}
    if(d<edge){
      edge=d;
      reach=link.y;
      forward=axis.zw;
      along=link.zw+vec2f(t,-t);
      turn=dot(delta,vec2f(-forward.y,forward.x));
    }
  }
  if(edge>4.75){return vec4f(0.);}
  let across=vec2f(-forward.y,forward.x);
  let px=clamp(abs(dot(across,dx))+abs(dot(across,dz)),.0025,1.5);
  let py=max(.0025,abs(dot(forward,dx))+abs(dot(forward,dz)));
  // Keep markings relative to the original centerline. Only the curb
  // and the final concrete/road blend use the rounded edge.
  let corner=max(0.,3.-(adjacent-edge));
  let curb=edge-corner*corner/12.;
  let coverage=clamp(.5+(3.1-curb)/px,0.,1.);
  if(coverage==0.){return vec4f(0.);}
  let sidewalk=clamp(.5+curb/px,0.,1.);
  let side=edge+reach;
  let end=min(along.x,along.y);
  let t=along.x;
  let detail=1.-smoothstep(.035,.21,max(px,py));
  var sand=.11;
  if(sidewalk<1. && detail>0. && quality>.5){sand=mix(sand,aggregate(p,dx,dz,scan,smp),detail);}
  let tracks=abs((fract((side+.27*(grain-1.))/3.35)-.5)*3.35);
  var wear=clamp((.37+3.7*sand)*(.48+.49*grain),.28,.96);
  let stripeWear=1.-.24*stripe(tracks-.8,.27,px+.36)*smoothstep(-1.,4.,end);
  let bed=(.038+.74*sand)*(.46+.57*grain);
  var asphalt=vec3f(.97,.97,1.)*bed*stripeWear;
  if(sidewalk<1. && detail>0. && quality>.5){
    let blockSize=vec2f(5.12,27.4);
    let trench=vec2f(turn-.61,t+2.63)/blockSize+.5;
    let delta=abs((fract(trench)-.5)*blockSize)-vec2f(.56,2.65);
    let cut=max(delta.x,delta.y)+abrasion.x*.047;
    let trenchMask=step(.56,fract(dot(floor(trench),vec2f(.731,.419))+reach*.139))*smoothstep(5.,6.,end)*detail;
    let seam=stripe(cut,.025,max(px,py));
    asphalt*=1.-trenchMask*(.3*(1.-smoothstep(-.01,.01,cut))+.41*seam);
    asphalt*=max(.22,1.+.98*abrasion.x+.24*abrasion.w-.62*abrasion.z);
    asphalt=laneFinish(asphalt,vec2f(side,t),vec2f(px,py),abrasion,detail,-edge);
    wear*=1.-max(.92*abrasion.y,.85*abrasion.z);
  }
  let arterial=step(4.8,reach);
  let openLane=step(4.8,end);
  let yellow=stripe(side-.12,.0575,px)*arterial;
  let dash=max(repeatMark(t,10.,4.,py),1.-smoothstep(10.8,11.1,end));
  let lane=max(stripe(side-3.42,.067,px)*step(6.35,reach),stripe(side-6.84,.067,px)*step(9.77,reach))*dash;
  let edgeLine=stripe(edge+.50,.06,px)*step(3.75,reach);
  let zebra=stripe(end-1.65,1.425,py)*repeatMark(side,1.2,.51,px)*smoothstep(.14,.27,adjacent-edge);
  let stopBar=stripe(end-4.26,.20,py)*step(0.,select(turn,-turn,along.x<along.y));
  let white=max(max(zebra,stopBar)*arterial,max(lane,edgeLine)*openLane);
  asphalt=mix(asphalt,vec3f(.69,.68,.59),white*wear*stripeWear);
  asphalt=mix(asphalt,vec3f(.86,.44,.036),yellow*openLane*wear);
  let studs=stripe(side,.051,px)*repeatMark(t,9.,.126,py)*arterial*openLane;
  asphalt=mix(asphalt,vec3f(1.6,.95,.11),studs);
  // Match the brick bond and curb limits on Pike Place in streetInk.
  if(p.x < -55.5 && p.x > -190. && p.y > 1191. && p.y < 1482.) {
    let q=p-vec2f(-85.344,1474.89);
    let plaza=vec2f(dot(q,vec2f(.9466,-.3225)),dot(q,vec2f(-.3225,-.9466)));
    let arcades=abs(plaza.x)<6.96 && plaza.y> -6.9;
    let entry=q.x>0. && abs(q.y+.029*q.x)<4.56;
    if(arcades || entry){
      let tile=select(vec2f(q.y+.029*q.x,q.x-.029*q.y),plaza,arcades);
      let dims=vec2f(.216,.108);
      var cellUV=tile/dims;
      cellUV.x+=fract(.5*floor(cellUV.y));
      let groove=(fract(cellUV+.5)-.5)*dims;
      let grout=max(stripe(groove.x,.004,px),stripe(groove.y,.004,py));
      let seed=fract(floor(cellUV)*vec2f(.1031,.0973));
      let clay=fract((seed.x+.31)*(seed.y+.71)*17.17);
      let brick=mix(vec3f(.14,.068,.045),vec3f(.39,.165,.092),clay);
      let focus=1.-smoothstep(.026,.147,max(px,py));
      asphalt=mix(vec3f(.25,.109,.067),brick*(1.-.54*grout),focus)*(.64+.24*grain+1.3*sand);
    }
  }
  edge=curb;
  let cement=grain*(1.+.82*abrasion.x-.43*abrasion.z+.16*abrasion.w);
  var concrete=vec3f(.34,.328,.308)*cement;
  let crack=repeatMark(t,1.85,.022,py);
  let joint=stripe(edge-1.78,.009,px);
  let tactile=stripe(end-1.6,1.29,py)*stripe(edge-.58,.32,px)*arterial*(1.-smoothstep(1.85,2.,corner));
  let lip=stripe(edge-.11,.126,px);
  let gutter=stripe(edge+.175,.17,px);
  let occlusion=1.-.74*stripe(edge+.05,.061,px+.062);
  asphalt=mix(asphalt,concrete*.57,gutter);
  let slab=.87+.26*fract(floor(t/1.85)*.618+step(1.78,edge)*.356);
  let diagonal=3.-corner;
  let diagonalPixel=1.414*max(px,py);
  let score=max(max(crack,joint),stripe(diagonal,.014,diagonalPixel));
  let bevel=max(max(repeatMark(t,1.85,.068,py),stripe(edge-1.78,.032,px)),stripe(diagonal,.045,diagonalPixel));
  concrete*=slab*(1.-.57*score+(.19-.4*abrasion.y)*(bevel-score))*(1.-.34*smoothstep(2.97,3.1,edge));
  if(sidewalk>0. && quality>.5){concrete=slabFinish(concrete,vec2f(edge,t),vec2f(px,py),abrasion,detail);}
  let bump=repeatMark(t,.062,.027,py)*repeatMark(edge,.062,.027,px);
  concrete=mix(concrete,vec3f(.77,.44,.083)*grain*(.83+.43*bump),tactile);
  if(detail>0. && quality>.5){
    let size=max(px,py);
    let inlet=vec2f(edge+.259,end-7.);
    let rim=max(abs(inlet.x)-.225,abs(inlet.y)-.455);
    let slots=repeatMark(inlet.y,.071,.046,py)*stripe(inlet.x,.193,px);
    let iron=.108-.099*slots*(1.-repeatMark(inlet.x,.124,.032,px))-.084*stripe(rim,.023,size);
    asphalt=mix(asphalt,vec3f(iron)*grain,detail*clamp(.5-rim/size,0.,1.));
    let phase=fract((along.x+along.y)*.131)*9.;
    let cover=vec2f(turn+1.64,(fract((t+phase)/46.3)-.5)*46.3);
    let r=length(cover);
    if(r<.52 && end>6. && reach>3.5){
      let grid=max(repeatMark(cover.x-cover.y,.059,.014,size),repeatMark(cover.x+cover.y,.059,.014,size));
      let metal=.083+.123*stripe(r-.36,.012,size)-.075*stripe(r-.326,.019,size)
        +.056*grid*stripe(r,.27,size)-.08*stripe(r-.399,.021,size);
      asphalt=mix(asphalt,vec3f(1.,.95,.89)*metal*grain,detail*stripe(r,.421,size));
    }
  }
  let albedo=mix(asphalt,concrete,sidewalk);
  let color=mix(albedo,vec3f(.45,.438,.42)*cement*(1.-.39*crack),lip);
  return vec4f(color*occlusion,coverage);
}
`)

const ridgeColor = wgslFn(ridgeWGSL)

export function nativeRidges(mat: T.MeshLambertMaterial, fog: T.FogExp2) {
  const material = new MeshLambertNodeMaterial({ map: mat.map, vertexColors: true, fog: false })
  material.outputNode = vec4(
    ridgeColor({
      surface: output.rgb,
      haze: uniform(skyUniforms.horizon.value),
      depth: positionView.z.negate(),
      height: positionWorld.y,
      density: uniform(0).onRenderUpdate(() => fog.density),
      cloud: uniform(0).onRenderUpdate(() => skyUniforms.storm.value),
      sunY: uniform(skyUniforms.solar.value).y,
    }),
    output.a,
  )
  return material
}

export function nativeTerrain(mat: T.MeshLambertMaterial): T.Material {
  const surface = mat.userData.terrainSurface
  if (surface?.wind) return nativeBlades(surface.wind)
  if (!surface || !mat.map) return mat
  const material = new MeshLambertNodeMaterial({
    map: mat.map,
    alphaMap: mat.alphaMap,
    alphaTest: mat.alphaTest,
  })
  const p = positionWorld.xz
  const field = texture(surface.contact)
  const broadTone = texture(surface.paving, p.div(26)).g
  const stoneTone = texture(surface.paving, p.div(3.6)).g
  const grain = broadTone.mul(0.77).add(stoneTone.mul(0.55)).add(0.66)
  const fronts = pavementBounce(mat.userData.fronts)
  const photo = mix(
    texture(mat.map).rgb.mul(attribute('color', 'vec3')),
    vec3(0.28, 0.269, 0.25),
    fronts.apron,
  )
  const plants = photo.g
    .sub(photo.rb.dot(vec2(0.55, 0.45)))
    .div(photo.g.add(0.025))
    .smoothstep(0.025, 0.29)
  const closeUp = positionView.length().smoothstep(38, 224).oneMinus()
  const grainUV = vec2(p.dot(vec2(0.8, 0.6)), p.dot(vec2(-0.6, 0.8))).div(0.83)
  const scan = texture(streetUniforms.asphalt.value)
  const wearMap = texture(streetUniforms.surfaceWear.value)
  const result = ground({
    cells: textureLoad(cells),
    refs: textureLoad(streetUniforms.streetRefs.value),
    profiles: textureLoad(streetUniforms.streetProfiles.value),
    scan,
    smp: sampler(scan),
    wearMap,
    wearSampler: sampler(wearMap),
    p,
    photo,
    field,
    footprint: uv().fwidth().mul(surface.contact.image.width),
    grain,
    broadTone,
    stoneTone,
    plants,
    closeUp,
    blade: texture(surface.grass, p.div(1.53)).rgb,
    fold: texture(surface.grass, grainUV).g,
    distanceToEye: positionView.length(),
    quality: uniform(2).onRenderUpdate(() => skyUniforms.highDetail.value),
  })
  material.colorNode = result.rgb.mul(fronts.visibility)
  const displays = fronts.light.mul(result.rgb.mul(1.12).add(0.038))
  const ambient = result.rgb.mul(vec3(0.035, 0.048, 0.065)).mul(result.a.mul(0.65).add(0.35))
  const direct = lampResponse(mat.userData.pools, float(0.21))
  const warm = vec3(1, 0.626, 0.337)
    .mul(
      result.rgb
        .mul(1.12)
        .add(0.038)
        .mul(lampEnergy(mat.userData.pools))
        .add(result.rgb.mul(direct.x).mul(0.57))
        .add(direct.y.mul(0.048)),
    )
    .mul(fronts.visibility)
  // Three reads emissiveNode in NodeMaterial.setupLighting. The Lambert
  // declarations in this release omit that optional node.
  const bounce = result.rgb
    .mul(vec3(0.146, 0.156, 0.21))
    .mul(closeUp)
    .mul(plants)
    .mul(result.a.oneMinus())
  Object.assign(material, { emissiveNode: ambient.add(warm).add(bounce).add(displays) })
  material.outputNode = contactShadow()
  return material
}
