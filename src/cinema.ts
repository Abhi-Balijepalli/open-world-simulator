import type { PerspectiveCamera } from 'three'
import {
  fadeOpeningClip,
  localMedia,
  openingTime,
  playGreeting,
  startOpeningClip,
  stopOpeningClip,
  useOpeningClip,
} from './audioSession'
import { hideFilm, showFilm } from './approachFilm'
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
  let sceneDialogue = false
  let cancel: undefined | (() => void)

  function begin(replay = false) {
    if (replay) {
      startOpeningClip()
      if (localMedia('score') && useOpeningClip()) showFilm()
    }
    active = true
    elapsed = 0
    cancel = undefined
    linked = !!localMedia('greeting')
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
    hideFilm()
    stopOpeningClip()
    root.hidden = true
    hud.classList.remove('opening')
    camera.fov = 57
    camera.updateProjectionMatrix()
    Object.assign(player, spawn())
  }
  function advance(dt: number) {
    if (!active) return
    if (!elapsed) sceneDialogue = useOpeningClip()
    if (!sceneDialogue && !cancel)
      cancel = playGreeting((local) => {
        linked = local
      })
    const next = openingTime(elapsed + dt)
    if (elapsed <= 0 && next > 0) hideFilm()
    // Let the jets take over during the last camera move.
    const fade = duration - 0.75
    if (elapsed < fade && next >= fade) fadeOpeningClip()
    elapsed = next
    if (elapsed >= duration) return end()
    approach(player, elapsed)
    const line = linked ? 'Welcome home, sir.' : 'Welcome, sir. Your suit is in good condition.'
    const caption = !sceneDialogue && elapsed > 0.87 && elapsed < (linked ? 2.42 : 4.58) ? line : ''
    if (text.textContent !== caption) text.textContent = caption
    status.hidden = elapsed < 4.95 || elapsed > 8.75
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
