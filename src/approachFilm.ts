import { localMedia } from './audioSession'

// The film can outlive the loading UI by a few seconds. Keep its decoder
// running across the transition, until the camera is ready to take over.
const film = document.querySelector<HTMLVideoElement>('#bayApproach')!

export function showFilm() {
  if (!film.canPlayType('video/webm; codecs="vp9"')) return
  film.src =
    localMedia('flight') || new URL('../assets/environment/elliott-bay.webm', import.meta.url).href
  film.muted = true
  film.hidden = false
  void film.play().then(
    () => {
      if (!film.hidden) document.getElementById('arrival')?.classList.add('inbound')
    },
    () => {
      if (film.error || film.paused) hideFilm()
    },
  )
}

export function hideFilm() {
  if (film.hidden) return
  film.hidden = true
  film.pause()
  film.removeAttribute('src')
  film.load()
}
