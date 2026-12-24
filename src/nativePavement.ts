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

// Road coordinates are in meters. The four road attributes are half width,
// first and last crossing setbacks, and surface type. Keep stripe widths and
// offsets in sync with pavementShader.ts so both renderers fit the same ramps.
const stripe = /* wgsl */ `
fn band(d:f32, w:f32, px:f32) -> f32 {
  let h=max(.0001,px);
  return clamp((w-abs(d))/h+.5, 0., min(1.,2.*w/h));
}
fn centered(x:f32, spacing:f32) -> f32 {
  return (fract(x/spacing+.5)-.5)*spacing;
}`

const street = wgslFn(/* wgsl */ `
fn streetFinish(st:vec2f, road:vec4f, raw:f32, field:vec3f, rough:f32) -> vec4f {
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
  let tone=raw*(.78+.29*field.x+.23*field.y+.17*(field.z-.5));
  var base=vec3f(tone*.94,tone*.948,tone);
  var paint=0.;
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
    paint=max(center,white)*clamp(grit*(.69+.29*field.y+.23*field.z),.08,.98);
    base=mix(base,mix(ivory,amber,center),paint);
  }else if(road.w<1.5){
    let stall=band(centered(st.x,${stallWidth}),.033,px.x)*band(st.y,2.55,px.y);
    paint=stall*step(-.04,st.x)*step(st.x,road.x+.04)*grit;
    base=mix(base*.79,ivory,paint);
  }
  return vec4f(base,mix(rough,.53,paint));
}
${stripe}`)

const sidewalk = wgslFn(/* wgsl */ `
fn walkFinish(st:vec2f, road:vec4f, raw:f32, field:vec3f, rough:f32) -> vec4f {
  let px=max(fwidth(st),vec2f(.0001));
  let edge=abs(st.x);
  let dist=min(st.y-road.y,road.z-st.y);
  let kerb=1.-smoothstep(.238,.242,edge);
  let line=centered(st.y,1.85);
  let joint=band(line,.009,px.y);
  let border=band(edge-.24,.011,px.x);
  let v=(raw*.63+.142+kerb*.05)*(.925+field.y*.14);
  var base=vec3f(v,v*.964,v*.919);
  var plate=0.;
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
  }else{
    let score=max(border,joint*(1.-.54*kerb));
    let cut=max(band(line,.024,px.y),band(edge-.24,.024,px.x));
    base*=1.-.62*score+.095*(cut-score);
    base*=1.-(.15+.37*field.z)*(1.-smoothstep(.005,.091,edge));
    base*=1.-(.31+.27*field.y)*smoothstep(2.98,3.11,edge);
    plate=step(9.,road.z-road.y)*band(dist-1.66,1.25,px.y)*band(edge-.58,.34,px.x);
    let stud=fract(st*16.)-.5;
    let bump=band(length(stud),.215,max(px.x,px.y)*16.);
    let rubber=vec3f(.86,.44,.036)*(.68+bump*.29)*(.66+raw*1.6);
    base=mix(base,rubber,plate);
  }
  return vec4f(base,mix(rough,.53,plate*.77));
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
  const field = vec3(grain(0.138), grain(1.44), grain(9))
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
  const finish = (walk ? sidewalk : street)({ st, road, raw: scan, field, rough })
  const contact = pavingOcclusion
    ? texture(
        pavingOcclusion.map,
        city.sub(uniform(pavingOcclusion.origin)).div(fixtureSpan).add(0.5),
      )
        .r.mul(depth.smoothstep(...fixtureFade).oneMinus())
        .oneMinus()
    : float(1)
  material.colorNode = finish.rgb.mul(contact)
  material.roughnessNode = finish.a
  if (pools && trafficBeam) {
    const tex = city.div(2400).add(0.5)
    const lamp = texture(pools, vec2(tex.x, tex.y.oneMinus())).r
    const glow = vec3(1, 0.55, 0.225).mul(lamp).mul(finish.rgb.mul(1.43).add(0.055))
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
    const headlights = vec3(0.93, 0.946, 1).mul(beams).mul(finish.rgb.mul(1.37).add(0.103))
    material.emissiveNode = glow.add(headlights).mul(contact)
  }
  material.userData = mat.userData
  return material
}
