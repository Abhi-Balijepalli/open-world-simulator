import * as T from 'three'
import type { Player } from './world'
import type { damage } from './damage'
import type { localSuit } from './localSuit'
import { coreCharge } from './coreCharge'
import { reactorLight } from './reactorLight'
import type { WeaponCue } from './weaponAudio'

type Actor = ReturnType<ReturnType<typeof localSuit>['active']>

// The reticle identifies the intended point, then a second cast starts at the
// actual breastplate. A wall between the two still intercepts the shot.
export function coreBeam(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  physics: ReturnType<typeof damage>,
  say: (s: string) => void,
  cue?: WeaponCue,
) {
  const state = coreCharge(),
    fx = reactorLight(scene)
  const end = new T.Vector3(),
    dir = new T.Vector3(),
    source = new T.Vector3()
  let impact = false,
    shoulder = 0
  const aim = document.getElementById('aim')!
  const gauge = document.getElementById('coreGauge')!
  const ring = document.getElementById('coreRing')!
  let displayed = -1
  function hud() {
    aim.classList.toggle('braced', shoulder > 0.08)
    const pct = state.charging ? Math.floor(state.amount * 100) : -1
    if (pct === displayed) return
    displayed = pct
    gauge.hidden = ring.hidden = pct < 0
    if (pct < 0) return
    ring.style.setProperty('--power', pct + '%')
    gauge.textContent =
      state.amount === 1 ? 'Full power  ·  Release X' : 'Core beam  ·  ' + pct + '%'
    gauge.classList.toggle('charged', state.amount === 1)
  }
  function reset() {
    state.reset()
    shoulder = 0
    impact = false
    fx.reset()
    fx.inlays(camera)
    hud()
  }
  function prepare(actor: Actor, dt: number, speed: number) {
    const cost = state.advance(dt)
    actor?.overdrive(state.amount, state.blast)
    // Leave a sightline past the helmet while the upper floors drop.
    // Flying away immediately returns the regular chase framing.
    const watching = impact && state.power >= 0.93 && state.age < 3.8 && speed < 12
    const braced = state.locked || watching
    shoulder = T.MathUtils.damp(shoulder, braced ? 1 : 0, braced ? 7 : 4.6, dt)
    hud()
    return cost
  }
  function render(actor: Actor, p: Player, first: boolean, fired: boolean, time: number) {
    fx.inlays(camera, first ? undefined : actor)
    if (!state.charging && state.age > 1.25) {
      fx.reset()
      return
    }
    if (actor) source.copy(actor.emitter)
    else source.set(p.x - 0.24 * Math.sin(p.yaw), p.y + 0.29, p.z + 0.24 * Math.cos(p.yaw))
    if (fired) {
      const target = physics.aim(camera)
      dir.subVectors(target, source).normalize()
      cue?.('core', state.power)
      const msg = physics.breach(source, dir, state.power, end)
      const distance = end.distanceTo(source)
      impact = distance > 0.1 && distance < physics.range - 0.01
      say(msg)
      // Apply a physical impulse after the swept movement step. A stationary
      // pilot can arrest it with the existing flight brake.
      if (!p.grounded) {
        // The powered hover controller catches a full shot after roughly
        // 0.8 m. Keep taps light enough for repeated precision shots.
        const impulse = 2 + 17 * state.power * state.power
        p.vx -= dir.x * impulse
        p.vy -= dir.y * impulse
        p.vz -= dir.z * impulse
        p.speed = Math.hypot(p.vx, p.vy, p.vz)
        p.ax = p.ay = p.az = 0
      }
    }
    fx.render(camera, source, end, state, first, impact, time, actor?.inlays.flare)
  }
  function shake() {
    if (state.age > 0.58) return
    const a = state.power * Math.exp(-state.age * 6)
    camera.rotateX(0.021 * a * Math.cos(44 * state.age))
    camera.rotateZ(0.012 * a * Math.sin(56 * state.age))
    camera.updateMatrixWorld()
  }
  return {
    state,
    end,
    source,
    prepare,
    render,
    shake,
    reset,
    get shoulder() {
      return shoulder
    },
    cancel() {
      state.cancel()
      hud()
    },
  }
}
