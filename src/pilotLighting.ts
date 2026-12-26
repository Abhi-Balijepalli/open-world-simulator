import * as T from 'three'
import { skyUniforms } from './climate'

// Position of the luminous exhaust just outside each nozzle and its load.
// Only the armor samples these. The district never incurs four extra lights.
export const jetLights = Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, 0))

export const pilotContact = {
  pilotPosition: new T.Vector3(0, -10000, 0),
  pilotAxis: new T.Vector2(),
  boot: [new T.Vector3(), new T.Vector3()],
}

// The city has hundreds of static light poles. Send only the two closest
// luminaires to the pilot's materials, including camera-space gauntlets.
// Positions stay in world space during banking and camera changes.
export const pilotLamps = [new T.Vector3(0, -1000, 0), new T.Vector3(0, -1000, 0)]
export function nearestLights(lamps: T.Vector3[], pilot: T.Vector3) {
  let first = 25 ** 2,
    second = first
  pilotLamps[0].set(0, -1000, 0)
  pilotLamps[1].set(0, -1000, 0)
  for (const lamp of lamps) {
    if (lamp.y < pilot.y - 1.1) continue
    const d = lamp.distanceToSquared(pilot)
    if (d >= second) continue
    if (d < first) {
      pilotLamps[1].copy(pilotLamps[0])
      second = first
      pilotLamps[0].copy(lamp)
      first = d
    } else {
      pilotLamps[1].copy(lamp)
      second = d
    }
  }
  return pilotLamps[0]
}

// Evaluate Three's own direct-light BRDF for the local warm reflectors.
// A finite emitter and soft beam cutoff avoid a flash when flying past a bulb.
const lighting = `
  #include <lights_fragment_begin>
  vec3 pilotWorld = cameraPosition+(vec4(geometryPosition,0.)*viewMatrix).xyz;
  for (int i=0;i<2;++i) {
    vec3 delta=pilotLamp[i]-pilotWorld;
    float d2=dot(delta,delta);
    if(d2>576.||delta.y<0.) continue;
    IncidentLight lamp;
    float cone=smoothstep(.27,.76,delta.y*inversesqrt(d2+.03));
    float watts=cone*238./(d2+2.6)*(1.-smoothstep(225.,576.,d2));
    lamp.color=vec3(1.,.555,.236)*watts*pilotLampPower;
    lamp.direction=normalize(mat3(viewMatrix)*delta+vec3(0.,.00001,0.));
    lamp.visible=true;
    RE_Direct(lamp,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
  }
`
// In water the long path from the sky loses reds before greens and blues.
// Local exhaust and the short-range dive light stay bright.
export const pilotTransmission = new T.Vector3(1, 1, 1)
export const localSky = { value: null as T.CubeTexture | null }
const probeEnabled = {
  get value() {
    return localSky.value !== null
  },
}

// Feed the local horizon to the physical material *before* its BRDF and
// clearcoat Fresnel evaluation. World-space reflections stay anchored to
// the city as the player turns. The coarser mip levels soften rough metal.
const reflection = `
  #include <lights_fragment_maps>
  vec3 nw=inverseTransformDirection(geometryNormal,viewMatrix);
  vec3 rw=inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix);
  vec3 jets=vec3(0.);
  for(int j=0;j<4;++j){
    vec3 d=jetLights[j].xyz-pilotWorld;
    float dist=dot(d,d)+.014;
    vec3 dir=d*inversesqrt(dist);
    float rim=pow(max(0.,dot(dir,rw)),14.);
    float weight=.22*max(0.,dot(dir,nw))+1.6*rim;
    jets+=vec3(.16,.62,1.)*weight*(.041*jetLights[j].w/dist);
  }
  float skyView=smoothstep(-.14,.42,rw.y);
  float day=smoothstep(.07,.44,pilotSun.y);
  vec3 upperSky=mix(vec3(.28,.39,.56),vec3(.43,.63,.89),day);
  vec3 dusk=mix(vec3(.066,.073,.089),upperSky,skyView);
  vec3 localLight=hasLocalSky?textureLod(localSky,rw,clamp(roughnessFactor*8.5,1.4,6.)).rgb:dusk;
  // Cloud cover produces broad cool highlights, with a much narrower
  // warm band reflecting the western horizon on the lacquer.
  vec3 openSky=normalize(vec3(-pilotSun.x,.68,-pilotSun.z));
  float northLight=pow(max(0.,dot(rw,openSky)),5.);
  vec3 skylight=vec3(.56,.73,1.)*northLight;
  vec3 reflectionLight=localLight*1.48 + dusk*.67 + skylight*.84;
  float facing=smoothstep(-.53,.91,dot(nw,openSky));
  reflectionLight+=vec3(.144,.173,.208)*facing;
  radiance=radiance*.6 + reflectionLight*medium + jets;
  #ifdef USE_CLEARCOAT
    vec3 coatDir=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
    vec3 coatSky=hasLocalSky?textureLod(localSky,coatDir,max(1.1,material.clearcoatRoughness*7.5)).rgb:dusk;
    clearcoatRadiance=jets*1.6+clearcoatRadiance*.65+(coatSky*2.15+skylight*2.45)*medium;
  #endif
  iblIrradiance+=PI*mix(vec3(.069,.07,.077),vec3(.218,.278,.405),nw.y*.5+.5)*medium;
`
// Preserve the supplied texture, inlays, gold, graphite and edge wear.
// Oxblood and red use a warmer pigment under a neutral clear lacquer.
const paint = `
  #include <color_fragment>
  float redPaint=smoothstep(.048,.16,diffuseColor.r)* (1.-smoothstep(.13,.36,
    max(diffuseColor.g,diffuseColor.b)/max(diffuseColor.r,.001)));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(diffuseColor.r*1.18,
    diffuseColor.g*.88+diffuseColor.r*.019,diffuseColor.b*.62),redPaint);
`
const finished = new WeakSet<T.Material>()
export function lightPilot(...objects: T.Object3D[]) {
  for (const group of objects)
    group.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!(mat instanceof T.MeshStandardMaterial) || finished.has(mat)) continue
        finished.add(mat)
        const build = mat.onBeforeCompile,
          key = mat.customProgramCacheKey()
        mat.customProgramCacheKey = () => key + '-pilot-local-sky'
        mat.onBeforeCompile = (program, renderer) => {
          build.call(mat, program, renderer)
          program.uniforms.jetLights = { value: jetLights }
          program.uniforms.pilotLamp = { value: pilotLamps }
          program.uniforms.pilotSun = skyUniforms.solar
          program.uniforms.pilotLampPower = skyUniforms.lampPower
          program.uniforms.medium = { value: pilotTransmission }
          program.uniforms.localSky = localSky
          program.uniforms.hasLocalSky = probeEnabled
          program.fragmentShader =
            'uniform vec4 jetLights[4]; uniform vec3 pilotLamp[2], pilotSun, medium; uniform float pilotLampPower; uniform samplerCube localSky; uniform bool hasLocalSky;\n' +
            program.fragmentShader
              .replace('#include <lights_fragment_begin>', lighting)
              .replace('#include <lights_fragment_maps>', reflection)
              .replace('#include <color_fragment>', paint)
        }
      }
    })
}
