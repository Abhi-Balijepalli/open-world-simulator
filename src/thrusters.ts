import * as T from 'three'
import type { SuitFrame } from './suitMotion'
import { groundSpill, type Receiver } from './thrusterSpill.ts'

type Drive = { airPower: number; cruise: number; sprint: number }
type Motion = Pick<SuitFrame, 'y' | 'speed' | 'vy' | 'braking' | 'wet'>

// Both renderers evaluate this in nozzle space. The first quad stretches down
// the thrust axis. The second is the luminous throat, visible even when the
// camera looks straight up the exhaust. Drive = seconds, power, load, boost.
export const exhaustLight = /* glsl */ `
  float clock = drive.x;
  float load = drive.z;
  float boost = drive.w;
  float u = st.x;
  if (st.y > 1.5) {
    float b = st.y - 3.;
    float rr = u*u + b*b;
    float flare = exp(-rr*6.) * (.13 + .11*load) + exp(-rr*38.) * .46;
    float star = exp(-b*b*1600.-u*u*9.) * (.14 + .32*boost);
    float throat = exp(-rr*126.) * (2.2 + load);
    return vec3(1.,.94,.81)*throat + vec3(.085,.46,1.)*flare + vec3(.44,.82,1.)*star;
  }
  float v = st.y;
  // The compression cells stay near the nozzle while the hot gas moves
  // through them. Increase cell spacing and soften their edges downstream.
  float transit = v*(24.+load*12.) - clock*26.;
  float eddy = sin(transit + .8*sin(transit*.57)) + .54*sin(transit*2.4 + u*16.);
  float sheet = sin(transit*2.1 + u*35.) * sin(transit*1.36 - u*24.);
  float r = abs(u + v*v*.041*eddy + .017*v*sheet);
  float cell = fract(v*(3.6+2.8*load)*(1.-.19*v) + .021*sin(clock*18.));
  float diamond = 1. - abs(cell*2.-1.);
  float pinch = 1. - diamond;
  float width = (.088+.009*load)*(1.-v*.55)*(.78+.24*diamond+.09*eddy*v);
  float d = r/width;
  float fade = 1. - smoothstep(.24+.14*load,1.,v+.071*eddy*v);
  float wave = exp(-d*d*1.7) * (.17+pinch*pinch*1.7);
  float hot = exp(-d*d*.9) * max(0.,1.02-v+.17*eddy*v) + wave*(.13+.35*load);
  float shock = (d-.78*diamond);
  float rim = exp(-shock*shock*33.) * load * (.11+.09*boost);
  float shear = r / (.139+.082*v+.039*eddy*v);
  float gas = exp(-shear*shear*1.7) * (.58+.25*sheet+.17*eddy*v);
  float halo = exp(-r*r*8.) * (.13+.065*load);
  // Hot flecks travel at slightly different velocities along diverging rays.
  float lane = u*4./(.135+.46*v);
  float seed = fract(sin(floor(lane)*33.23+1.56)*63.32);
  float x = (fract(lane)-.5)*15.;
  float trail = (v-fract(clock*(1.7+seed*2.3)+seed))*(68.-boost*21.);
  float streak = exp(-x*x-trail*trail) * smoothstep(.16,.33,v) * (.12+.45*boost);
  float veil = smoothstep(0.,.038,v) * (1.-smoothstep(.73,1.,abs(u))) * (1.-smoothstep(.83,1.,v));
  return veil * (vec3(1.,.66,.34)*streak + fade * (
    vec3(.88,.95,1.)*hot + vec3(.47,.82,1.)*rim +
    vec3(.038,.41,1.)*gas + vec3(.043,.23,.77)*halo));
`

// Pack the axial ribbon and round nozzle into one draw per boot. The third
// position coordinate selects the camera-facing disc in both vertex shaders.
function geometry() {
  const shape = new T.BufferGeometry()
  shape.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-1, 0, 0, 1, 0, 0, 1, -1, 0, -1, -1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1],
      3,
    ),
  )
  shape.setAttribute(
    'uv',
    new T.Float32BufferAttribute([-1, 0, 1, 0, 1, 1, -1, 1, -1, 2, 1, 2, 1, 4, -1, 4], 2),
  )
  shape.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
  shape.computeVertexNormals()
  return shape
}

function material(drive: T.Vector4) {
  return new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    forceSinglePass: true,
    side: T.DoubleSide,
    uniforms: { drive: { value: drive } },
    vertexShader: `varying vec2 st;
      void main(){
        st=uv;
        vec3 axis=modelViewMatrix[1].xyz;
        vec3 center=modelViewMatrix[3].xyz;
        vec3 side=cross(axis,-center);
        float radius=length(modelViewMatrix[0].xyz);
        vec3 ribbon=axis*position.y + side/max(length(side),.0001)*position.x*radius;
        vec3 disc=vec3(position.xy*radius,.019);
        gl_Position=projectionMatrix*vec4(center+mix(ribbon,disc,position.z),1.);
      }`,
    fragmentShader: `varying vec2 st;
      uniform vec4 drive;
      vec3 lightAtNozzle() { ${exhaustLight} }
      void main(){ gl_FragColor=vec4(lightAtNozzle(),drive.y); }`,
  })
}

export function jets(floor: Receiver) {
  const shape = geometry()
  const outputs: {
    jet: T.Mesh
    drive: T.Vector4
    phase: number
    spill: ReturnType<typeof groundSpill>
  }[] = []
  return {
    nozzle(joint: T.Object3D) {
      const drive = new T.Vector4()
      const jet = new T.Mesh(shape, material(drive))
      jet.name = 'Boot exhaust'
      jet.userData.fx = true
      jet.frustumCulled = false
      jet.visible = false
      joint.add(jet)
      outputs.push({ jet, drive, phase: outputs.length * 0.613, spill: groundSpill(joint, floor) })
    },
    burn(time: number, { airPower, cruise, sprint }: Drive, p: Motion) {
      const { smoothstep } = T.MathUtils
      const moving = smoothstep(p.speed, 1, 46)
      const climb = smoothstep(p.vy, 0, 41)
      const boost = p.wet ? 0 : sprint * Math.max(moving, cruise)
      const load = Math.max(
        cruise * 0.58,
        moving * 0.35,
        climb * 0.73,
        boost,
        p.braking ? moving * 0.75 : 0,
      )
      // Use the same atmospheric scale height as the flight integrator.
      const thin = 1 - Math.exp(-Math.max(0, p.y) / 8500)
      const width = (0.36 + 0.055 * load) * (1 + 0.32 * thin)
      const length = (0.89 + 0.99 * load + boost * 0.85) * (1 + 0.16 * thin)
      for (const { jet, drive, phase, spill } of outputs) {
        jet.visible = airPower > 0.015
        const t = time + phase
        const pulse = 1 + 0.045 * Math.sin(37 * t) + 0.023 * Math.sin(61 * t)
        drive.set(t, airPower * pulse, load, boost)
        spill(jet.visible && !p.wet ? drive.y * (1 + load * 0.55) : 0)
        jet.scale.set(width, Math.max(0.001, airPower * length * pulse), 1)
      }
    },
  }
}
