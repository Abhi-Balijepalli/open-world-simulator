import { DoubleSide, type Mesh, MeshStandardMaterial } from 'three'
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu'
import {
  cameraPosition,
  normalLocal,
  normalView,
  positionLocal,
  positionViewDirection,
  positionWorld,
  reflectVector,
  uniform,
  uv,
  vec3,
  wgslFn,
} from 'three/tsl'

// Keep the same UV bands as deckGlass. A 48-pane run uses [0,1] and
// each glass bench has a separate [2,3] band for its polished edges.
const barrier = wgslFn(/* wgsl */ `
fn needleBarrier(st:vec2f, facing:f32) -> vec2f {
  let edge=abs(fract(st.x*48.+.5)-.5);
  let w=max(.0001,fwidth(st.x)*48.);
  let seat=step(1.5,st.y);
  let rim=mix(smoothstep(.986,1.,st.y),smoothstep(.471,.489,max(abs(st.x-.5),abs(st.y-2.5))),seat);
  let joint=(1.-smoothstep(.008,.008+w,edge))*min(1.,.02/w)*(1.-seat);
  let opacity=.163+.47*pow(max(0.,1.-facing),3.)+.21*joint+.28*rim+.064*seat;
  return vec2f(opacity,.36+rim+joint);
}`)

// Return the albedo multiplier and the fraction of the uplight hitting
// this spot. Evaluate derivatives outside the branches for uniform flow.
const enamel = wgslFn(/* wgsl */ `
fn needleSteel(p:vec3f,n:vec3f) -> vec2f {
  let h=p.y;
  let r=length(p.xz);
  let rad=p.xz/max(r,.05);
  let az=atan2(p.z,p.x+1.e-6);
  let seam=abs(fract(h/6.25875+.5)-.5);
  let aa=max(fwidth(h)/6.25875,.0001);
  let weld=(1.-smoothstep(.003,.003+aa,seam))*min(1.,.008/aa);
  let oxide=.017*sin(p.x*8.+h*.43)+.016*sin(p.z*24.-h*.064);
  let weather=1.+oxide-.32*weld;
  let exposure=clamp(dot(n.xz,rad)*.5+.5,0.,1.);
  var beam=mix(.43,.96,exposure)*(1.-.52*smoothstep(137.,150.,h))*weather;
  var wash=.061+.25*exp(-abs(h-9.)*.1)+.12*exp(-abs(h-140.)*.1)+.12*exp(-abs(h-39.)*.15);
  let q=vec2f(az*15.278875,(r-13.35)*1.67);
  let w=max(fwidth(q),vec2f(.0001));
  let a=az*11.4591559;
  let bw=max(fwidth(a),.0001);
  if (h>160.9) {
    let rib=abs(fract(a+.5)-.5);
    let joint=(1.-smoothstep(.006,.006+bw,rib))*min(1.,.025/bw);
    beam=(.62+.29*smoothstep(6.8,12.,r))*(1.-.33*joint+oxide);
    wash=.055+1.14*exp(-abs(h-165.72)*1.03);
  } else if (abs(h-157.63)<.025 && r>13.) {
    let grid=abs(fract(q+.5)-.5);
    let joint=(1.-smoothstep(vec2f(.004),vec2f(.004)+w,grid))*min(vec2f(1.),.012/w);
    var cell=floor(q+.5);
    cell.x-=96.*floor(cell.x/96.);
    let tone=fract(sin(dot(cell,vec2f(31.7,73.36)))*13758.31);
    let gutter=1.-smoothstep(.038,.06,abs(r-16.47));
    let shade=smoothstep(13.25,14.32,r)*(1.-smoothstep(16.18,17.3,r));
    beam=(.73+.17*tone)*(.43+.57*shade)*(1.-.48*max(joint.x,joint.y))*(1.-.68*gutter);
    wash=.038;
  } else if (h>148.5 && r>9.2) {
    let rim=smoothstep(10.,16.8,r);
    let web=1.-.76*smoothstep(.36,.79,abs(dot(n.xz,vec2f(-rad.y,rad.x))));
    wash=(.19+.27*rim)*web;
    beam=(.46+.31*rim)*weather*web;
  }
  return vec2f(beam,wash*beam);
}`)

// World-space reflection and a recessed rear wall, with the real floor
// heights and panel counts of the matching campus-needle material.
const windows = wgslFn(/* wgsl */ `
fn needleWindows(p:vec3f,eye:vec3f,refl:vec3f,facing:f32,light:vec3f) -> vec4f {
  let h=p.y;
  let az=atan2(p.z,p.x+1.e-6)/6.2831853;
  let r=length(p.xz);
  var bands=48.;
  var level=(h-151.84)/4.13;
  if (h<11.) {
    let top=4.35+5.7*fract(az+1./6.);
    level=select((h-.60)/4.45,(h-(top-4.07))/4.07,r>18.2);
    bands=60.;
  } else if (h<40.) {bands=60.;level=(h-30.6)/3.55;}
    else if (h<140.) {level=fract(h*.49);bands=12.;}
    else if (h>165.) {level=(h-167.44)/1.64;bands=24.;}
    else if (h>157.) {level=(h-157.61)/3.4;}
  var u=az*bands;
  if (h>26. && h<40.) {
    let sector=floor(az*3.+.25);
    let along=r*sin((az-(sector+.25)/3.)*6.2831853);
    u=along/1.56+5.+60.*fract(sector/3.);
  }
  let edge=abs(fract(vec2f(u,level))-.5);
  let pane=smoothstep(0.,.045,.5-edge.x)*smoothstep(0.,.073,.5-edge.y);
  let bay=fract(sin(floor(u+bands)*12.9898+bands)*14758.5453);
  let shade=.43+.44*(1.-level)+.19*bay;
  let wall=1.-smoothstep(.4,.53,abs(level-.5));
  let sky=pow(max(0.,1.-facing),3.);
  let indoor=step(.09,level)*step(level,.89)*pane;
  let lintel=1.-smoothstep(.003,.022,abs(level-.84));
  let lamp=lintel*smoothstep(.04,.1,.5-edge.x)*(.58+.45*bay);
  let horizon=smoothstep(-.07,.035,refl.y+.008*(bay-.5));
  let glint=pow(max(0.,dot(refl,vec3f(-.826,.092,-.556))),8.);
  var env=mix(vec3f(.009,.014,.02),vec3f(.087,.126,.164),horizon);
  env=(env+vec3f(.34,.121,.036)*glint)*(.32+.38*sky+.29*bay);
  let desk=smoothstep(.17,.21,level)*(1.-smoothstep(.29,.31,level));
  let curtain=smoothstep(.14,.28,edge.x)*smoothstep(.7,.84,bay);
  let recessed=smoothstep(.67,.82,bay)*(.105+.24*lamp)*(1.-.69*desk)+curtain*.045*(.68+.32*cos(125.*u));
  let near=1.-smoothstep(90.,440.,length(eye));
  var spill=(.011+recessed+.74*lamp*smoothstep(.22,.41,bay))*indoor;
  if (h<11. && r<18.2) {spill+=(.24*indoor+.2*desk)*pane;}
  let loupe=step(150.,h)*step(h,157.);
  let gallery=step(157.,h)*step(h,161.2);
  let slot=step(.09,level)*step(level,.77);
  var window=(1.-smoothstep(.12,.33,abs(level-.49)))*(.025+.08*bay*bay);
  if (gallery>0. && near>.01) {
    let v=normalize(eye);
    let phi=(az+1./12.)*6.2831853;
    let radial=vec2f(cos(phi),sin(phi));
    let depth=1.84/max(.31,dot(radial,v.xz));
    let room=vec2f(u,level)-depth*vec2f(dot(vec2f(-radial.y,radial.x),v.xz)/1.76,v.y/3.4);
    let cell=fract(sin(22.4*48.*fract(floor(room.x)/48.)+1.7)*13758.5453);
    let jamb=smoothstep(.032,.056,abs(fract(room.x)-.5));
    let counter=smoothstep(.31,.32,room.y);
    let beam=1.-smoothstep(.009,.018,abs(room.y-.723));
    let rear=(.02+cell*.19)*mix(.28,1.,counter)+beam*.27;
    window=mix(window,rear*jamb*step(.02,room.y)*step(room.y,.884),near);
    spill*=.68;
  }
  let glow=light*mix(.024,spill,near)*mix(1.,.36,sky)*(1.-.79*loupe);
  let color=glow+pane*(env*(1.-.78*loupe)+gallery*slot*window*vec3f(1.,.53,.19));
  return vec4f(color,mix(.54,1.22,shade)*(.6+.4*wall));
}`)

export function nativeNeedle(object: Mesh) {
  const src = object.material
  if (object.name === 'Observation deck contact shadows') {
    const shadow = new MeshBasicNodeMaterial({
      color: 0x101018,
      transparent: true,
      depthWrite: false,
    })
    shadow.opacityNode = uv().sub(0.5).length().smoothstep(0.05, 0.5).oneMinus().mul(0.55)
    object.material = shadow
    return
  }
  if (!(src instanceof MeshStandardMaterial)) return
  const barrierGlass = object.name === 'Space Needle barrier glass'
  const paint = object.name === 'Space Needle wash'
  if (!barrierGlass && !paint && object.name !== 'Space Needle interior') return
  const m = new MeshStandardNodeMaterial({
    color: src.color,
    vertexColors: src.vertexColors,
    roughness: src.roughness,
    metalness: src.metalness,
    flatShading: src.flatShading,
    envMapIntensity: src.envMapIntensity,
    transparent: src.transparent,
    depthWrite: src.depthWrite,
    side: barrierGlass ? DoubleSide : src.side,
  })
  const facing = normalView.dot(positionViewDirection).abs()
  const light = uniform(src.emissive).mul(uniform(0).onRenderUpdate(() => src.emissiveIntensity))
  if (barrierGlass) {
    const detail = barrier({ st: uv(), facing })
    m.opacityNode = detail.x
    m.emissiveNode = vec3(0.039, 0.084, 0.086).mul(detail.y)
  } else if (paint) {
    const detail = enamel({ p: positionLocal, n: normalLocal })
    m.colorNode = vec3(detail.x)
    m.emissiveNode = light.mul(detail.y)
  } else {
    const detail = windows({
      p: positionLocal,
      eye: cameraPosition.sub(positionWorld),
      refl: reflectVector,
      facing,
      light,
    })
    m.colorNode = vec3(detail.w)
    m.emissiveNode = detail.rgb
  }
  object.material = m
}
