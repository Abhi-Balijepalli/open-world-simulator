import { localMedia, openingLead } from './audioSession'

const film = document.querySelector<HTMLVideoElement>('#bayApproach')!

export function preloadFilm() {
  if (!film.canPlayType('video/webm; codecs="vp9"')) return
  film.preload = 'auto'
  film.muted = true
  film.src =
    localMedia('flight') || new URL('../assets/environment/elliott-bay.webm', import.meta.url).href
}

export function showFilm() {
  if (!film.hasAttribute('src')) preloadFilm()
  if (!film.hasAttribute('src') || film.error) return
  // Both inbound captures cover twelve seconds. Present the entire path in
  // the prelude, ending just before the live camera reaches the same point.
  film.playbackRate = 12 / openingLead
  // The live flight is already running underneath. Don't cover it with
  // an empty frame if the network or video decoder is still catching up.
  void film.play().then(
    () => {
      if (!film.paused) film.hidden = false
    },
    () => {
      if (film.error || film.paused) hideFilm()
    },
  )
}

export function hideFilm() {
  if (!film.hasAttribute('src')) return
  film.hidden = true
  film.pause()
  film.removeAttribute('src')
  film.load()
}
