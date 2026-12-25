import * as T from 'three'
import type { SuitFrame } from './suitMotion'
import { groundSpill, type Receiver } from './thrusterSpill.ts'

type Drive = { airPower: number; cruise: number; sprint: number }
type Motion = Pick<SuitFrame, 'y' | 'speed' | 'vy' | 'braking' | 'wet'>

// Both renderers trace the same short ray through a closed, nozzle-local
// volume. Flow follows -Y. Drive = seconds, light, load, boost.
// A negative boost selects water instead of combustion on both paths.
export const exhaustLight = /* glsl */ `
  // A camera can enter the jet when a wall pushes the chase view forward.
  // Only integrate the entrance face, or the exit face when already inside.
  bool within = dot(eye.xz,eye.xz)<.83 && eye.y> -1. && eye.y<.22;
  if (front == within) { return vec3(0.); }
  vec3 p = point * vec3(1.,-1.,1.);
  vec3 ray = normalize((point-eye) * vec3(1.,-1.,1.));
  float clock = drive.x;
  float load = drive.z;
  bool immersed = drive.w<0.;
  float boost = max(0.,drive.w);

  // Isotropic distance to the throat, independent of jet length. The core
  // and the annular lip stay round when looking straight up the nozzle.
  vec3 metric = vec3(1.,aspect,1.);
  vec3 view = normalize(ray*metric);
  vec3 h = p*metric;
  float dist = length(h-view*dot(view,h));
  float lip = (dist-.139)*61.;
  float ring = exp(-lip*lip)*smoothstep(.27,.97,-view.y);
  float throat = exp(-dist*dist*270.)*(1.64+.58*load) + ring*(.37+.23*load);
  float bloom = exp(-dist*dist*27.)*.21 + exp(-dist*dist*7.8)*(.037+.017*boost);
  float underwater = step(.5,-drive.w);
  vec3 coreTint = mix(vec3(1.,.88,.67),vec3(.37,.95,1.),underwater);
  vec3 haloTint = mix(vec3(.058,.42,1.),vec3(.035,.68,.87),underwater);
  vec3 nozzle = coreTint*throat*(1.-smoothstep(.08,.98,view.y)) + haloTint*bloom;

  // Intersect the supporting cylinder with the near and far caps. Clamp
  // both denominators so exact side and axial views have finite limits.
  float r2 = max(.000001,dot(ray.xz,ray.xz));
  float closest = -dot(p.xz,ray.xz)/r2;
  vec2 radial = p.xz+ray.xz*closest;
  float reach = sqrt(max(0.,.29-dot(radial,radial))/r2);
  float slope = mix(min(ray.y,-.00001),max(ray.y,.00001),step(0.,ray.y));
  float cap0 = -p.y/slope;
  float cap1 = (1.-p.y)/slope;
  float enter = max(-length(point-eye),max(closest-reach,min(cap0,cap1)));
  float leave = min(closest+reach,max(cap0,cap1));
  if (enter>=leave) { return nozzle; }
  float stride = (leave-enter)/12.;
  float frequency = 3.1+load*3.8;
  float shimmer = .024*sin(clock*18.);
  vec3 glow = vec3(0.);
  for (int i=0; i<12; i++) {
    vec3 q = p+ray*(enter+(float(i)+.5)*stride);
    float v = q.y;
    // The submerged core breaks up into a widening, turbulent column
    // of entrained water as the flow slows.
    if (immersed) {
      float flow = 18.*v - clock*(16.+13.*load);
      vec2 eddy = vec2(sin(flow+q.z*8.),cos(.79*flow-q.x*7.));
      vec2 delta = q.xz+eddy*(.015+.083*v)*v;
      float rWater = length(delta);
      float spread = .105+v*(.23+.046*sin(flow+13.*q.x));
      float film = (rWater/spread-.78)*4.;
      float flecks = .54+.27*sin(82.*delta.x+flow)*cos(54.*delta.y-1.3*flow)
                           +.18*sin(69.*rWater-flow*1.7);
      float froth = (exp(-film*film)*.75+exp(-rWater*rWater/(spread*spread)))*flecks;
      float stem = exp(-rWater*rWater*122.)*exp(-8.*v);
      glow += (vec3(.28,.83,1.)*stem+vec3(.09,.62,.76)*froth*.46)
             *(1.-smoothstep(.1,.81,v));
      continue;
    }
    // Pressure cells stay nearly stationary. The turbulent mixing layer
    // streams through them and starts breaking into filaments downstream.
    float travel = v*(23.+18.*load)-clock*(38.+17.*boost);
    float curl = sin(.81*travel+q.z*6.)+.45*sin(1.76*travel+4.*q.x);
    float roll = cos(.97*travel+q.x*9.)+.35*cos(2.21*travel-7.*q.z);
    vec2 offset = q.xz+v*v*.062*vec2(curl,roll);
    float r = length(offset);
    float fold = sin(31.*offset.x+18.*offset.y-.61*travel)
                *cos(24.*offset.y-16.*offset.x+.85*travel);
    float cell = fract(v*frequency*(1.-.20*v)+shimmer);
    float diamond = 1.-abs(2.*cell-1.);
    float pinch = (1.-diamond)*(1.-diamond);
    float width = (.112+.016*load)*(1.-.51*v);
    float d = r/width;
    float core = d/(.72+.30*diamond);
    float hot = exp(-core*core*1.53)*(.49+.063*load+.54*pinch);
    float edge = (d-.98*diamond-.072*fold)*4.3;
    float shock = exp(-edge*edge)*(.165+.126*load+.025*boost);
    float sheath = r/(.148+.137*v+.028*curl*v);
    float ripples = sin(65.*r-2.6*travel+fold)*sin(55.*(q.z+q.x)+travel);
    float veil = exp(-sheath*sheath*1.37)*max(0.,.43+.22*fold+.13*roll+.21*ripples);
    float strand = (sheath-.94-.27*fold)*4.3;
    float wisp = exp(-strand*strand)*(.067+.044*curl)*smoothstep(.07,.66,v)*smoothstep(-.25,.83,ripples+.41*roll);
    float endFade = 1.-smoothstep(.64,1.,v);
    float cloud = 1.-smoothstep(.33+.15*load,1.,v+.13*curl*v);
    float fade = (1.-smoothstep(.18+.19*load,.93,v+.17*fold*v))*(1.-.47*v);
    glow += endFade*(vec3(.58,.82,1.)*hot*fade +
      vec3(1.,.62,.26)*shock*fade + vec3(.013,.28,1.)*(veil+wisp)*cloud);
  }
  return nozzle+glow*(stride*5.17/sqrt(1.+3.6*ray.y*ray.y));
`

function material(drive: T.Vector4) {
  return new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    forceSinglePass: true,
    side: T.DoubleSide,
    uniforms: { drive: { value: drive } },
    vertexShader: `varying vec3 point;
      varying vec3 eye;
      varying float aspect;
      void main(){
        point=position;
        vec3 x=modelViewMatrix[0].xyz;
        vec3 y=modelViewMatrix[1].xyz;
        vec3 z=modelViewMatrix[2].xyz;
        vec3 c=-modelViewMatrix[3].xyz;
        eye=vec3(dot(c,x)/dot(x,x),dot(c,y)/dot(y,y),dot(c,z)/dot(z,z));
        aspect=length(y)/length(x);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec3 point;
      varying vec3 eye;
      varying float aspect;
      uniform vec4 drive;
      vec3 lightAtNozzle(bool front) { ${exhaustLight} }
      void main(){
        gl_FragColor=vec4(lightAtNozzle(gl_FrontFacing),drive.y);
        #include <colorspace_fragment>
      }`,
  })
}

export function jets(floor: Receiver) {
  const shape = new T.CylinderGeometry(0.92, 0.92, 1.22, 20).translate(0, -0.39, 0)
  const outputs: {
    jet: T.Mesh
    drive: T.Vector4
    phase: number
    palm: boolean
    spill?: ReturnType<typeof groundSpill>
  }[] = []
  return {
    nozzle(joint: T.Object3D, kind: 'boot' | 'palm' = 'boot') {
      const drive = new T.Vector4()
      const jet = new T.Mesh(shape, material(drive))
      const palm = kind === 'palm'
      jet.name = palm ? 'Palm exhaust' : 'Boot exhaust'
      jet.userData.fx = true
      jet.frustumCulled = false
      jet.visible = false
      joint.add(jet)
      outputs.push({
        jet,
        drive,
        phase: outputs.length * 0.613,
        palm,
        spill: palm ? undefined : groundSpill(joint, floor),
      })
    },
    burn(time: number, { airPower, cruise, sprint }: Drive, p: Motion, levels?: readonly number[]) {
      const { smoothstep, clamp } = T.MathUtils
      // Older callers provide one pose for both boots. Explicit per-engine
      // thrust is independent of pilot speed, including braking and coasting.
      const moving = smoothstep(p.speed, 1, 46)
      const climb = smoothstep(p.vy, 0, 41)
      const legacyBoost = p.wet ? 0 : sprint * Math.max(moving, cruise)
      const legacyLoad = Math.max(
        cruise * 0.58,
        moving * 0.35,
        climb * 0.73,
        legacyBoost,
        p.braking ? moving * 0.75 : 0,
      )
      const thin = 1 - Math.exp(-Math.max(0, p.y) / 8500)
      for (let i = 0; i < outputs.length; i++) {
        const { jet, drive, phase, spill, palm } = outputs[i]
        const level = levels ? clamp(levels[i] || 0, 0, palm ? 1.25 : 2.4) : palm ? 0 : airPower
        const load = levels ? level / (palm ? 1.25 : 2.4) : legacyLoad
        const boost = levels ? (p.wet ? 0 : smoothstep(level, 1.35, 2.4)) : legacyBoost
        const width =
          (levels ? (0.29 + 0.145 * load) * (palm ? 0.62 : 1) : 0.36 + 0.055 * load) *
          (1 + 0.32 * thin)
        const length = levels
          ? (0.77 + 0.14 * level) * (palm ? 0.68 : 1)
          : 0.89 + 0.99 * load + boost * 0.85
        jet.visible = level > 0.015
        const t = time + phase
        const pulse = 1 + 0.045 * Math.sin(37 * t) + 0.023 * Math.sin(61 * t)
        const light = levels ? 0.97 * (1 - Math.exp(-1.53 * level)) : level
        drive.set(t, light * pulse * (p.wet ? 0.69 : 1), load, p.wet ? -1 : boost)
        spill?.(jet.visible && !p.wet ? drive.y * (1 + load * 0.55) : 0)
        const reach = p.wet ? 0.93 - 0.12 * load : 1 + 0.16 * thin
        jet.scale.set(width, Math.max(0.001, level * length * pulse * reach), width)
      }
    },
  }
}
