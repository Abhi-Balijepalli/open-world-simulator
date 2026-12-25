import type { PerspectiveCamera } from 'three'
import {
  fadeOpeningClip,
  localMedia,
  openingLead,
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

  // Compile the live handoff pose under the loading screen. The film,
  // audio and camera all wait for the first completed GPU frame.
  function prime() {
    active = true
    elapsed = 0
    cancel = undefined
    linked = !!localMedia('greeting')
    hud.classList.add('opening')
    text.textContent = ''
    status.hidden = true
    approach(player, 0)
  }
  function begin(replay = false) {
    if (replay) prime()
    elapsed = -openingLead
    root.hidden = false
    startOpeningClip()
    approach(player, elapsed)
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
    if (elapsed <= 0) sceneDialogue = useOpeningClip()
    const next = openingTime(elapsed + dt)
    // A pending voice line can hold the clock briefly. Keep the film in
    // sync even if the response arrives just after the GPU finishes.
    if (elapsed <= -openingLead && next > -openingLead) showFilm()
    if (elapsed <= 0 && next > 0) {
      hideFilm()
      if (!sceneDialogue)
        cancel = playGreeting((local) => {
          linked = local
        })
    }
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
    prime,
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
