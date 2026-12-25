import * as T from 'three'
import { skyUniforms } from './climate'
import type { Building } from './buildings'

// A 2.5 m texel represents a column from sea level to the highest roof.
// The same map supplies the neighboring skyline in glass and the fraction
// of the hemisphere blocked by other buildings. It is independent of the
// pilot's local shadow camera and stable when circling a building.
const side = 2048
const span = 5120
const west = -1920
const north = -1720
const ceiling = 420

function skylineField(buildings: Building[]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const c = canvas.getContext('2d', { alpha: false })!
  const roofs = buildings.slice().sort((a, b) => a.base + a.h - (b.base + b.h))
  c.scale(side / span, side / span)
  c.translate(-west, -north)
  const map = new T.CanvasTexture(canvas)
  map.flipY = false
  map.name = 'Building roof heights'
  let pending = false
  function refresh() {
    pending = false
    c.fillStyle = '#000'
    c.fillRect(west, north, span, span)
    for (const b of roofs) {
      if (!b.hp) continue
      const value = Math.min(255, Math.round(((b.base + b.h) * 255) / ceiling))
      c.fillStyle = 'rgb(' + value + ',' + value + ',' + value + ')'
      c.beginPath()
      for (const p of b.ring) c.lineTo(p.x, p.z)
      c.closePath()
      c.fill()
    }
    map.needsUpdate = true
  }
  refresh()
  // Coalesce secondary impacts and a bulk restore into a single refresh.
  for (const b of buildings) {
    const draw = b.paint
    let standing = !!b.hp
    b.paint = (hp) => {
      draw(hp)
      if (standing === !!b.hp) return
      standing = !!b.hp
      if (!pending) {
        pending = true
        requestAnimationFrame(refresh)
      }
    }
  }
  return map
}

const uniforms = `
  uniform sampler2D roofField;
  uniform float districtTier;
  uniform vec3 districtSun;
  float roofAt(vec2 position, float lod) {
    vec2 st=(position-vec2(${west}.0,${north}.0))/${span}.0;
    if(any(lessThan(st,vec2(0.)))||any(greaterThan(st,vec2(1.))))return 0.;
    return textureLod(roofField,st,lod).r*${ceiling}.0;
  }
  float blocked(vec3 start,vec2 offset,float level){
    float rise=roofAt(start.xz+offset,level)-start.y;
    return smoothstep(1.0,3.0+length(offset)*1.4,rise);
  }
`

const shelter = `
  if(districtTier>.5){
    vec3 worldDir=(vec4(-vViewPosition,0.)*viewMatrix).xyz;
    vec3 pt=cameraPosition+worldDir;
    vec3 N=inverseTransformDirection(normal,viewMatrix);
    vec2 facing=N.xz;
    vec2 tangent=vec2(-facing.y,facing.x);
    vec3 start=pt+N*2.6;
    float occlusion;
    if(abs(N.y)>.72){
      occlusion=.25*(blocked(start,vec2(19.,12.),2.0)+blocked(start,vec2(-12.,19.),2.0)+
                      blocked(start,vec2(-19.,-12.),2.0)+blocked(start,vec2(12.,-19.),2.0));
    }else{
      occlusion=.21*blocked(start,facing*11.,1.)+
                .24*blocked(start,facing*25.+tangent*15.,1.6)+
                .24*blocked(start,facing*25.-tangent*15.,1.6)+
                .31*blocked(start,facing*54.,2.);
    }
    reflectedLight.indirectDiffuse*=1.-.64*occlusion;
    reflectedLight.indirectSpecular*=1.-.57*occlusion;
    // The fine PCF map follows the player. Farther away, sample the low
    // sun's path through city blocks at increasingly broad footprints.
    float shade=0.;
    if(dot(N,districtSun)>.035){
      for(int k=0;k<6;k++){
        float stepM=15.*exp2(.91*float(k));
        vec3 p=start+districtSun*stepM;
        float delta=roofAt(p.xz,.65+.36*float(k))-p.y;
        shade=max(shade,smoothstep(.4,7.+.048*stepM,delta));
      }
      float attenuation=1.-shade*mix(.46,.83,smoothstep(205.,820.,length(worldDir)));
      reflectedLight.directDiffuse*=attenuation;
      reflectedLight.directSpecular*=attenuation;
    }
`

const pane = `
    if(districtTier>1.5 && glazing>.04) {
      // Test the reflected ray against neighboring roofs. Slight variations
      // in a double-glazed pane interrupt the reflected skyline at mullions.
      vec3 ray=reflect(normalize(worldDir),N);
      ray.y+=.009*(bright-.5);
      float obstruction=0.;
      for(int k=0;k<5;k++){
        float distanceM=13.*exp2(float(k));
        vec3 p=start+ray*distanceM;
        float rise=roofAt(p.xz,.37+float(k)*.24)-p.y;
        obstruction=max(obstruction,smoothstep(.1,3.+distanceM*.031,rise));
      }
      float skyVisible=1.-obstruction;
      vec3 glassSky=mix(vec3(.095,.162,.242),vec3(.47,.211,.088),
                         pow(max(.0,dot(ray,districtSun)),4.));
      float incidence=clamp(-dot(N,normalize(worldDir)),0.,1.);
      float reflection=.13+.30*pow(1.-incidence,3.);
      float roofline=skyVisible*smoothstep(-.29,.11,ray.y);
      reflectedLight.indirectSpecular*=1.-.68*glazing*obstruction;
      reflectedLight.directDiffuse*=1.-.28*glazing;
      reflectedLight.indirectSpecular+=glassSky*roofline*reflection*glazing;
    }
`

export function districtLighting(materials: T.Material[], buildings: Building[]) {
  const map = skylineField(buildings)
  materials.forEach((mat, i) => {
    if (!(mat instanceof T.MeshStandardMaterial)) return
    mat.userData.skyline = { map, west, north, span, ceiling }
    const compile = mat.onBeforeCompile
    const cacheKey = mat.customProgramCacheKey()
    const windowed = i < 4
    mat.customProgramCacheKey = () => cacheKey + '-district-' + i
    mat.onBeforeCompile = (s, r) => {
      compile.call(mat, s, r)
      Object.assign(s.uniforms, {
        roofField: { value: map },
        districtTier: skyUniforms.highDetail,
        districtSun: skyUniforms.solar,
      })
      s.fragmentShader =
        uniforms +
        s.fragmentShader.replace(
          '#include <aomap_fragment>',
          '#include <aomap_fragment>\n' + shelter + (windowed ? pane : '') + '\n}',
        )
    }
  })
}
