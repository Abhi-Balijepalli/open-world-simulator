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
  float underwater = step(.5,-drive.w);
  float lip = (dist-.139)*mix(71.,61.,underwater);
  float ring = exp(-lip*lip)*smoothstep(.27,.97,-view.y);
  float throat = exp(-dist*dist*mix(211.,270.,underwater))*mix(2.47+1.6*load,1.64+.58*load,underwater)
               + ring*mix(.63+.37*load,.37+.23*load,underwater);
  float bloom = exp(-dist*dist*mix(38.,27.,underwater))*mix(.36,.21,underwater)
              + exp(-dist*dist*7.8)*(.037+.017*boost);
  vec3 coreTint = mix(vec3(1.,.757,.435),vec3(.37,.95,1.),underwater);
  vec3 haloTint = mix(vec3(.088,.386,1.),vec3(.035,.68,.87),underwater);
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
  // drive.x is integrated by the engine. Keep the clock terms independent
  // of instantaneous pressure to avoid a phase jump on throttle changes.
  float rollRate = clock*16.3;
  float sheetRate = clock*23.7;
  vec3 glow = vec3(0.);
  for (int i=0; i<12; i++) {
    vec3 q = p+ray*(enter+(float(i)+.5)*stride);
    float v = q.y;
    // The submerged core breaks up into a widening, turbulent column
    // of entrained water as the flow slows.
    if (immersed) {
      float flow = 18.*v - clock*18.5;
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
    // Advect folded sheets along the outside of the core. Their amplitude
    // and radius grow downstream as the exhaust entrains surrounding air.
    float travel = v*(11.+8.*load)-rollRate;
    float braid = v*(19.+12.*load)-sheetRate;
    float curl = sin(travel+q.z*7.)+.42*sin(braid+q.x*11.);
    float roll = cos(.78*travel-q.x*8.)+.37*cos(1.13*braid-q.z*12.);
    vec2 offset = q.xz+v*v*.074*vec2(curl,roll);
    float shear = sin(20.*offset.x+8.*offset.y+travel)*cos(27.*offset.y-11.*offset.x+braid);
    float r = length(offset);
    float width = .115+v*(.185+.055*curl+.089*shear);
    float edge = r/width;
    float fold = sin(78.*r+1.4*travel+2.*shear);
    float ridge = (edge-.96-.16*fold)*4.7;
    float strands = exp(-ridge*ridge)*(.065+.21*smoothstep(-.3,.95,shear+.28*roll));
    float gas = exp(-edge*edge*1.29)*(.182+.085*fold+.077*shear);
    float haze = exp(-r*r*16.)*(.028+.008*boost);
    float breakUp = 1.-smoothstep(.34+.17*load,.98,v*(1.+.14*shear+.091*roll));
    float fade = (1.-smoothstep(.58,1.,v))*breakUp;
    glow += (vec3(.012,.215,1.)*gas + vec3(.011,.379,1.)*strands +
             vec3(.078,.164,.76)*haze)*fade;
  }
  vec3 vapor = glow*(stride*5.17/sqrt(1.+3.6*ray.y*ray.y));
  if (immersed) { return nozzle+vapor; }

  // The hottest part can be narrower than a single integration step.
  // Evaluate it at the ray's closest approach to the jet axis. Widen the
  // shock fronts in end-on views, where adjacent wave cells overlap.
  float station = p.y+ray.y*closest;
  float v = clamp(station,0.,1.);
  float resolved = smoothstep(.19,.79,r2);
  float jitter = .024*sin(clock*8.3-8.*v)+.012*sin(clock*13.9-16.*v);
  float eddy = sin(32.*v+55.*radial.x+31.*radial.y-sheetRate);
  float pressure = v*(2.54+3.48*load)*(1.+.095*v)+.13+jitter+(.018+.095*v)*eddy;
  float triangle = 1.-abs(2.*fract(pressure)-1.);
  float side = smoothstep(.08,.64,dot(view.xz,view.xz));
  float contrast = resolved*(.71+.19*side)*(1.-smoothstep(.34,.84,v));
  float diamond = mix(.48,smoothstep(-.065,1.065,triangle),contrast);
  vec2 drift = vec2(sin(14.*v-rollRate),cos(23.*v-sheetRate));
  float radius = length(radial+drift*v*(.009+.061*v));
  float d = radius/((.092+.017*load)*(1.-.44*v+.14*v*eddy));
  float core = d/(.47+.53*diamond);
  float wall = (d-.29-.73*diamond)*(2.5+1.45*resolved);
  float shock = exp(-wall*wall)*(.138+.143*load)*(.86+.17*eddy);
  float hot = exp(-core*core*1.34)*(.145+.61*diamond+.125*load);
  float mixing = smoothstep(.05,.63,v+.12*drift.x*v+.16*(1.-diamond));
  float edgeFade = smoothstep(-.045,.005,station)*(1.-smoothstep(.21+.21*load,.87,v+.1*v*eddy));
  vec3 temperature = mix(vec3(1.89,1.2,.58),vec3(.14,.58,1.4),mixing);
  vec3 structure = temperature*hot + vec3(.21,.73,1.5)*shock;
  return nozzle+vapor+structure*edgeFade*(.29+.71*resolved);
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
        // WebGL blends after display conversion. Leave headroom where the
        // two hot jets overlap at boost. Keep the water exposure unchanged.
        float gain=drive.w<0.?1.:mix(.76,.4,smoothstep(.38,.89,drive.z));
        gl_FragColor=vec4(lightAtNozzle(gl_FrontFacing)*gain,drive.y);
        #include <colorspace_fragment>
      }`,
  })
}

export function jets(floor: Receiver) {
  const shape = new T.CylinderGeometry(0.92, 0.92, 1.22, 20).translate(0, -0.39, 0)
  let lastTime = NaN
  const outputs: {
    jet: T.Mesh
    drive: T.Vector4
    phase: number
    clock: number
    pressure: number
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
        clock: 0,
        pressure: 0,
        palm,
        spill: palm ? undefined : groundSpill(joint, floor),
      })
    },
    burn(time: number, { airPower, cruise, sprint }: Drive, p: Motion, levels?: readonly number[]) {
      const { smoothstep, clamp } = T.MathUtils
      const dt = time - lastTime
      const continuous = dt >= 0 && dt <= 0.15
      lastTime = time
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
        const output = outputs[i]
        const { jet, drive, phase, spill, palm } = output
        const level = levels ? clamp(levels[i] || 0, 0, palm ? 1.25 : 2.4) : palm ? 0 : airPower
        const load = levels ? level / (palm ? 1.25 : 2.4) : legacyLoad
        const boost = levels ? (p.wet ? 0 : smoothstep(level, 1.35, 2.4)) : legacyBoost
        // Integrate flow instead of rescaling absolute time with throttle.
        // The pressure front reaches the lip ahead of the expanding plume.
        if (continuous) {
          output.clock += dt * (0.76 + 0.45 * load + 0.11 * boost)
          output.pressure += (load - output.pressure) * (1 - Math.exp(-dt * (palm ? 10 : 7)))
        } else {
          output.clock = time + phase
          output.pressure = load
        }
        const flare = p.wet || !levels ? 0 : clamp((load - output.pressure) * 1.8, 0, 1)
        const t = output.clock
        const pulse = 1 + 0.035 * Math.sin(28 * t + Math.sin(8 * t)) + 0.022 * Math.sin(49 * t)
        const width =
          (levels ? (0.29 + 0.145 * load) * (palm ? 0.69 : 1) : 0.36 + 0.055 * load) *
          (1 + 0.32 * thin + 0.11 * flare)
        const length = levels
          ? palm
            ? 0.93 + 0.16 * load
            : 0.86 + 0.12 * level
          : 0.89 + 0.99 * load + boost * 0.85
        jet.visible = level > 0.015
        const light = levels ? 0.97 * (1 - Math.exp(-(palm ? 2.35 : 1.53) * level)) : level
        drive.set(t, light * pulse * (p.wet ? 0.69 : 1 + flare * 0.32), load, p.wet ? -1 : boost)
        spill?.(jet.visible && !p.wet ? drive.y * (1 + load * 0.55) : 0)
        const reach = p.wet ? 0.93 - 0.12 * load : 1 + 0.16 * thin + 0.25 * flare
        jet.scale.set(width, Math.max(0.001, level * length * pulse * reach), width)
      }
    },
  }
}
