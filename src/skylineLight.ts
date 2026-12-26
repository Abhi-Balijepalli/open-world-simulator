import * as T from 'three'
import { eveningGLSL } from './eveningGlass'
import { skyUniforms } from './climate'
import { lampGrid } from './lampField'
import type { Building } from './buildings'

// A 3.22 m texel stores roof height, base elevation and material class.
// The rotated flight perimeter includes the Ship Canal and Ballard.
// The same map supplies the neighboring skyline in glass and the fraction
// of the hemisphere blocked by other buildings. It is independent of the
// pilot's local shadow camera and stable when circling a building.
const { side, span, west, north } = lampGrid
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
  map.userData.frontageRevision = 0
  let pending = false
  function refresh() {
    pending = false
    c.fillStyle = '#000'
    c.fillRect(west, north, span, span)
    for (const b of roofs) {
      if (!b.hp) continue
      const value = Math.min(255, Math.round(((b.base + b.h) * 255) / ceiling))
      const base = Math.max(0, Math.round(b.base))
      const style = b.wall.userData.facade?.style ?? 0
      c.fillStyle = 'rgb(' + value + ',' + base + ',' + 85 * style + ')'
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
    let intact = standing
    b.paint = (hp) => {
      draw(hp)
      // Fractures replace the glazed shell immediately. Only a collapse
      // or a rebuild changes the roof field.
      if (intact !== !!hp || standing !== !!b.hp) map.userData.frontageRevision++
      intact = !!hp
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
  uniform sampler2D roofField, districtSky;
  uniform float districtMist;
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
  float districtDistance=length(vViewPosition);
  float sunTransmission=1.;
  vec3 worldDir=(vec4(-vViewPosition,0.)*viewMatrix).xyz;
  vec3 pt=cameraPosition+worldDir;
  vec3 N=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
  vec3 start=pt+N*2.6;
  if(districtTier>.5 && districtDistance<4600.){
    // The fine PCF map follows the player. Farther away, sample the low
    // sun's path through city blocks at increasingly broad footprints.
    float shade=0.;
    if(dot(N,districtSun)>.035){
      for(int k=0;k<6;k++){
        float stepM=15.*exp2(.91*float(k));
        vec3 p=start+districtSun*stepM;
        float delta=roofAt(p.xz,.65+.36*float(k))-p.y;
        shade=max(shade,smoothstep(.4,7.+.048*stepM,delta));
        if(shade>.99) break;
      }
      float light=1.-smoothstep(3300.,4600.,districtDistance);
      sunTransmission=1.-light*shade*mix(.46,.83,smoothstep(205.,820.,districtDistance));
      reflectedLight.directDiffuse*=sunTransmission;
      reflectedLight.directSpecular*=sunTransmission;
    }
  }
  if(districtTier>.5 && districtDistance<2150.){
    float districtFade=1.-smoothstep(1450.,2150.,districtDistance);
    vec2 facing=N.xz;
    vec2 tangent=vec2(-facing.y,facing.x);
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
    occlusion*=districtFade;
    reflectedLight.indirectDiffuse*=1.-.64*occlusion;
    reflectedLight.indirectSpecular*=1.-.57*occlusion;
`

const pane = `
    if(glazing>.04) {
      vec3 ray=reflect(normalize(worldDir),N);
      float obstruction=0., neighbor=0.;
      if(districtTier>1.5) {
        for(int k=0;k<8;k++){
          float stepM=6.*exp2(.782*float(k));
          vec3 p=start+ray*stepM;
          vec2 mapUV=(p.xz-vec2(${west}.0,${north}.0))/${span}.0;
          vec3 block=textureLod(roofField,mapUV,.08+float(k)*.102).rgb;
          float rise=block.r*${ceiling}.0-p.y;
          float cover=smoothstep(.01,2.4+stepM*.018,rise);
          if(cover>obstruction){
            float floorY=(p.y-block.g*255.)*.271;
            vec2 grid=vec2(dot(p.xz,tangent)*.415,p.y*.271);
            vec2 edge=abs(fract(grid)-.5);
            float win=(1.-smoothstep(.29,.455,edge.x))*(1.-smoothstep(.246,.39,edge.y));
            float occupied=step(.76,fract(sin(dot(floor(grid),vec2(2.21,7.97)))*437.53));
            float storey=smoothstep(-.06,.23,floorY)*(1.-smoothstep(.72,1.,floorY));
            float glint=win*(occupied*.46+storey*.27-.088)*smoothstep(-.19,.2,floorY);
            float detail=1.-smoothstep(31.,107.,stepM+length(worldDir)*.7);
            float value=.084+.072*block.b+glint*detail+.095*(1.-smoothstep(0.,1.85,rise));
            neighbor=mix(neighbor,value,(cover-obstruction)/max(.001,1.-obstruction));
            obstruction=cover;
          }
          if(obstruction>.99)break;
        }
      }
      float u=.609375+(atan(ray.z,ray.x)-atan(districtSun.z,districtSun.x))*.15915494;
      vec2 skyUV=vec2(fract(u),.5+asin(clamp(ray.y,.006,1.))*.31830989);
      vec3 clouds=textureLod(districtSky,skyUV,0.).rgb;
      float day=smoothstep(.07,.44,districtSun.y);
      vec3 upper=mix(vec3(.143,.282,.477),vec3(.224,.487,.826),day);
      vec3 toward=mix(vec3(.91,.39,.193),vec3(1.18,.91,.62),day);
      vec3 sunset=mix(upper,toward,pow(max(0.,dot(ray,districtSun)),4.));
      vec3 sky=mix(sunset,vec3(.32,.36,.41),districtMist)*(.305+1.2*min(vec3(1.7),clouds));
      float incidence=clamp(-dot(N,normalize(worldDir)),0.,1.);
      float reflection=(.143+.52*pow(1.-incidence,5.))*glazing*districtFade;
      float roofline=(1.-obstruction)*smoothstep(-.27,.07,ray.y);
      neighbor=reflection*(neighbor*obstruction+.061*(1.-smoothstep(-.32,.12,ray.y)));
      vec3 opposite=mix(vec3(.47,.515,.61),vec3(.85,.482,.25),smoothstep(.043,.12,neighbor));
      reflectedLight.indirectSpecular*=1.-.68*glazing*obstruction*districtFade;
      reflectedLight.directDiffuse*=1.-.28*glazing*districtFade;
      reflectedLight.indirectSpecular+=sky*roofline*reflection+opposite*neighbor;
    }
`

// Match the atlas and view-dependent recessed display in nativeFacades.
const shopView = `
  vec3 viewRay = (vec4(-normalize(vViewPosition),0.)*viewMatrix).xyz;
  vec3 shopN = inverseTransformDirection(normalize(cross(dFdx(-vViewPosition),dFdy(-vViewPosition))),viewMatrix);
  float local=fract(vMapUv.x*8.);
  float row=(vMapUv.y-.6875)*3.2;
  float column=floor(vMapUv.x*8.);
  float house=step(6.,column)*(1.-step(7.,column))*(1.-step(.6875,vMapUv.y));
  float glazing=step(.375,vMapUv.y)*(1.-house);
  float opening=step(0.,row)*(1.-smoothstep(.802,.839,row))*smoothstep(.018,.045,min(local,1.-local));
  float incidence=abs(dot(shopN,viewRay));
  float along=dot(vec3(shopN.z,0.,-shopN.x),viewRay);
  vec2 offset=vec2((.5-local)*.34+along*.129,(.48-row)*.13+viewRay.y*.049);
  vec2 displayUV=vMapUv+offset*vec2(.125,.3125)*opening*step(.5,districtTier);
  float transmission=1.-.46*glazing*pow(1.-incidence,2.);
  diffuseColor*=texture2D(map,displayUV);
  diffuseColor.rgb*=transmission;
`

export function districtLighting(materials: T.Material[], buildings: Building[]) {
  const map = skylineField(buildings)
  materials.forEach((mat, i) => {
    if (!(mat instanceof T.MeshStandardMaterial)) return
    mat.userData.skyline = { map, west, north, span, ceiling }
    const compile = mat.onBeforeCompile
    const cacheKey = mat.customProgramCacheKey()
    const windowed = i < 4 || i === 7
    if (i === 7) mat.userData.storefront = true
    mat.customProgramCacheKey = () => cacheKey + '-district-' + i
    mat.onBeforeCompile = (s, r) => {
      compile.call(mat, s, r)
      Object.assign(s.uniforms, {
        roofField: { value: map },
        districtTier: skyUniforms.highDetail,
        districtSky: skyUniforms.skyMap,
        districtMist: skyUniforms.storm,
        districtSun: skyUniforms.solar,
      })
      if (i === 7) {
        s.fragmentShader = s.fragmentShader
          .replace('#include <map_fragment>', shopView)
          .replace(
            '#include <emissivemap_fragment>',
            'totalEmissiveRadiance*=texture2D(emissiveMap,displayUV).rgb*transmission;',
          )
          .replace(
            '#include <roughnessmap_fragment>',
            'float roughnessFactor=mix(roughness,.145,glazing);',
          )
          .replace(
            '#include <metalnessmap_fragment>',
            'float metalnessFactor=mix(metalness,.35,glazing);',
          )
      }
      const distant = windowed
        ? `
          reflectedLight.indirectSpecular += eveningGlass(worldDir,N,districtSun,pt.y,districtMist,glazing,sunTransmission);
          `
        : ''
      s.fragmentShader =
        (windowed ? eveningGLSL : '') +
        uniforms +
        s.fragmentShader.replace(
          '#include <aomap_fragment>',
          '#include <aomap_fragment>\n' + shelter + (windowed ? pane : '') + '\n}' + distant,
        )
    }
  })
}
