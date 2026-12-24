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
  vec3 bulb = vec3(1.,.57,.246);
  outgoingLight+=bulb*warmth*(diffuseColor.rgb*.72+.036);
  vec3 pilot=streetP-pilotPosition;
  float lift=max(0.,-pilot.y-1.);
  float softShadow=exp(-dot(pilot.xz,pilot.xz)/(0.195+lift*.49));
  outgoingLight*=1.-.63*softShadow*(1.-smoothstep(.02,3.1,lift));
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
        gl_PointSize=clamp(screen*3.3/max(1.,-v.z),4.,144.);
      }`,
    fragmentShader: `
      varying float strength;
      
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        float bloom=exp(-6.*d*d)*.13+exp(-21.*d)*1.93;
        gl_FragColor=vec4(1.,.69,.37,bloom*strength*.91);
      }`,
  })
  const lights = new T.Points(g, material)
  lights.name = 'Streetlamp halos'
  scene.add(lights)
  return material
}

export function cityLight(scene: T.Scene) {
  const pilotPosition = new T.Vector3()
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
  function setup(mat: T.Material, ground: boolean, road: boolean) {
    if (
      patched.has(mat) ||
      !(mat instanceof T.MeshStandardMaterial || mat instanceof T.MeshLambertMaterial)
    )
      return
    patched.add(mat)
    const build = mat.onBeforeCompile
    const key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + '-haze-' + ground + '-' + road
    mat.onBeforeCompile = (s, r) => {
      build.call(mat, s, r)
      if (!s.fragmentShader.includes('#include <fog_fragment>')) return
      Object.assign(s.uniforms, uniforms)
      let decl =
        'uniform sampler2D hazeField; uniform float hazeTime,hazeQuality,seaMist; uniform vec3 lowSun;\n'
      if (ground) {
        Object.assign(s.uniforms, {
          pools: { value: pools },
          pilotPosition: { value: pilotPosition },
        })
        decl += 'uniform sampler2D pools;uniform vec3 pilotPosition;\n'
        if (road) {
          s.uniforms.trafficBeam = { value: traffic.poses }
          decl += headlightDecl
        }
        s.fragmentShader = s.fragmentShader.replace(
          '#include <opaque_fragment>',
          diffuse + (road ? illuminate : '') + '\n#include <opaque_fragment>',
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
        setup(mat, road || !!o.userData.terrain, road)
    })
  }
  return (t: number, eye: T.Vector3, pixels: number, pilot: T.Vector3Like) => {
    pilotPosition.copy(pilot)
    traffic.update(eye, pixels)
    halos.uniforms.screen.value = pixels
    uniforms.hazeTime.value = t
  }
}
