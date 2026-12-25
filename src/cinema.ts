import type { PerspectiveCamera } from 'three'
import { playGreeting } from './audioSession'
import { approach, duration, openingCamera } from './openingFlight'
import { spawn, type Player } from './world'

export function cinema(camera: PerspectiveCamera, player: Player) {
  const root = document.getElementById('cinema')!
  const text = document.getElementById('greeting')!
  const status = document.getElementById('preflight')!
  const shot = openingCamera(camera)
  const hud = document.getElementById('hud')!
  let active = false
  let elapsed = 0
  let linked = false
  let cancel: undefined | (() => void)

  function begin() {
    active = true
    elapsed = 0
    cancel = undefined
    linked =
      !!document.querySelector('meta[name=local-greeting]') &&
      !new URLSearchParams(location.search).has('manual')
    hud.classList.add('opening')
    root.hidden = false
    text.textContent = ''
    status.hidden = true
    approach(player, 0)
  }
  function end() {
    if (!active) return
    active = false
    cancel?.()
    root.hidden = true
    hud.classList.remove('opening')
    camera.fov = 57
    camera.updateProjectionMatrix()
    Object.assign(player, spawn())
  }
  function advance(dt: number) {
    if (!active) return
    if (!cancel)
      cancel = playGreeting((local) => {
        linked = local
      })
    elapsed += dt
    if (elapsed >= duration) return end()
    approach(player, elapsed)
    const line = linked ? 'Welcome home, sir.' : 'Welcome, sir. Your suit is in good condition.'
    const caption = elapsed > 0.87 && elapsed < (linked ? 2.42 : 4.58) ? line : ''
    if (text.textContent !== caption) text.textContent = caption
    status.hidden = elapsed < 2.48 || elapsed > 6.8
  }
  document.getElementById('skipIntro')!.onclick = end
  return {
    begin,
    advance,
    end,
    get active() {
      return active
    },
    get seconds() {
      return elapsed
    },
    frame(pilot: boolean) {
      if (active) shot(elapsed, player, pilot)
    },
  }
}
