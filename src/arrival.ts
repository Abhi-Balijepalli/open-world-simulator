import { prepare } from './startup'
import {
  localMedia,
  pauseSound,
  startOpeningClip,
  stopOpeningClip,
  unlockSound,
} from './audioSession'
import { shouldOpen } from './openingPolicy'

const cover = document.getElementById('arrival')!
const play = document.querySelector<HTMLButtonElement>('#play')!
const gpu = document.querySelector<HTMLButtonElement>('#useGPU')!
const gl = document.querySelector<HTMLButtonElement>('#useGL')!
const retry = document.querySelector<HTMLAnchorElement>('#retryLaunch')!
const approach = document.querySelector<HTMLVideoElement>('#bayApproach')!
const skip = document.querySelector<HTMLButtonElement>('#skipApproach')!
const url = new URL(location.href)
const query = url.searchParams
const auto =
  query.has('autoplay') ||
  query.has('inspect') ||
  query.has('section') ||
  (import.meta.env.DEV && query.has('qa'))
let starting = false

function showApproach() {
  let motion = true
  try {
    motion = JSON.parse(localStorage.getItem('emerald.settings') ?? 'null')?.[5] !== false
  } catch {}
  if (!shouldOpen(query, !motion || matchMedia('(prefers-reduced-motion: reduce)').matches)) return
  cover.dataset.opening = 'true'
  startOpeningClip()
  skip.hidden = false
  // Decode in the browser's media pipeline so the shot keeps moving during
  // synchronous geometry creation. A slow or unsupported video never gates Play.
  if (!approach.canPlayType('video/webm; codecs="vp9"')) return
  approach.src =
    localMedia('flight') || new URL('../assets/environment/elliott-bay.webm', import.meta.url).href
  approach.muted = true
  approach.hidden = false
  void approach
    .play()
    .then(() => {
      if (!skip.hidden) cover.classList.add('inbound')
    })
    .catch(() => {
      approach.hidden = true
    })
}

function stopApproach() {
  skip.hidden = true
  cover.classList.remove('inbound')
  approach.hidden = true
  approach.pause()
  approach.removeAttribute('src')
  approach.load()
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
  showApproach()
  try {
    await prepare('engine', native ? 'WebGPU' : 'WebGL 2')
    await import('./main')
    performance.mark('emerald:ready')
    document.getElementById('hud')!.inert = false
    window.removeEventListener('keydown', keys, true)
    cover.classList.add('ready')
    window.setTimeout(() => {
      cover.remove()
      stopApproach()
    }, 300)
  } catch (error) {
    console.error(error)
    failed()
  }
}
window.addEventListener('keydown', keys, true)
play.onclick = () => void start()
play.disabled = false
if (auto) void start()
