import * as T from 'three'
import { inReach, punches, type PunchTarget, type Swing } from './punch'
import { pedestrianTargets, strikePedestrian, trafficCameraDistance } from './urbanTraffic'
import type { damage } from './damage'
import type { streetParticles } from './streetParticles'
import type { Player } from './world'

export function closeCombat(
  physics: ReturnType<typeof damage>,
  dust: ReturnType<typeof streetParticles>,
  say: (message: string, location?: boolean) => void,
) {
  const combo = punches()
  const cue = document.getElementById('melee')!
  const label = cue.querySelector('span')!
  const origin = new T.Vector3(),
    end = new T.Vector3()
  let remaining = 0,
    hits = 0,
    caption = ''
  function clear(p: Player, target: PunchTarget) {
    origin.set(p.x, p.y + 0.37, p.z)
    end.set(target.x, target.y + target.height * 0.72, target.z)
    const reach = origin.distanceTo(end) - 0.03
    return (
      physics.cameraDistance(origin, end) >= reach && trafficCameraDistance(origin, end) >= reach
    )
  }
  function impact(p: Player, swing: Swing) {
    const target = inReach(p, pedestrianTargets(), clear)
    const dx = -Math.sin(p.yaw),
      dz = Math.cos(p.yaw)
    if (target) {
      if (!strikePedestrian(target, dx, dz, swing.power)) return false
      const heavy = swing.power > 1.4
      dust.emit(
        heavy ? 'impact' : 'foot',
        target.x,
        target.y,
        target.z,
        dx * 3,
        dz * 3,
        heavy ? 0.36 : 0.72,
      )
      caption = heavy ? 'Heavy hit' : swing.left ? 'Cross' : 'Jab'
    } else {
      // The short cast starts at the shoulder, never at the chase camera.
      // A pedestrian behind a door or a car cannot be struck through it.
      origin.set(p.x, p.y + 0.45, p.z)
      end.set(dx * Math.cos(p.pitch), Math.sin(p.pitch), dz * Math.cos(p.pitch))
      const result = physics.punch(origin, end, swing.power)
      if (!result) return false
      say(result, true)
      caption = 'Impact'
    }
    hits = combo.streak + 1
    remaining = 0.6
    return true
  }
  function tick(p: Player, dt: number, held: boolean, enabled: boolean) {
    remaining -= dt
    if (!enabled || p.y < 0 || p.speed > 16) {
      reset()
      return
    }
    combo.step(dt, held, (s) => impact(p, s))
    const target = inReach(p, pedestrianTargets(), clear, true)
    const showing = remaining > 0
    cue.hidden = !target && !showing
    if (!cue.hidden) {
      const text = showing ? caption : 'Hold to punch'
      if (label.textContent !== text) {
        label.textContent = text
        cue.classList.toggle('connected', showing)
      }
      const count = String(showing ? hits : 0)
      if (cue.dataset.hits !== count) cue.dataset.hits = count
    }
    return target
  }
  function reset() {
    combo.reset()
    remaining = 0
    if (!cue.hidden) cue.hidden = true
  }
  return { combo, tick, reset }
}
