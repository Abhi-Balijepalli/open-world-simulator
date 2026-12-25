import * as T from 'three'
import type { Player } from './world.ts'
import { flightBalance } from './flightBalance.ts'
import { punchPose, type Punch, type Grip } from './punchPose.ts'

export type SuitFrame = Player & {
  forward: number
  strafe: number
  boost: boolean
  braking: boolean
  crouch: boolean
  freefall: boolean
  wet: boolean
  hit: boolean
  punch?: Punch
  grip?: Grip
}

const { damp, smoothstep, clamp } = T.MathUtils
const loops = ['Idle', 'Walk', 'Run', 'Hover', 'Fly', 'Boost'] as const
type Loop = (typeof loops)[number]
const essential = ['Idle', 'Hover', 'Fly']
// Clip names are the interface to a local pack. Essential poses are required,
// and optional states fall back to neighboring poses on a reduced rig.
export function flightMixer(model: T.Object3D, clips: T.AnimationClip[]) {
  const bank = new Map(clips.map((c) => [c.name, c]))
  for (const name of essential) if (!bank.has(name)) throw new Error('Missing pose ' + name)
  const mixer = new T.AnimationMixer(model)
  const balance = flightBalance(model)
  const strike = punchPose(model)
  const actions = new Map<string, T.AnimationAction>()
  for (const clip of clips) {
    let source = clip
    if (clip.name === 'Fire_L' || clip.name === 'Fire_R' || clip.name === 'DualFire') {
      // Apply recoil relative to the clip's relaxed first frame. Retain the
      // active flight or walking pose on the legs and hips.
      source = T.AnimationUtils.makeClipAdditive(clip.clone(), 0, clip)
      source.tracks = source.tracks.filter((t) =>
        /^(Chest|Spine|Head|Neck|Clavicle|Shoulder|UpperArm|Forearm|Hand|Palm|Thumb|Index|Middle|Ring|Pinky)/.test(
          t.name,
        ),
      )
    }
    const a = mixer.clipAction(source)
    a.clampWhenFinished = true
    if (loops.some((n) => n === clip.name)) a.play().setEffectiveWeight(0)
    else a.setLoop(T.LoopOnce, 1)
    actions.set(clip.name, a)
  }
  let initialized = false,
    lastGround = false,
    lastBrake = false,
    lastVy = 0,
    yaw = 0,
    bankAngle = 0
  let cruise = 0,
    sprint = 0,
    ground = 0,
    walk = 0,
    run = 0,
    airPower = 0,
    crouch = 0,
    lockout = 0
  let state = '',
    eventStart = 0,
    event: T.AnimationAction | undefined,
    fire: T.AnimationAction | undefined
  const low = bank.get('HardLand')
  const kneel = low ? mixer.clipAction(low.clone()).play().setEffectiveWeight(0) : undefined
  if (kneel && low) {
    kneel.paused = true
    kneel.time = low.duration * 0.435
  }
  function cue(name: string) {
    const next = actions.get(name)
    if (!next) return
    event?.stop()
    event = next.reset().play().setEffectiveWeight(0)
    // The full clips contain pre-lift anticipation and the last part of the
    // airborne descent. Physics has already left or touched the surface.
    const lead = Math.max(0, event.getClip().duration - 0.45)
    eventStart = 0
    if (name === 'Takeoff') event.time = eventStart = Math.min(0.25, lead)
    else if (name === 'Land' || name === 'HardLand') event.time = Math.min(0.19, lead)
  }
  function shoot(left: boolean) {
    const next = actions.get('DualFire') ?? actions.get(left ? 'Fire_L' : 'Fire_R')
    if (!next) return
    fire?.stop()
    fire = next.reset().play().setEffectiveWeight(1)
    // The paired release is authored at frame 9 at 30 Hz. Match the
    // supplied demo's 224 ms lead and keep the unmodified preview speed.
    if (next.getClip().name === 'DualFire') fire.setEffectiveTimeScale(0.3 / 0.224)
  }
  // Preview the authored clip unmodified, including any newly exported
  // action with an unknown name. Keep the live mixer bindings separate.
  const samples = new Map<string, T.AnimationAction>()
  let preview: T.AnimationAction | undefined
  function play(name: string) {
    reset()
    const clip = bank.get(name)
    if (!clip) return
    for (const a of actions.values()) a.setEffectiveWeight(0)
    kneel?.setEffectiveWeight(0)
    if (!samples.has(name)) samples.set(name, mixer.clipAction(clip.clone()))
    preview = samples.get(name)!.reset().setEffectiveWeight(1).play()
  }
  function reset() {
    strike.restore()
    balance.reset()
    preview?.stop()
    preview = undefined
    initialized = false
    event?.stop()
    fire?.stop()
    event = fire = undefined
    bankAngle = lockout = 0
  }
  function tick(dt: number, p: SuitFrame, brace = 0) {
    // Overdrive and palm aim restore their overlays first. Remove only
    // our own inertial offsets before Three samples the next pose.
    strike.restore()
    balance.restore()
    if (preview) {
      state = preview.getClip().name
      mixer.update(dt)
      const flying = /Fly|Boost|Breakthrough/i.test(state)
      return {
        pitch: 0,
        roll: 0,
        yawOffset: 0,
        cruise: Number(flying),
        airPower: Number(flying || state === 'Hover'),
        sprint: Number(state === 'Boost'),
      }
    }
    const grounded = p.grounded
    const fwd = p.vz * Math.cos(p.yaw) - p.vx * Math.sin(p.yaw)
    const fast = Math.max(0, fwd * Math.cos(p.pitch) + p.vy * Math.sin(p.pitch))
    const speed = p.speed
    lockout = Math.max(0, lockout - dt)
    if (initialized) {
      if (grounded && !lastGround && lastVy < -0.35) cue(lastVy < -18 ? 'HardLand' : 'Land')
      else if (!grounded && lastGround && p.vy > 0.4) cue('Takeoff')
      else if (p.hit && !lockout) {
        cue(
          grounded
            ? 'Knockdown'
            : speed > 35
              ? 'Breakthrough'
              : cruise > 0.38
                ? 'Crash'
                : bankAngle > 0
                  ? 'Hit_L'
                  : 'Hit_R',
        )
        lockout = 0.7
      } else if (p.braking && !lastBrake && cruise > 0.28) cue('AirBrake')
    }
    const decay = initialized ? dt : 4
    const turn = initialized ? Math.sin(p.yaw - yaw) / Math.max(0.001, dt) : 0
    lastGround = grounded
    lastBrake = p.braking
    lastVy = p.vy
    yaw = p.yaw
    initialized = true
    // Match move(): braking and water entry both restore propulsion even
    // while G stays held. A straight plunge or ascent keeps the boots down.
    const falling = p.freefall && !grounded && !p.wet && !p.braking
    const swimming = p.wet && Math.max(Math.hypot(p.vx, p.vz), fast) > 5
    const target = falling || swimming ? 1 : smoothstep(fast, 7, 58)
    // Keep the prone clip underneath the matching first AirBrake frames.
    // Dropping it early would tuck both legs, then extend them again.
    const enteringBrake =
      !grounded && !brace && event?.getClip().name === 'AirBrake' && event.time < 0.085
    cruise = damp(
      cruise,
      enteringBrake ? cruise : grounded || p.braking ? 0 : target * (1 - brace),
      grounded || p.braking || brace ? 14 : 7.5,
      decay,
    )
    sprint = damp(sprint, p.boost && !falling && !p.braking ? 1 : 0, 9, decay)
    ground = damp(ground, grounded ? 1 : 0, 18, decay)
    walk = damp(walk, smoothstep(speed, 0.1, 1.2), 18, decay)
    run = damp(run, smoothstep(speed, 2.9, 6), 11, decay)
    crouch = damp(crouch, p.crouch && grounded && kneel ? 1 : 0, 12, decay)
    airPower = damp(airPower, grounded || falling ? 0 : p.wet ? 0.47 : 1, 16, decay)
    const weights: Record<Loop, number> = {
      Idle: ground * (1 - walk),
      Walk: ground * walk * (1 - run),
      Run: ground * walk * run,
      Hover: (1 - ground) * (1 - cruise),
      Fly: (1 - ground) * cruise * (1 - sprint),
      Boost: (1 - ground) * cruise * sprint,
    }
    if (!actions.has('Boost')) weights.Fly += weights.Boost
    if (!actions.has('Run')) weights.Walk += weights.Run
    if (!actions.has('Walk')) weights.Idle += weights.Walk
    let mix = 0
    let brake: number | undefined
    if (event) {
      const c = event.getClip()
      const remaining = c.duration - event.time
      if (remaining <= 0.001) {
        event.stop()
        event = undefined
        if (c.name === 'Knockdown' && grounded) cue('GetUp')
      } else {
        mix = smoothstep(event.time - eventStart + dt, 0, 0.085) * smoothstep(remaining, 0, 0.17)
        if (c.name === 'AirBrake') brake = mix * smoothstep(remaining / c.duration, 0.15, 0.43)
        event.setEffectiveWeight(mix)
      }
    }
    if (p.punch && fire) {
      fire.stop()
      fire = undefined
    }
    if (fire) {
      const remaining = fire.getClip().duration - fire.time
      if (remaining < 0.001) {
        fire.stop()
        fire = undefined
      } else fire.setEffectiveWeight(smoothstep(remaining, 0, 0.11))
    }
    const knee = crouch * (1 - mix)
    kneel?.setEffectiveWeight(knee)
    let strongest = -1
    for (const name of loops) {
      const action = actions.get(name)
      if (!action) continue
      const weight = weights[name] * (1 - mix - knee)
      action.setEffectiveWeight(weight)
      if (weight > strongest) {
        strongest = weight
        state = name
      }
      if (name === 'Walk' || name === 'Run') {
        const rate = clamp(speed / (name === 'Walk' ? 2.3 : 6.6), 0.53, 1.36)
        action.setEffectiveTimeScale(p.forward < 0 ? -rate : rate)
      }
    }
    if (knee > strongest) state = 'Crouch'
    if (event && mix > strongest) state = event.getClip().name
    if (fire) state = fire.getClip().name
    mixer.update(dt)
    const attitude = balance.apply(p, dt, decay, {
      cruise,
      ground,
      brace,
      event: mix,
      brake,
      falling,
      firing: !!fire,
      turn,
    })
    bankAngle = attitude.roll
    if (p.punch) {
      strike.apply(p.punch, p.pitch, cruise)
      state = p.punch.left ? 'Punch_L' : 'Punch_R'
    } else if (p.grip && grounded) strike.hold(p.grip)
    return { ...attitude, cruise, airPower, sprint }
  }
  return {
    tick,
    shoot,
    reset,
    play,
    get previewing() {
      return !!preview
    },
    get state() {
      return state
    },
    dispose() {
      strike.restore()
      balance.reset()
      mixer.stopAllAction()
      mixer.uncacheRoot(model)
    },
  }
}
