import { lampEnergy, lampResponse } from './nativeLamp'
import { pavementBounce } from './nativeFrontageLight'
import { contactShadow } from './nativePilot'
import type * as T from 'three'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import {
  attribute,
  positionView,
  positionWorld,
  texture,
  uv,
  vec2,
  vec3,
  vec4,
  normalMap,
  wgslFn,
  uniform,
  uniformArray,
  Loop,
  If,
  Fn,
  int,
  float,
} from 'three/tsl'
import { skyUniforms } from './climate.ts'
import { fixtureSpan, fixtureFade } from './pavementShader.ts'
import { stallWidth } from './urbanNetwork.ts'
import { coarseRepeat, fineRepeat, surfaceWear, wearWGSL } from './pavementWear.ts'
import { pavingFinishWGSL } from './groundFinish.ts'

// Road coordinates are in meters. The four road attributes are half width,
// first and last crossing setbacks, and surface type. Keep stripe widths and
// offsets in sync with pavementShader.ts so both renderers fit the same ramps.
const stripe = /* wgsl */ `
${pavingFinishWGSL}
fn band(d:f32, w:f32, px:f32) -> f32 {
  let h=max(.0001,px);
  return clamp((w-abs(d))/h+.5, 0., min(1.,2.*w/h));
}
fn centered(x:f32, spacing:f32) -> f32 {
  return (fract(x/spacing+.5)-.5)*spacing;
}`

const wear = wgslFn(wearWGSL)
const street = wgslFn(/* wgsl */ `
fn streetFinish(st:vec2f, road:vec4f, raw:f32, field:vec4f, rough:f32, detail:f32, abrasion:vec4f) -> mat3x3f {
  let px=max(fwidth(st),vec2f(.0001));
  let edge=abs(st.x);
  let start=st.y-road.y;
  let finish=road.z-st.y;
  let dist=min(start,finish);
  let span=road.z-road.y;
  let curb=road.x-edge;
  let grit=clamp(.36+raw*3.4+.21*(field.z-.5),.12,1.);
  let ivory=vec3f(.69,.68,.59);
  let amber=vec3f(.86,.44,.036);
  let drift=(field.x-.5)*.48+(field.y-.5)*.045;
  let tire=abs(centered(edge+drift-1.72,3.41));
  let wheel=(1.-smoothstep(.05,.45,abs(tire-.79)))*smoothstep(-.5,4.,dist)*(1.-step(.5,road.w));
  let patchX=abs(centered(st.x-.61,5.12))-.56;
  let patchZ=abs(centered(st.y+2.63,27.4))-2.65;
  let cut=max(patchX,patchZ)+(field.z-.5)*.047;
  let tarmac=step(.46,field.w)*(1.-smoothstep(-.007,.007,cut));
  let pixel=max(px.x,px.y);
  let seam=band(cut,.021,pixel)*step(.46,field.w);
  let fissure=1.-smoothstep(.036,.092,raw);
  let asphalt=mix(raw,.101,.05+fissure*.84*smoothstep(.28,.67,.71*field.x+.29*field.y));
  let tone=asphalt*(.78+.29*field.x+.23*field.y+.17*(field.z-.5))*
    (1.-(.16+.11*field.y)*wheel-.28*tarmac-.42*seam)*
    max(.22,1.+.98*abrasion.x+.24*abrasion.w-.62*abrasion.z);
  var base=vec3f(tone*.94,tone*.948,tone);
  var paint=0.;
  var iron=0.;
  var bevel=vec2f(0.);
  if(road.w<.5){
    let arterial=step(6.35,road.x);
    let openLane=smoothstep(4.42,4.51,dist);
    let approach=select(-st.x,st.x,finish<start);
    let dash=band(centered(st.y+1.98,10.),1.98,px.y);
    let lane=band(edge-3.42,.067,px.x)*arterial*max(dash,1.-smoothstep(11.,11.13,dist));
    let line=band(curb-.53,.061,px.x);
    let center=band(edge-.12,.057,px.x)*openLane*step(4.8,road.x);
    let zebra=step(9.,span)*band(dist-1.65,1.425,px.y)*band(centered(st.x,1.2),.255,px.x);
    let stopBar=step(9.,span)*band(dist-4.26,.198,px.y)*step(0.,approach);
    let gutter=(1.-smoothstep(.309,.348,curb))*smoothstep(-.52,.7,dist);
    base=laneFinish(base,vec2f(edge,st.y),px,abrasion,detail,curb);
    base=mix(base,vec3f(.163,.15,.139)*(.67+grit*.51),gutter);
    base*=1.-(.49*band(curb-.336,.016,px.x)+.55*(1.-smoothstep(0.,.11,curb)))*smoothstep(-1.,.15,dist);
    var white=max(max(lane,line)*openLane,max(zebra,stopBar)*smoothstep(.28,.4,curb));
    if(arterial>.5 && span>54. && approach>0. && dist<17.){
      let x=abs(approach-1.75);
      let z=dist-11.7;
      let head=max(abs(z)-1.,x-.42*(z+1.));
      let shaft=max(x-.13,abs(z-1.98)-1.65);
      let arrow=min(max(head,z-.45-.68*x),shaft);
      white=max(white,1.-smoothstep(-.5,.5,arrow/max(px.x,px.y)));
    }
    paint=max(center,white)*clamp(grit*(.69+.29*field.y+.23*field.z)-.29*wheel,.08,.98);
    paint*=1.-max(.92*abrasion.y,.85*abrasion.z);
    base=mix(base,mix(ivory,amber,center),paint);
    if(detail>0.){
      let inlet=vec2f(curb-.259,dist-7.);
      if(approach<0. && abs(inlet.x)<.27 && abs(inlet.y)<.51){
        let rim=max(abs(inlet.x)-.225,abs(inlet.y)-.455);
        let slot=band(centered(inlet.y,.071),.022,px.y)*band(inlet.x,.198,px.x);
        let bars=max(band(inlet.x,.017,px.x),band(abs(inlet.x)-.126,.013,px.x));
        let casting=.087-.079*slot*(1.-bars)-.062*band(rim,.026,pixel);
        iron=detail*(1.-smoothstep(-pixel,pixel,rim));
        base=mix(base,vec3f(1.,.94,.9)*casting*(.64+grit*.46),iron);
      }
      let utility=vec2f(st.x+1.64,centered(start-19.4,46.3));
      let r=length(utility);
      if(r<.55 && dist>6.){
        let diamond=vec2f(utility.x-utility.y,utility.x+utility.y)*.707;
        let grid=abs(fract(diamond/.041+.5)-.5);
        let ribs=band(min(grid.x,grid.y)*.041,.004,pixel)*band(r,.276,pixel);
        let lip=band(r-.36,.013,pixel);
        let hole=band(length(vec2f(abs(utility.x)-.233,utility.y)),.019,pixel);
        let casting=.079+.06*ribs+.082*lip-.062*band(r-.327,.014,pixel)-.074*hole;
        iron=detail*(1.-smoothstep(.39-pixel,.39+pixel,r));
        base*=1.-.5*band(r-.397,.033,pixel);
        base=mix(base,vec3f(1.,.92,.82)*casting*(.7+grit*.46),iron);
        bevel+=utility*(lip-ribs)*.57;
      }
      let stud=band(edge,.047,px.x)*band(centered(st.y,9.),.06,px.y)*detail*openLane*step(4.8,road.x);
      base=mix(base,amber*1.43,stud);
    }
  }else if(road.w<1.5){
    let stall=band(centered(st.x,${stallWidth}),.033,px.x)*band(st.y,2.55,px.y);
    paint=stall*step(-.04,st.x)*step(st.x,road.x+.04)*grit*(1.-.85*abrasion.y);
    base=mix(base*.79,ivory,paint);
  }
  let gloss=mix(clamp(rough-.14*wheel-.12*tarmac-.24*abrasion.z,.35,.91),.53,paint);
  return mat3x3f(base,vec3f(mix(gloss,.47,iron),iron*.74,1.-.53*paint-.8*iron),vec3f(bevel*detail,0.));
}
${stripe}`)

const sidewalk = wgslFn(/* wgsl */ `
fn walkFinish(st:vec2f, road:vec4f, raw:f32, field:vec4f, rough:f32, detail:f32, abrasion:vec4f) -> mat3x3f {
  let px=max(fwidth(st),vec2f(.0001));
  let edge=abs(st.x);
  let dist=min(st.y-road.y,road.z-st.y);
  let kerb=1.-smoothstep(.238,.242,edge);
  let line=centered(st.y,1.85);
  let joint=band(line,.009,px.y);
  let border=band(edge-.24,.011,px.x);
  let v=(raw*.63+.142+kerb*.05)*(.83+field.w*.19+field.y*.14);
  var base=vec3f(v,v*.964,v*.919);
  var plate=0.;
  var polish=0.;
  var bevel=vec2f(0.);
  if(road.w>1.5){
    let trim=edge>=road.x-.224;
    let dims=vec2f(.46,.232);
    var block=select(st,st.yx,trim)/dims;
    let pw=select(px,px.yx,trim);
    block.x+=fract(floor(block.y)*.5);
    let grout=(fract(block+.5)-.5)*dims;
    let pointing=max(band(grout.x,.004,pw.x),band(grout.y,.004,pw.y));
    let brick=select(vec3f(.89,.8,.7),vec3f(.64,.54,.479),trim);
    base=brick*v*(.81+.38*field.x)*(1.-.48*pointing);
    bevel=sign(select(grout,grout.yx,trim))*pointing*.22;
  }else{
    let centerCut=band(edge-1.78,.009,px.x);
    let score=max(max(border,centerCut),joint*(1.-.54*kerb));
    let cut=max(band(line,.034,px.y),max(band(edge-.24,.032,px.x),band(edge-1.78,.032,px.x)));
    base*=1.-.62*score+(.19-.4*abrasion.y)*(cut-score);
    base*=1.+.82*abrasion.x-.43*abrasion.z+.16*abrasion.w;
    base*=1.-(.15+.37*field.z)*(1.-smoothstep(.005,.091,edge));
    base*=1.-(.31+.27*field.y)*smoothstep(2.98,3.11,edge);
    base=slabFinish(base,vec2f(edge,st.y),px,abrasion,detail);
    bevel=vec2f((sign(edge-.24)*border+sign(edge-1.78)*centerCut)*sign(st.x),sign(line)*joint)*.39;
    polish=detail*(.12*cut+.055*abrasion.w);
    plate=step(9.,road.z-road.y)*band(dist-1.66,1.25,px.y)*band(edge-.58,.34,px.x);
    let stud=fract(st*16.)-.5;
    let bump=band(length(stud),.215,max(px.x,px.y)*16.);
    let rubber=vec3f(.86,.44,.036)*(.68+bump*.29)*(.66+raw*1.6);
    base=mix(base,rubber,plate);
    bevel+=plate*stud*bump*2.;
  }
  return mat3x3f(base,vec3f(mix(clamp(rough-polish,.35,.91),.53,plate*.77),0.,1.),vec3f(bevel*detail,0.));
}
${stripe}`)

// One transform represents the two low beams of an actual moving vehicle.
// Match the cutoff, spacing and falloff in headlights.ts.
const lowBeam = wgslFn(/* wgsl */ `
fn lowBeam(city:vec2f, pose:vec4f) -> f32 {
  let offset=city-pose.xy;
  let d=dot(offset,pose.zw);
  if(d<1.76 || d>29.){return 0.;}
  let crossRoad=abs(dot(offset,vec2f(pose.w,-pose.z)));
  let width=.28+.175*d;
  let r=max(0.,crossRoad-.12);
  let a=(r-.59)/width;
  let b=(r+.59)/width;
  let spread=exp(-a*a*1.7)+exp(-b*b*1.7);
  return spread*smoothstep(1.9,4.6,d)*(1.-smoothstep(12.,29.,d))/(1.+d*d*.016);
}`)

export function nativePavement(mat: T.MeshStandardMaterial) {
  const { walk, pavingField, pavingOcclusion, pools, trafficBeam } = mat.userData
  const material = new MeshStandardNodeMaterial({
    side: mat.side,
    normalMap: mat.normalMap,
    normalScale: mat.normalScale,
  })
  const st = uv()
  const road = attribute('road', 'vec4')
  const city = positionWorld.xz
  const grain = (scale: number) => texture(pavingField, city.mul(scale / 128)).r
  const sector = walk
    ? vec2(st.y.div(1.85).floor(), road.x.mul(7))
    : st.add(vec2(1.95, 16.33)).div(vec2(5.12, 27.4)).floor().add(0.5)
  const field = vec4(grain(0.138), grain(1.44), grain(9), texture(pavingField, sector.div(128)).r)
  const raw = texture(mat.map!).g
  const fineUV = vec2(st.x.mul(0.81).add(st.y.mul(0.587)), st.y.mul(0.81).sub(st.x.mul(0.587))).div(
    0.93,
  )
  const chip = texture(mat.map!, fineUV)
    .g.sub(walk ? 0.24 : 0.11)
    .mul(3.8)
    .clamp(-0.32, 0.54)
  const depth = positionView.length()
  const quality = uniform(2).onRenderUpdate(() => skyUniforms.highDetail.value)
  const detail = depth.smoothstep(29, 98).oneMinus().mul(quality.clamp(0, 1))
  const scan = raw.mul(chip.mul(detail).add(1))
  const rough = mat.roughnessMap
    ? texture(mat.roughnessMap).g.mul(mat.roughness).clamp(0.35, 0.91)
    : mat.roughness
  // Evaluate the material once. The three columns hold color, surface
  // response (roughness, metalness, relief) and tangent-space bevel.
  const abrasion = wear({
    chip: texture(surfaceWear, city.div(fineRepeat)),
    stain: texture(surfaceWear, city.div(coarseRepeat)),
    strength: detail,
  })
  const finish = (walk ? sidewalk : street)({ st, road, raw: scan, field, rough, detail, abrasion })
  const tint = finish.element(int(0))
  const response = finish.element(int(1))
  const bevel = finish.element(int(2)).xy
  const contact = pavingOcclusion
    ? texture(
        pavingOcclusion.map,
        city.sub(uniform(pavingOcclusion.origin)).div(fixtureSpan).add(0.5),
      )
        .r.mul(depth.smoothstep(...fixtureFade).oneMinus())
        .oneMinus()
    : float(1)
  const fronts = pavementBounce(mat.userData.fronts)
  material.colorNode = tint.mul(contact).mul(fronts.visibility)
  material.roughnessNode = response.x
  material.metalnessNode = response.y
  if (mat.normalMap) {
    const micro = texture(mat.normalMap, fineUV).xy.mul(2).sub(1)
    const grainNormal = vec2(
      micro.x.mul(0.81).sub(micro.y.mul(0.587)),
      micro.x.mul(0.587).add(micro.y.mul(0.81)),
    )
      .mul(0.19)
      .mul(detail)
    const normal = texture(mat.normalMap)
    const slope = normal.xy
      .mul(2)
      .sub(1)
      .mul(vec2(mat.normalScale.x, mat.normalScale.y))
      .add(grainNormal)
      .mul(response.z)
      .add(bevel)
    material.normalNode = normalMap(vec3(slope.mul(0.5).add(0.5), normal.z))
  }
  if (pools && trafficBeam) {
    const lamp = lampEnergy(pools)
    const gloss = response.x.oneMinus()
    const direct = lampResponse(pools, gloss)
    const glow = vec3(1, 0.626, 0.337)
      .mul(
        tint
          .mul(1.12)
          .add(0.038)
          .mul(lamp)
          .add(tint.mul(direct.x).mul(0.57))
          .add(gloss.mul(gloss).mul(0.29).add(0.035).mul(direct.y)),
      )
      .mul(fronts.visibility)
    const cars = uniformArray(trafficBeam, 'vec4')
    const beams = Fn(() => {
      const intensity = float(0).toVar()
      If(quality.greaterThan(0.5).and(depth.lessThan(135)), () => {
        Loop(trafficBeam.length, ({ i }) => {
          intensity.addAssign(lowBeam({ city, pose: cars.element(int(i)) }))
        })
      })
      return intensity.mul(depth.smoothstep(85, 135).oneMinus())
    })()
    const headlights = vec3(0.93, 0.946, 1).mul(beams).mul(tint.mul(1.37).add(0.103))
    const displays = fronts.light.mul(tint.mul(1.12).add(0.038))
    material.emissiveNode = glow.add(headlights).add(displays).mul(contact)
  }
  material.userData = mat.userData
  material.outputNode = contactShadow()
  return material
}
