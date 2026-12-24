import { pavementHeight, pavementKind } from './urbanSurface'
import { land, sole, type Player } from './world'
import type { streetParticles } from './streetParticles'
import './inspection.css'

type Contacts = { feet: number; tires: number; maxFootGap: number; maxTireGap: number }

// Sample the live flight, with no draw calls and no readback of the scene.
export function inspection(
  renderer: string,
  canvas: HTMLCanvasElement,
  device: HTMLElement,
  panel: HTMLDialogElement,
  particles: ReturnType<typeof streetParticles>,
) {
  const card = document.getElementById('inspection')!
  const button = document.getElementById('inspect')!
  const switcher = document.getElementById('switchApi') as HTMLButtonElement
  const url = new URL(location.href)
  if (renderer === 'WebGPU') {
    switcher.textContent = 'Switch to WebGL 2 and reload'
    url.searchParams.delete('renderer')
  } else {
    url.searchParams.set('renderer', 'webgpu')
    if (!navigator.gpu || new URL(location.href).searchParams.get('renderer') === 'webgpu') {
      switcher.textContent = 'WebGPU unavailable · WebGL 2 active'
      switcher.disabled = true
    }
  }
  switcher.onclick = () => location.assign(url)
  device.title = 'The displayed graphics API is the one rendering this session.'
  const label = card.querySelector('strong')!
  label.textContent = renderer
  const rows = Array.from(card.querySelectorAll('dd'))
  const times: number[] = []
  let last = 0
  function toggle() {
    card.hidden = !card.hidden
    button.setAttribute('aria-pressed', String(!card.hidden))
    button.querySelector('span')!.textContent = card.hidden
      ? 'Show realism check'
      : 'Hide realism check'
    times.length = 0
    last = 0
  }
  button.onclick = () => {
    toggle()
    panel.close()
  }
  function sample(p: Player, contacts: () => Contacts) {
    if (card.hidden) return
    const now = performance.now()
    if (times.length && now - times.at(-1)! > 500) times.length = 0
    times.push(now)
    if (times.length > 120) times.shift()
    if (now - last < 250) return
    last = now
    const count = times.length - 1
    const sorted = times
      .slice(1)
      .map((t, i) => t - times[i])
      .sort((a, b) => a - b)
    const fps = (1000 * count) / (now - times[0])
    const traffic = contacts()
    const fx = particles.stats()
    const gap = (n: number, y: number) => (n ? `${n} · ${(100 * y).toFixed(1)} cm` : 'None nearby')
    const elevation = pavementHeight(p.x, p.z)
    rows[0].textContent =
      count > 2
        ? `${Math.round(fps)} FPS · ${sorted[Math.ceil(0.95 * count) - 1].toFixed(1)} ms`
        : 'Sampling…'
    rows[1].textContent = canvas.width + ' × ' + canvas.height
    rows[2].textContent = land(p.x, p.z)
      ? pavementKind(p.x, p.z) + ' · ' + Math.max(0, p.y - sole - elevation).toFixed(1) + ' m'
      : 'Water'
    rows[3].textContent = gap(traffic.feet, traffic.maxFootGap)
    rows[4].textContent = gap(traffic.tires, traffic.maxTireGap)
    rows[5].textContent = (fx.backend === 'webgpu' ? 'WebGPU' : 'CPU') + ' · ' + fx.active + ' live'
  }
  return { toggle, sample }
}
