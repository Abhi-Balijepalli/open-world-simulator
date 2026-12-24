import * as T from 'three'
import { weathering } from './armor-finish'
import { attachEngines } from './pipeline'
import { Joint, carbon, finishMaterial, glass, light, titanium } from './armor-mesh'
import { body, helmet, gauntlet, hand, leg, shoulder, wing } from './armor-model'

type Motion = {
  x: number
  y: number
  z: number
  speed: number
  grounded?: boolean
  strafe?: number
  forward?: number
  wet?: boolean
  rain?: number
  freefall?: boolean
  pitch?: number
  yaw?: number
  vx?: number
  vy?: number
  vz?: number
  braking?: boolean
  wear?: number
  open?: boolean
  crouch?: boolean
}

function instrument(wrist: Joint) {
  const face = document.createElement('canvas')
  face.width = 512
  face.height = 384
  const c = face.getContext('2d')!
  const tex = new T.CanvasTexture(face)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const band = new Joint(wrist, 0, -130, 115)
  band.name = 'WristComputer'
  band.rotation.x = -0.41
  band.panel(carbon, 0, 0, 0, 177, 143, 25, 11)
  for (const s of [-1, 1]) band.panel(titanium, s * 84, 0, 7, 7, 113, 14, 3)
  const lcd = new T.Mesh(
    new T.PlaneGeometry(0.151, 0.113),
    new T.MeshBasicMaterial({ map: tex, toneMapped: false }),
  )
  lcd.position.z = 0.014
  lcd.rotation.z = Math.PI
  band.add(lcd)
  let last = ''
  return (tool: number, charge: number) => {
    const n = Math.floor(charge)
    const key = tool + '-' + n
    if (last === key) return
    last = key
    c.fillStyle = '#06181d'
    c.fillRect(0, 0, 512, 384)
    c.fillStyle = ['#8affed', '#ffc97a', '#a6d4ff'][tool]
    c.font = 'bold 64px monospace'
    c.fillText(['PULSE', 'IMPACT', 'SCAN'][tool], 34, 72)
    c.fillText('0' + (tool + 1), 393, 72)
    c.fillRect(34, 94, 435, 4)
    c.font = 'bold 159px monospace'
    c.fillText(n + '%', 34, 251)
    for (let i = 0; i < 20; i++) {
      c.globalAlpha = i * 5 < n ? 1 : 0.12
      c.fillRect(i * 22 + 34, 287, 16, 55)
    }
    c.globalAlpha = 1
    tex.needsUpdate = true
  }
}

// The emitter retracts inside the arm unit after use.
function emitter(cuff: Joint, side: string) {
  const mount = new Joint(cuff, 0, -171, 121)
  mount.name = 'Pod' + side
  mount.hub(carbon, 0, 0, 0, 37, 192, 'y')
  mount.hub(titanium, 0, -80, 0, 41, 38, 'y')
  mount.hub(glass, 0, -102, 0, 34, 12, 'y')
  mount.hub(light, 0, -106, 0, 27, 11, 'y')
  mount.hub(glass, 0, -110, 0, 19, 7, 'y')
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    mount.panel(titanium, Math.sin(a) * 36, -16, Math.cos(a) * 36, 11, 98, 10, 3, 0, 0, a)
  }
  return mount
}

export function jets() {
  const power = { value: 1 },
    time = { value: 0 }
  const mat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { power, time },
    vertexShader: `varying vec2 st;
      void main(){st=uv;
        // Cylindrical billboarding preserves the local nozzle axis.
        vec3 axis=normalize(mat3(modelViewMatrix)*vec3(0.,1.,0.));
        vec3 center=modelViewMatrix[3].xyz;
        vec3 across=cross(axis,normalize(-center));
        across=length(across)>.001 ? normalize(across) : vec3(1.,0.,0.);
        vec3 point=center + across*position.x*length(modelViewMatrix[0].xyz)
                          + axis*position.y*length(modelViewMatrix[1].xyz);
        gl_Position=projectionMatrix*vec4(point,1.);
      }`,
    side: T.DoubleSide,
    fragmentShader: `varying vec2 st;
      uniform float power, time;
      void main(){
        float v = 1.-st.y;
        float u = abs(2.*st.x-1.+.019*sin(v*23.-time*31.)*v);
        float shock = .76+.24*sin(v*30.-time*16.);
        float halo = exp(-u*u*4.)*pow(1.-v,3.);
        float plume = exp(-u*u*(29.+29.*v))*(1.-v);
        float core = exp(-u*u*94.)*pow(1.-v,2.)*shock;
        gl_FragColor = vec4(halo*vec3(.04,.35,.9)+plume*vec3(.23,.76,1.)+core*vec3(1.7,1.7,1.6),power*min(1.,halo*5.+plume*7.));
      }`,
  })
  const shape = new T.PlaneGeometry()
  const outputs: { jet: T.Mesh; y: number; length: number }[] = []
  return {
    nozzle(joint: T.Object3D, y: number, length: number, w: number) {
      const jet = new T.Mesh(shape, mat)
      jet.scale.x = w
      jet.userData.fx = true
      jet.visible = false
      joint.add(jet)
      outputs.push({ jet, y, length })
    },
    burn(t: number, lift: number, thrust: number) {
      power.value = lift
      time.value = t
      for (const { jet, y, length } of outputs) {
        jet.visible = lift > 0.015
        if (!jet.visible) continue
        jet.scale.y = lift * length * (0.95 + 0.055 * Math.sin(t * 47) + thrust * 1.39)
        jet.position.y = y - jet.scale.y * 0.5
      }
    },
  }
}

const { damp, clamp, smoothstep } = T.MathUtils
export function armor(camera: T.Camera) {
  const finish = finishMaterial()
  const surface = weathering(finish)
  const rig = new T.Group()
  const hull = new Joint(rig)
  const torso = body(hull)
  const { head, visor } = helmet(torso)
  const hands = new Joint(camera)
  const exhaust = jets()
  rig.name = 'Kestrel'
  hull.name = 'Pelvis'
  hands.name = 'HelmetArms'
  camera.parent?.add(rig)
  let drawInstrument: ReturnType<typeof instrument>
  const limbs = [-1, 1].map((s) => {
    const fin = wing(torso, s)
    const gimbal = new Joint(fin, 0, -21, 75)
    gimbal.name = s < 0 ? 'GimbalL' : 'GimbalR'
    gimbal.hub(carbon, 0, -9, 0, 42, 36, 'y')
    gimbal.hub(titanium, 0, -22, 0, 43, 12, 'y')
    const spool = attachEngines(gimbal, [[0, -0.055, 0]])
    const arm = shoulder(torso, s)
    const elbow = gauntlet(arm, s, true)
    const pod = emitter(elbow, s < 0 ? 'L' : 'R')
    const wrist = hand(elbow, s)
    const legs = leg(hull, s)
    const sleeve = gauntlet(hands, s, false)
    const forehand = hand(sleeve, -s)
    const barrel = s > 0 ? emitter(sleeve, 'R') : undefined
    if (s < 0) drawInstrument = instrument(sleeve)
    exhaust.nozzle(legs.ankle, -0.135, 0.79, 0.39)
    exhaust.nozzle(gimbal, -0.091, 0.47, 0.26)
    return { s, fin, spool, gimbal, arm, elbow, pod, wrist, ...legs, sleeve, forehand, barrel }
  })
  for (const group of [rig, hands])
    group.traverse((o) => {
      if (o instanceof Joint) o.bake(finish)
    })
  let last = 0,
    bank = 0,
    heading = 0,
    boosting = 0,
    cruise = 0,
    ground = 0,
    gait = 0,
    walk = 0,
    aim = 0,
    brake = 0,
    openness = 0,
    crouch = 0,
    landing = 0,
    falling = 0,
    previousVy = 0
  const position = new T.Vector3()
  const step = (
    t: number,
    first: boolean,
    boost: boolean,
    tool: number,
    shot: number,
    charge = 100,
    motion?: Motion,
  ) => {
    const dt = clamp(t - last, 0, 0.1)
    const yaw = motion?.yaw ?? Math.PI - camera.rotation.y
    const pitch = motion?.pitch ?? camera.rotation.x
    const speed = motion?.speed ?? (boost ? 300 : 0)
    const turn = last ? Math.sin(yaw - heading) / Math.max(0.001, dt) : 0
    heading = yaw
    last = t
    rig.visible = !first
    hands.visible = first
    if (motion) rig.position.set(motion.x, motion.y, motion.z)
    else rig.position.copy(camera.localToWorld(position.set(0, -0.87, -4.6)))
    if (motion?.grounded && previousVy < -2) landing = Math.min(1, -previousVy / 34)
    previousVy = motion?.vy ?? 0
    landing = damp(landing, 0, 6, dt)
    ground = damp(ground, motion?.grounded ? 1 : 0, 18, dt)
    crouch = damp(crouch, motion?.crouch ? 1 : 0, 12, dt)
    boosting = damp(boosting, boost && speed > 0 ? 1 : 0, 5, dt)
    walk = damp(walk, ground * smoothstep(speed, 0, 1.1), 14, dt)
    gait += Math.min(speed * 4.3, 17) * dt * walk
    const forward = motion?.forward ?? 1
    const run = smoothstep(speed, 2.4, 7)
    const strafe = motion?.strafe ?? 0
    const airborne = 1 - ground
    falling = damp(
      falling,
      motion?.freefall && !motion.wet && !motion.grounded && !motion.braking ? 1 : 0,
      9,
      dt,
    )
    const lift = airborne * (1 - falling)
    cruise = damp(cruise, smoothstep(speed, 3, 75) * Math.max(0, forward) * lift, 6, dt)
    brake = damp(brake, motion?.braking ? 1 : 0, 10, dt)
    bank = damp(bank, clamp(-turn * 0.23 - strafe * 0.35, -0.84, 0.84) * airborne, 7, dt)
    aim = shot > 0 ? damp(aim, 1, 38, dt) : damp(aim, 0, 5, dt)
    openness = damp(openness, motion?.open && !motion.wet ? 1 : 0, 10, dt)
    const lean =
      cruise * (0.93 + boosting * 0.26) - brake * 0.58 + walk * 0.17 * run + falling * 0.96
    const sink = Math.min(1, landing + crouch) * ground
    const breath = Math.sin(t * 2.13)
    hull.position.y =
      airborne * breath * 0.022 - walk * (0.04 + 0.024 * Math.cos(2 * gait)) - sink * 0.225
    rig.rotation.set(pitch * cruise - lean, Math.PI - yaw, bank, 'YXZ')
    torso.rotation.set(
      -sink * 0.33 + breath * 0.011,
      walk * 0.14 * Math.sin(gait) - bank * 0.16,
      bank * 0.11,
    )
    head.rotation.set(
      pitch * (1 - cruise) * 0.77 + lean * 0.76 + sink * 0.25,
      -torso.rotation.y - bank * 0.43,
      -bank * 0.33,
    )
    visor.rotation.x = openness * 1.42
    visor.position.z = 0.005 - 0.015 * openness
    surface(motion?.wear ?? 1, !!motion?.wet, motion?.rain, dt)
    finish.emissive.set([0x63eaff, 0xff9146, 0x77b0ff][tool])
    if (first) drawInstrument(tool, charge)
    hands.position.set(0, breath * 0.006 + walk * Math.sin(gait * 2) * 0.012, shot * 0.024)
    for (const {
      s,
      fin,
      spool,
      gimbal,
      arm,
      elbow,
      pod,
      wrist,
      hip,
      knee,
      ankle,
      sleeve,
      forehand,
      barrel,
    } of limbs) {
      const recoil = s > 0 ? aim : 0
      const drift = Math.sin(t * 1.54 + s) * 0.047
      const stride = Math.sin(gait) * walk * s * (forward < 0 ? -1 : 1)
      const swing = Math.max(0, Math.cos(gait) * s) * walk
      fin.rotation.set(
        0.035 + cruise * 0.35 + brake * 0.75,
        0,
        -s * (0.415 + cruise * 0.46 + brake * 0.48 + bank * s * 0.25),
      )
      gimbal.rotation.set(-0.13 - cruise * 0.24, 0, -fin.rotation.z + s * 0.12, 'ZXY')
      spool(lift * (0.42 + 0.58 * boosting), t)
      arm.rotation.set(
        -0.14 +
          drift -
          recoil * (-1.39 - lean + pitch) +
          cruise * 0.08 -
          stride * (0.4 + run * 0.22),
        s * (0.08 + 0.31 * cruise),
        s * (0.16 + airborne * 0.18 + drift + brake * 0.56 + cruise * 0.09 + falling * 0.78),
      )
      elbow.rotation.x = 0.19 + drift + walk * (0.27 + run * 0.4)
      pod.position.z = 0.065 + recoil * 0.06
      pod.position.y = -0.14 - recoil * 0.075
      wrist.palm.rotation.x = -airborne * 0.67 * (1 - cruise) * (1 - recoil)
      hip.rotation.set(
        0.078 +
          airborne * (0.08 + s * 0.125 + drift) +
          stride * (0.39 + run * 0.35) +
          sink * 0.78 +
          swing * 0.29,
        -s * 0.08,
        s * (0.042 + airborne * 0.088 - cruise * 0.082),
      )
      knee.rotation.x =
        -0.16 -
        airborne * (0.18 + s * 0.095 - drift) -
        sink * 1.36 -
        swing * (0.61 + run * 0.6) -
        falling * 0.61 +
        cruise * 0.21
      ankle.rotation.x =
        ground * (-hip.rotation.x - knee.rotation.x) + airborne * (0.078 + 0.16 * cruise)
      const reach = camera instanceof T.PerspectiveCamera ? clamp(camera.aspect / 1.42, 0.61, 1) : 1
      sleeve.position.set(
        s * (s > 0 ? 0.387 : 0.338) * reach,
        s > 0 ? -0.406 : -0.378,
        s > 0 ? -0.59 : -0.607,
      )
      sleeve.rotation.set(
        Math.PI / 2 + 0.107 + (s > 0 ? 0.12 * shot : 0),
        s * 0.295,
        s < 0 ? -0.17 : 0.16,
        'YXZ',
      )
      sleeve.rotateY(Math.PI)
      if (barrel) barrel.position.y = -0.17 - recoil * 0.081
      for (const glove of [wrist, forehand]) {
        const grip =
          glove === wrist
            ? 0.82 - 0.67 * airborne * (1 - cruise) - recoil * 0.39
            : 0.91 - recoil * 0.24
        glove.thumb.rotation.x = 0.12 + 0.34 * grip
        glove.fingers.forEach(({ finger, tip }, j) => {
          finger.rotation.x = 0.12 + 0.85 * grip + j * 0.041
          tip.rotation.x = 0.33 + grip * 0.8
        })
      }
    }
    exhaust.burn(t, lift * (motion?.wet ? 0.48 : 1), boosting)
  }
  return Object.assign(step, { model: rig })
}
