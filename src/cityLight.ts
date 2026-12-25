import type { Building } from './buildings'
import { frontageLight, frontageSpan } from './frontageLight'
import { nearestLights, pilotContact } from './pilotLighting'
import { headlights, headlightDecl, illuminate } from './headlights'
import * as T from 'three'
import { skyUniforms } from './climate'
import { random } from './world'

// Density is sampled in world space. A short quadrature through the humid
// layer gives higher roofs a clearer view without cutting off at a flat plane.
const haze = `
#ifdef USE_FOG
  vec3 segment = (vec4(-vViewPosition,0.)*viewMatrix).xyz;
  float depth = length(segment);
  float tau = max(0.,vFogDepth)*fogDensity;
  float opacity = 1.-exp(-tau*tau);
  if (cameraPosition.y>0. && hazeQuality>.5 && depth>6.) {
    float volume = 0.;
    for(int i=0;i<4;i++){
      vec3 probe = cameraPosition+segment*(.125+.25*float(i));
      vec2 st = (probe.xz+hazeTime*vec2(2.8,-.72))*.000103;
      float cloud = texture2D(hazeField,st).r*.73 + texture2D(hazeField,st*3.1).r*.27;
      float density = smoothstep(.17,.84,cloud);
      float cap = 34.+87.*density+45.*seaMist;
      volume += (1.-smoothstep(cap-73.,cap+51.,probe.y))*(.28+density)*.25;
    }
    float optical = min(2400.,depth)*volume*(.00018+.00134*seaMist);
    opacity = 1.-(1.-opacity)*exp(-optical);
    vec3 tint = fogColor + vec3(.185,.064,-.035)*pow(max(0.,dot(segment/depth,lowSun)),3.)*(1.-seaMist*.82);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,tint,opacity);
  }else gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,opacity);
#endif
`

// Static lamp irradiance is rasterized once, independently of headlight movement.
const diffuse = `
  vec3 streetP = cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
  vec2 pavingUV=streetP.xz/2400.+.5;
  float warmth=texture2D(pools,vec2(pavingUV.x,1.-pavingUV.y)).r;
  vec2 offsetFront=streetP.xz-frontOrigin;
  float frontFade=1.-smoothstep(73.,100.,length(streetP.xz-cameraPosition.xz));
  vec3 rawFront=texture2D(fronts,offsetFront/${frontageSpan}.+.5).rgb;
  vec2 energy=max(vec2(0.),rawFront.rg-8./255.)*frontFade;
  vec3 displayBounce=vec3(1.,.47,.174)*energy.r+vec3(.515,.65,.79)*energy.g;
  outgoingLight*=1.-rawFront.b*frontFade*.62;
  outgoingLight+=displayBounce*(diffuseColor.rgb*1.12+.038);
  vec3 bulb = vec3(1.,.55,.225);
  outgoingLight+=bulb*warmth*(diffuseColor.rgb*1.43+.055);
`
const contact = `
  vec3 pilot=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz-pilotPosition;
  if(abs(pilot.y+1.)<3.15 && dot(pilot.xz,pilot.xz)<25. && pilot.y<-.78){
    float lift=max(0.,-pilot.y-1.03);
    float softShadow=exp(-dot(pilot.xz,pilot.xz)/(.21+lift*.49));
    float soles=0.;
    for(int i=0;i<2;i++) {
      vec3 foot=pilot-boot[i];
      vec2 shoe=vec2(dot(foot.xz,pilotAxis),dot(foot.xz,vec2(-pilotAxis.y,pilotAxis.x)));
      shoe*=vec2(8.4,4.9);
      soles=max(soles,exp(-dot(shoe,shoe))*(1.-smoothstep(.035,.24,-foot.y)));
    }
    vec2 direction=pilotPosition.xz-closestLamp.xz;
    float offset=clamp(dot(pilot.xz,direction)/(dot(direction,direction)+.01),0.,.31);
    vec2 projected=pilot.xz-direction*offset;
    float lampShadow=exp(-dot(projected,projected)/(.082+offset*.41))*(1.-smoothstep(.09,.35,offset));
    float inBeam=(1.-smoothstep(8.,17.,length(direction)))*step(0.,closestLamp.y-pilotPosition.y);
    float occlusion=max(softShadow*.57+soles*.6,inBeam*lampShadow*.66);
    outgoingLight*=1.-min(.93,occlusion)*(1.-smoothstep(.02,2.95,lift));
  }
`
function lampField(positions: T.Vector3[]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1536
  const c = canvas.getContext('2d')!
  c.fillStyle = '#000'
  c.fillRect(0, 0, 1536, 1536)
  c.translate(768, 768)
  c.scale(0.64, 0.64)
  c.globalCompositeOperation = 'lighter'
  for (const { x, z } of positions) {
    const light = c.createRadialGradient(x, z, 0, x, z, 16)
    light.addColorStop(0, '#ffffff')
    light.addColorStop(0.3, '#cccccc')
    light.addColorStop(0.68, '#373737')
    light.addColorStop(1, '#000')
    c.fillStyle = light
    c.fillRect(x - 16, z - 16, 32, 32)
  }
  return new T.CanvasTexture(canvas)
}

function glow(scene: T.Scene, positions: T.Vector3[]) {
  const g = new T.BufferGeometry().setFromPoints(positions)
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: { screen: { value: 900 } },
    vertexShader: `
      varying float strength;
      uniform float screen;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        float d=length(v.xyz);
        strength=smoothstep(1.,7.,d)*(1.-smoothstep(135.,740.,d));
        // Shift toward the viewer just enough to clear the metal housing.
        v.xyz*=1.-.46/max(1.,d);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(screen*4.55/max(1.,-v.z),4.,144.);
      }`,
    fragmentShader: `
      varying float strength;
      
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float bloom=exp(-5.*d*d)*.185+exp(-20.*d)*2.75;
        gl_FragColor=vec4(1.,.69,.37,bloom*strength);
      }`,
  })
  const lights = new T.Points(g, material)
  lights.name = 'Streetlamp halos'
  scene.add(lights)
  return material
}

export function cityLight(scene: T.Scene, buildings: Building[]) {
  const fronts = frontageLight(buildings)
  const { pilotPosition, pilotAxis, boot } = pilotContact
  const closestLamp = new T.Vector3()
  const traffic = headlights(scene)
  const m = scene.getObjectByName('Streetlights')
  const poses: T.Matrix4[] = m?.userData.lampPoses ?? []
  const lamps = poses.map((p) => new T.Vector3(-2.36, 8.12, 0).applyMatrix4(p))
  const pools = lampField(lamps),
    halos = glow(scene, lamps)

  const rand = random(5454)
  const noise = new T.DataTexture(
    Uint8Array.from({ length: 128 * 128 }, () => rand() * 255),
    128,
    128,
    T.RedFormat,
  )
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.magFilter = noise.minFilter = T.LinearFilter
  noise.needsUpdate = true
  const uniforms = {
    hazeTime: { value: 0 },
    hazeField: { value: noise },
    lowSun: skyUniforms.solar,
    hazeQuality: skyUniforms.highDetail,
    seaMist: skyUniforms.storm,
  }
  const patched = new Set<T.Material>()
  function setup(mat: T.Material, ground: boolean, road: boolean, roof: boolean) {
    if (
      patched.has(mat) ||
      !(mat instanceof T.MeshStandardMaterial || mat instanceof T.MeshLambertMaterial)
    )
      return
    patched.add(mat)
    if (ground || mat.userData.streetKit) Object.assign(mat.userData, { pools, fronts })
    if (road) mat.userData.trafficBeam = traffic.poses
    const build = mat.onBeforeCompile
    const key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + '-haze-' + ground + '-' + road + '-' + roof
    mat.onBeforeCompile = (s, r) => {
      build.call(mat, s, r)
      if (!s.fragmentShader.includes('#include <fog_fragment>')) return
      Object.assign(s.uniforms, uniforms)
      let decl =
        'uniform sampler2D hazeField; uniform float hazeTime,hazeQuality,seaMist; uniform vec3 lowSun;\n'
      if (ground || mat.userData.streetKit) {
        Object.assign(s.uniforms, {
          fronts: { value: fronts.map },
          frontOrigin: { value: fronts.origin },
        })
        decl += 'uniform sampler2D fronts; uniform vec2 frontOrigin;\n'
        if (mat.userData.terrainSurface) {
          s.fragmentShader = s.fragmentShader.replace(
            '#include <map_fragment>',
            `
            #include <map_fragment>
            vec2 apronOffset=worldP.xz-frontOrigin;
            vec2 entry=texture2D(fronts,apronOffset/${frontageSpan}.+.5).rg;
            float apron=smoothstep(.007,.029,min(entry.x,entry.y))*(1.-smoothstep(73.,100.,length(worldP.xz-cameraPosition.xz)));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.28,.269,.25),apron);`,
          )
        }
      }
      if (ground || roof) {
        Object.assign(s.uniforms, {
          pilotPosition: { value: pilotPosition },
          pilotAxis: { value: pilotAxis },
          boot: { value: boot },
          closestLamp: { value: closestLamp },
        })
        decl += 'uniform vec3 pilotPosition,closestLamp,boot[2];uniform vec2 pilotAxis;\n'
      }
      if (ground || mat.userData.streetKit) {
        Object.assign(s.uniforms, {
          pools: { value: pools },
        })
        decl += 'uniform sampler2D pools;\n'
        if (road) {
          s.uniforms.trafficBeam = { value: traffic.poses }
          decl += headlightDecl
        }
      }
      if (mat.userData.streetKit) {
        // The street kit uses the pavement's lamp field for warm downlight
        // and a little light bounced off the sidewalk into shaded faces.
        s.fragmentShader = s.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
          vec3 fixturePosition=cameraPosition+(vec4(-vViewPosition,0.)*viewMatrix).xyz;
          vec2 fieldUV=fixturePosition.xz/2400.+.5;
          float warmth=texture2D(pools,vec2(fieldUV.x,1.-fieldUV.y)).r;
          float upward=inverseTransformDirection(normal,viewMatrix).y;
          float downlight=.32+.68*max(.0,upward);
          vec3 fillLight=vec3(.066,.077,.102)*(.61-.27*upward);
          fillLight+=vec3(1.,.58,.29)*warmth*downlight*.76;
          vec2 offset=fixturePosition.xz-frontOrigin;
          vec2 probe=offset+inverseTransformDirection(normal,viewMatrix).xz*.93;
          vec2 lighting=max(vec2(0.),texture2D(fronts,probe/${frontageSpan}.+.5).rg-8./255.);
          lighting*=1.-smoothstep(73.,100.,length(fixturePosition.xz-cameraPosition.xz));
          vec3 display=vec3(1.,.47,.174)*lighting.r+vec3(.515,.65,.79)*lighting.g;
          if(abs(finish.y)<.5) outgoingLight+=diffuseColor.rgb*fillLight+(diffuseColor.rgb*1.43+.019)*display;
          if(finish.y<-.5) outgoingLight+=.116*display;
          #include <opaque_fragment>`,
        )
      }
      if (ground || roof) {
        const spill = ground ? diffuse + (road ? illuminate : '') : ''
        s.fragmentShader = s.fragmentShader.replace(
          '#include <opaque_fragment>',
          spill + contact + '\n#include <opaque_fragment>',
        )
      }
      s.fragmentShader = decl + s.fragmentShader.replace('#include <fog_fragment>', haze)
    }
  }
  for (const group of scene.children) {
    if (group instanceof T.Camera) continue
    group.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const road = !!o.geometry.getAttribute('road')
      for (const mat of Array.isArray(o.material) ? o.material : [o.material])
        setup(
          mat,
          road || !!o.userData.terrain,
          road,
          !!o.userData.district && (mat === o.material[4] || mat === o.material[5]),
        )
    })
  }
  return (
    t: number,
    eye: T.Vector3,
    pixels: number,
    pilot: T.Vector3Like & { yaw: number },
    feet?: T.Vector3[],
    scenic = false,
  ) => {
    pilotPosition.copy(pilot)
    for (let i = 0; i < 2; i++) {
      if (feet) boot[i].copy(feet[i]).sub(pilotPosition)
      else boot[i].set(0, 20, 0)
    }
    pilotAxis.set(Math.cos(pilot.yaw), Math.sin(pilot.yaw))
    closestLamp.copy(nearestLights(lamps, pilotPosition))
    if (scenic) pilotPosition.y = -10000
    fronts.update(eye)
    traffic.update(eye, pixels)
    halos.uniforms.screen.value = pixels
    uniforms.hazeTime.value = t
  }
}
