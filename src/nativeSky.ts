import { airWGSL } from './marineLight.ts'
import { goldenWGSL } from './goldenSky.ts'
import * as T from 'three'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import {
  cameraPosition,
  cameraWorldMatrix,
  positionView,
  vec4,
  fog,
  cameraViewMatrix,
  cameraProjectionMatrix,
  viewportTexture,
  int,
  positionWorld,
  sampler,
  texture,
  uniform,
  uniformArray,
  wgslFn,
} from 'three/tsl'
import { auroraWGSL } from './aurora.ts'
import { skyUniforms } from './climate'
import { ballardCenter } from './ballardBridge'

// Same solar azimuth, photographic panorama and periodic noise as atmosphere.ts.
// Return linear radiance. The WebGPU renderer applies exposure and ACES once.
const atmosphere = /* wgsl */ `
fn marineNoise(p:vec2f, tiles:texture_2d<f32>, linear:sampler) -> f32 {
  return textureSample(tiles,linear,(p+.5)/256.).r;
}
fn marineLayers(p:vec2f, tiles:texture_2d<f32>, linear:sampler) -> f32 {
  return .5*marineNoise(p,tiles,linear)+.25*marineNoise(p*2.2,tiles,linear)
    +.15*marineNoise(p*4.1,tiles,linear)+.1*marineNoise(p*9.,tiles,linear);
}
fn skyLight(d:vec3f, altitude:f32, solar:vec3f, haze:vec3f, weather:vec4f, aurora:f32,
  hdr:texture_2d<f32>, pano:sampler, tiles:texture_2d<f32>, linear:sampler) -> vec3f {
  let t=weather.x;
  let storm=weather.y;
  let h=clamp(d.y,0.,1.);
  let toward=dot(d,solar);
  let sun=clamp(toward,0.,1.);
  let west=smoothstep(-.58,.99,toward);
  let drift=t*vec2f(.000077,-.000009)*smoothstep(.04,.35,h);
  let u=.609375+(atan2(d.z,d.x)-atan2(solar.z,solar.x))*.15915494;
  let v=.5+asin(h)*.31830989;
  let cloud=textureSampleLevel(hdr,pano,vec2f(u,v)+drift,0.).rgb;
  let lum=dot(cloud,vec3f(.30,.59,.11));

  // Drift two warped layers across the low, copper-lit marine cloud bank.
  let p=mat2x2f(.8,.6,-.6,.8)*d.xz*vec2f(1.87,2.42)/(.131+h)
    +vec2f(111.14,22.8)+t*vec2f(.0023,.0016);
  let bend=vec2f(marineLayers(p,tiles,linear),marineLayers(p.yx+47.,tiles,linear));
  let q=p+1.54*(bend-.5);
  let w=marineLayers(q*2.4,tiles,linear);
  let marine=.60*bend.x+.15*bend.y+.25*w;
  let wool=.25*marineLayers(q*7.13,tiles,linear)+.53*w+.22*bend.y;
  ${goldenWGSL}
  let fire=pow(west,2.9);
  let silver=smoothstep(.13,1.23,lum);
  let sunlight=smoothstep(.55,1.8,cloud.r/(cloud.b+.012));
  let rim=smoothstep(.32,.80,marine);
  let cap=smoothstep(.013,.074,h)*(1.-smoothstep(.12,.32,h));
  let bank=smoothstep(.318,.605,marine+.071*cap-.146*fire);
  let blue=mix(vec3f(.23,.30,.47),vec3f(.038,.085,.208),smoothstep(.035,.41,h));
  let warm=mix(vec3f(.77,.265,.112),vec3f(1.53,.128,.013),fire);
  let edge=mix(vec3f(.27,.194,.16),vec3f(1.06,.189,.045),fire);
  var light=mix(blue,warm,clamp(exp(-h*6.)*(.18+.86*fire),0.,1.))*(.4+.82*min(lum,1.3));
  light+=edge*sunlight*(.13+.5*west)*silver;
  light+=vec3f(1.,.17,.016)*(.045+.92*fire)*exp(-abs(h-.105)*13.)*(.58+.68*silver);
  var shade=mix(vec3f(.018,.046,.095),vec3f(.225,.259,.33),clamp(1.74*wool-.36,0.,1.));
  shade=mix(shade,edge,(.12+.25*sunlight+.5*fire)*(.53+.37*silver));
  shade+=edge*pow(max(0.,1.-rim),3.)*1.04;
  light=mix(light,shade,bank*(.48+.51*cap)*smoothstep(.011,.045,h));
  light*=mix(vec3f(1.),vec3f(.86,.57,.37),fire*exp(-abs(h-.11)*5.));
  light=mix(light,vec3f(.32,.36,.41)*(.62+.36*min(1.7,lum)),storm);
  light=mix(mix(haze,vec3f(.7,.116,.047),west*.87),light,smoothstep(-.018,.056,h));
  light*=mix(vec3f(.49,.60,.77),vec3f(.87,.79,.66),fire);
  let shelf=smoothstep(.38,.67,.34*bend.y+.66*wool);
  let band=smoothstep(.003,.042,h)*(1.-smoothstep(.054,.11,h));
  light=mix(light,vec3f(.022,.041,.082)+edge*.28*fire,.72*band*shelf*(1.-.62*fire));
  let belt=exp(-pow(abs(h-.094)*8.8,2.))*(1.-west)*(1.-storm);
  light+=vec3f(.135,.049,.017)*belt*(.38+.88*rim+.2*silver);
  light+=vec3f(1.,.50,.14)*(.28*pow(sun,23.)+.92*pow(sun,415.)+
    21.*smoothstep(.999946,.999979,sun))*(1.-storm);
  light=mix(light,haze,.92*smoothstep(.05,.39,storm)*(1.-smoothstep(.04,.38,h)));
  ${auroraWGSL}
  return mix(light,vec3f(.009,.021,.067),clamp(altitude/18000.,0.,1.)*(.44+.54*smoothstep(.02,.45,h)));
}
fn atHorizon(d:vec3f, col:vec3f, haze:vec3f, solar:vec3f, width:f32)->vec4f {
  let rim=(1.-smoothstep(0.,width,abs(d.y)))*(1.-.78*max(0.,dot(d,solar)));
  return vec4f(mix(col,haze,rim*.86),1.);
}
`

const sky = wgslFn(/* wgsl */ `
fn seattleSky(p:vec3f, eye:vec3f, solar:vec3f, haze:vec3f, weather:vec4f, aurora:f32,
  hdr:texture_2d<f32>, pano:sampler, tiles:texture_2d<f32>, linear:sampler)->vec4f {
  let d=normalize(p-eye);
  let col=skyLight(d,eye.y,solar,haze,weather,aurora,hdr,pano,tiles,linear);
  return atHorizon(d,col,haze,solar,.033);
}
${atmosphere}`)

const waterfront = /* wgsl */ `
  // Project the reflected ray into the already opaque city pass. Fade
  // at the viewport edges and return to the sky outside the field of view.
  // The virtual camera sits twice the eye height below the actual one.
  // At short range the bridge plane supplies the missing depth estimate.
  let shift=max(0.,coast.y*dot(d.xz,vec2f(.8660254,.5)));
  let reflectedDir=vec3f(d.x,-d.y-shift,d.z);
  let clip=projection*vec4f(reflectedDir,0.);
  let reflectedUv=clip.xy/max(clip.w,.001)*vec2f(.5,-.5)+.5;
  let spread=.19+.37*(1.-fresnel);
  let uvCity=reflectedUv+vec2f(normal.x*.24,normal.z)*spread;
  let city=textureSampleLevel(shore,screenSampler,uvCity,0.).rgb;
  let edge=min(uvCity,1.-uvCity);
  let mask=step(.001,clip.w)*smoothstep(.0,.048,min(edge.x,edge.y));
  // A fragment behind the bridge cannot reflect its underside.
  let land=smoothstep(.0002,.004,dot(city,vec3f(.33)))*smoothstep(0.,.004+.29*shift,-d.y-.42*shift);
  radiance=mix(radiance,city,coast.x*mask*land);
`
const sea = (reflect: boolean) =>
  wgslFn(/* wgsl */ `
fn elliottBay(p:vec3f, eye:vec3f, solar:vec3f, haze:vec3f, weather:vec4f, aurora:f32,
  hdr:texture_2d<f32>, pano:sampler, tiles:texture_2d<f32>, linear:sampler,
  ferry:vec2f, lane:f32${reflect ? ', projection:mat4x4f, shore:texture_2d<f32>, screenSampler:sampler, coast:vec2f' : ''})->vec4f {
  let d=normalize(p-eye);
  let t=weather.x;
  let storm=weather.y;
  let uv=p.xz*vec2f(.068,.21);
  let path=length(p.xz-eye.xz)/(1.+max(0.,eye.y-500.)*.0011);
  let crosswave=marineNoise(uv.yx*vec2f(.32,3.)-t*.42,tiles,linear);
  let waves=marineLayers(uv+vec2f(-.16,.38)*t,tiles,linear)
    +weather.w*.22*(marineLayers(uv*4.+vec2f(.4,-.65)*t,tiles,linear)-.5);
  // Long swell follows the tilted decks in bayDynamics. Fade unresolved
  // crests before they can alias into the reflected sunset at high speed.
  let phases=vec2f(dot(p.xz,vec2f(.19,.14))-1.52*t,dot(p.xz,vec2f(-.31,.27))-2.01*t);
  let swell=cos(phases)*(1.-smoothstep(vec2f(.3),vec2f(2.8),fwidth(phases)));
  let slope=vec2f(dot(swell,vec2f(.02185,-.01612)),dot(swell,vec2f(.0161,.01404)));
  // Short crosswind ripples break up the reflected skyline near the eye.
  let gust=vec2f(marineNoise(p.zx*vec2f(2.4,.61)+t*vec2f(-1.07,.84),tiles,linear),
    marineNoise(p.xz*vec2f(1.28,4.92)+t*vec2f(.59,-1.47),tiles,linear))-.5;
  let ripples=gust*vec2f(.054,.078)*(1.-smoothstep(45.,310.,path));
  let normal=normalize(vec3f((crosswave-.5)*.16+ripples.x-slope.x,1.,(waves-.5)*.43+ripples.y-slope.y));
  let reflected=reflect(d,normal);
  let fresnel=pow(1.-clamp(abs(dot(d,normal)),0.,1.),5.);
  let toward=clamp(dot(reflected,solar),0.,1.);
  let clouds=skyLight(reflected,eye.y,solar,haze,weather,aurora,hdr,pano,tiles,linear);
  let noon=smoothstep(.09,.20,solar.y);
  let tint=mix(vec3f(.014,.033,.065),vec3f(.012,.084,.127),noon)*(.42+waves*.91)*(1.-storm*.65);
  let blue=vec3f(.054,.131,.232)*(.17+.24*noon+min(.67,dot(clouds,vec3f(.15,.49,.36))));
  var radiance=mix(blue,clouds*vec3f(.74,.70,.64),mix(.16+.115*noon,1.,pow(toward,12.)));
  ${reflect ? waterfront : ''}
  var col=mix(tint,radiance,.084+.61*fresnel);
  col+=vec3f(1.,.49,.17)*pow(toward,670.)*4.*(1.-storm);
  let seaAir=marineAir(p-eye,eye.y,solar,haze,0.,0.);
  col=mix(col,seaAir.rgb,.46*seaAir.a*(1.-storm));
  col=mix(col,haze,smoothstep(1100.,18000.,path)*.62);
  col=mix(col,vec3f(.004,.019,.030)*(1.-.9*weather.z),smoothstep(1300.,8000.,eye.y)*.93);

  let x=abs(p.x+1250.+lane*190.);
  let z=(ferry.x-p.z)*ferry.y;
  var foam=(1.-smoothstep(1.,7.,abs(x-7.-.21*z)))*(1.-smoothstep(60.,290.,z));
  foam+=.6*(1.-smoothstep(4.,16.,x))*(1.-smoothstep(35.,150.,z));
  let churn=smoothstep(.19,.62,waves+.12*crosswave);
  col=mix(col,vec3f(.47,.53,.61),mix(.52,.064,smoothstep(700.,2400.,path))*churn*clamp(foam*smoothstep(-26.,11.,z),0.,1.));
  let marine=(1.-exp(-path*path*.00000077))*smoothstep(.01,.35,storm);
  let bank=smoothstep(.39,.76,storm);
  let mist=max(marine,1.-exp(-dot(p-eye,p-eye)*.000169*bank*bank));
  return atHorizon(d,mix(col,haze,mist),haze,solar,.012);
}
${airWGSL}
${atmosphere}`)

// In rotated city coordinates, Salmon Bay runs southeast and the Fremont
// Cut turns sharply toward Lake Union. Fade the single viewport copy over
// their banks, avoiding a per-pixel range check or any additional render.
function reflectionWeight({ x, y, z }: T.Vector3) {
  if (y <= 0 || y >= 140) return 0
  const smooth = T.MathUtils.smoothstep
  const sound = smooth(-x, 145, 390)
  const bay = (1 - smooth(Math.abs(z + 5060 - 0.85 * x), 510, 780)) * (1 - smooth(x, 700, 960))
  const cut =
    (1 - smooth(Math.abs(z + 5750 - 2.12 * x), 235, 430)) *
    smooth(x, 550, 780) *
    (1 - smooth(x, 1530, 1780))
  return (1 - smooth(y, 38, 140)) * Math.max(sound, bay, cut)
}

function bridgeShift({ x, y, z }: T.Vector3) {
  const dx = ballardCenter.x - x,
    dz = ballardCenter.z - z
  const east = 0.8660254 * dx + 0.5 * dz
  if (Math.abs(east) < 12) return 0
  const distance = Math.hypot(dx, dz)
  return (
    ((2 * y) / east) *
    T.MathUtils.smoothstep(Math.abs(east), 12, 42) *
    (1 - T.MathUtils.smoothstep(distance, 145, 290))
  )
}

// The original environment closure still advances the simulation clock,
// ferry positions and quality flags. Replace just the two draw materials.
export function nativeSky(scene: T.Scene) {
  const aurora = uniform(0)
  const weather = uniform(new T.Vector4())
  const blank = new T.DataTexture(new Uint8Array([217, 217, 217, 255]), 1, 1)
  blank.wrapS = T.RepeatWrapping
  blank.minFilter = blank.magFilter = T.LinearFilter
  blank.needsUpdate = true
  const hdr = texture(skyUniforms.skyMap.value ?? blank)
  const solar = uniform(skyUniforms.solar.value),
    haze = uniform(skyUniforms.horizon.value)
  const airFog = scene.fog
  if (airFog instanceof T.FogExp2) {
    // A direction has w=0. Transform the view ray without subtracting
    // large world coordinates at the near plane.
    const density = uniform(0).onRenderUpdate(() => airFog.density)
    const layer = wgslFn(airWGSL)({
      ray: cameraWorldMatrix.mul(vec4(positionView, 0)).xyz,
      altitude: cameraPosition.y,
      sun: solar,
      sky: uniform(airFog.color),
      density,
      tau: positionView.z.mul(density),
    })
    Object.assign(scene, { fogNode: fog(layer.rgb, layer.a) })
  }
  let setReflection: (() => void) | undefined
  const air = scene.getObjectByName('Dusk sky')
  let source: T.ShaderMaterial['uniforms'] | undefined
  scene.traverse((m) => {
    if (!(m instanceof T.Mesh) || !(m.material instanceof T.ShaderMaterial)) return
    const old = m.material
    if (!old.uniforms.crossings) return
    const ocean = old.depthWrite
    const material = new MeshBasicNodeMaterial({ fog: false, side: old.side, depthWrite: ocean })
    source = old.uniforms
    const tiles = texture(source.field.value)
    const shared = {
      p: positionWorld,
      eye: cameraPosition,
      solar,
      haze,
      weather,
      aurora,
      hdr,
      pano: sampler(hdr),
      tiles,
      linear: sampler(tiles),
    }
    if (ocean) {
      const lane = positionWorld.x.negate().sub(1250).div(190).add(0.5).floor().clamp(0, 6)
      const ferries = uniformArray(source.crossings.value, 'vec2')
      const plane = { ...shared, lane, ferry: ferries.element(int(lane)) }
      // Capture only the opaque pass, before sky and water. No second
      // scene render is needed, and the copy is skipped inland.
      const shore = viewportTexture()
      const coast = uniform(new T.Vector2())
      shore.value.magFilter = shore.value.minFilter = T.LinearFilter
      material.fragmentNode = sea(true)({
        ...plane,
        shore,
        coast,
        screenSampler: sampler(shore),
        projection: cameraProjectionMatrix.mul(cameraViewMatrix),
      })
      const basic = new MeshBasicNodeMaterial({ fog: false, side: old.side })
      basic.fragmentNode = sea(false)(plane)
      setReflection = () => {
        const eye = air?.position
        const weight = eye && skyUniforms.highDetail.value >= 2 ? reflectionWeight(eye) : 0
        coast.value.set(weight, weight && eye ? bridgeShift(eye) : 0)
        m.material = weight > 0 ? material : basic
      }
    } else material.fragmentNode = sky(shared)
    m.material = material
  })
  return () => {
    if (!source) return
    setReflection?.()
    const u = skyUniforms
    hdr.value = u.skyMap.value ?? blank
    aurora.value = u.aurora.value
    weather.value.set(
      source.time.value,
      u.storm.value,
      u.darkness.value,
      source.ultra.value ? 1 : 0,
    )
  }
}
