import { prepare } from './startup'
import { pauseSound, preloadOpeningClip, stopOpeningClip, unlockSound } from './audioSession'
import { shouldOpen } from './openingPolicy'
import { hideFilm, preloadFilm } from './approachFilm'
import { preloadPilot, releaseMedia } from './releaseMedia'

const cover = document.getElementById('arrival')!
const play = document.querySelector<HTMLButtonElement>('#play')!
const gpu = document.querySelector<HTMLButtonElement>('#useGPU')!
const gl = document.querySelector<HTMLButtonElement>('#useGL')!
const retry = document.querySelector<HTMLAnchorElement>('#retryLaunch')!
const skip = document.querySelector<HTMLButtonElement>('#skipApproach')!
const url = new URL(location.href)
const query = url.searchParams
const auto =
  query.has('autoplay') ||
  query.has('inspect') ||
  query.has('section') ||
  (import.meta.env.DEV && query.has('qa'))
let starting = false

const watch = document.querySelector<HTMLButtonElement>('#watchTrailer')!
const trailer = document.querySelector<HTMLDialogElement>('#trailer')!
const trailerUrl = releaseMedia('trailer')
if (trailerUrl) {
  const film = trailer.querySelector('video')!
  const message = trailer.querySelector('p')!
  watch.hidden = false
  watch.onclick = () => {
    message.hidden = true
    trailer.showModal()
    film.src = trailerUrl
    void film.play().catch(() => {
      // Leave native controls available if the browser requires another tap.
      if (film.error) message.hidden = false
    })
  }
  film.onerror = () => (message.hidden = false)
  trailer.querySelector('button')!.onclick = () => trailer.close()
  trailer.onclose = () => {
    film.pause()
    film.removeAttribute('src')
    film.load()
    watch.focus()
  }
}

function prepareApproach() {
  let motion = true
  try {
    motion = JSON.parse(localStorage.getItem('emerald.settings') ?? 'null')?.[5] !== false
  } catch {}
  if (!shouldOpen(query, !motion || matchMedia('(prefers-reduced-motion: reduce)').matches)) return
  cover.dataset.opening = 'true'
  skip.hidden = false
  // A Play gesture unlocks Web Audio. Only the first completed GPU frame
  // may start the clocks for the music, captions and opening camera.
  preloadOpeningClip()
  preloadFilm()
}

function stopApproach() {
  skip.hidden = true
  hideFilm()
}

skip.onclick = () => {
  delete cover.dataset.opening
  stopOpeningClip()
  stopApproach()
}

function select(native: boolean) {
  gpu.setAttribute('aria-pressed', String(native))
  gl.setAttribute('aria-pressed', String(!native))
}
gpu.disabled = !navigator.gpu
if (gpu.disabled) gpu.title = 'WebGPU requires a compatible browser and secure connection'
select(!gpu.disabled && query.get('renderer') === 'webgpu')
gpu.onclick = () => select(true)
gl.onclick = () => select(false)

function failed() {
  if (!retry.hidden) return
  stopOpeningClip()
  pauseSound(true)
  stopApproach()
  cover.classList.add('error')
  cover.querySelector<HTMLElement>('.stepTrack')!.hidden = true
  document.getElementById('stepCount')!.hidden = true
  document.getElementById('arrivalStatus')!.textContent =
    'Seattle could not start. Check your connection and hardware acceleration.'
  if (query.get('renderer') === 'webgpu') {
    query.set('renderer', 'webgl')
    retry.textContent = 'Try WebGL 2'
  }
  query.set('autoplay', '')
  retry.href = url.href
  retry.hidden = false
  retry.focus()
}

function keys(event: KeyboardEvent) {
  if (trailer.open || event.target === watch) return
  if (starting) {
    if (event.key === 'Escape' && !skip.hidden) skip.click()
    event.stopImmediatePropagation()
  } else if (
    event.key === 'Enter' &&
    !event.repeat &&
    event.target !== gl &&
    event.target !== gpu
  ) {
    event.preventDefault()
    void start()
  }
}

async function start() {
  if (starting) return
  starting = true
  watch.hidden = true
  if (!auto) unlockSound()
  // Autoplay, QA and direct links can arrive without a user gesture.
  // Retry on input if an embedded browser has suspended the device.
  window.addEventListener('pointerdown', unlockSound, { once: true, capture: true })
  window.addEventListener('keydown', unlockSound, { once: true, capture: true })
  const native = gpu.getAttribute('aria-pressed') === 'true'
  if (!auto && native !== (query.get('renderer') === 'webgpu')) {
    query.set('renderer', native ? 'webgpu' : 'webgl')
    history.replaceState(history.state, '', url)
  }
  play.hidden = true
  document.getElementById('apiChoice')!.hidden = true
  document.getElementById('activeApi')!.hidden = false
  document.getElementById('launchProgress')!.hidden = false
  prepareApproach()
  preloadPilot()
  try {
    await prepare('engine', native ? 'WebGPU' : 'WebGL 2')
    await import('./main')
    skip.hidden = true
    document.getElementById('hud')!.inert = false
    window.removeEventListener('keydown', keys, true)
    cover.classList.add('ready')
    window.setTimeout(() => cover.remove(), 300)
  } catch (error) {
    console.error(error)
    failed()
  }
}
window.addEventListener('keydown', keys, true)
play.onclick = () => void start()
play.disabled = false
if (auto) void start()
