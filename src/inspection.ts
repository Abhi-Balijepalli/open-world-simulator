import type { Building } from './buildings'
import type { Camera, Vector3 } from 'three'
import { blockStats } from './blockStats'
import { pedestrianCoverage } from './urbanTraffic'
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
  buildings: Building[],
  lamps: Vector3[],
  camera: Camera,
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
  // The pilot has already pressed Play when switching in Settings.
  url.searchParams.set('autoplay', '')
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
    const gap = (index: number, n: number, y: number, limit: number) => {
      const warning = n > 0 && y >= limit
      rows[index].classList.toggle('warning', warning)
      rows[index].textContent = n
        ? `${warning ? 'Check · ' : ''}${n} · ${(1000 * y).toFixed(1)} mm`
        : 'None nearby'
    }
    const elevation = pavementHeight(p.x, p.z)
    rows[0].textContent =
      count > 2
        ? `${Math.round(fps)} FPS · ${sorted[Math.ceil(0.95 * count) - 1].toFixed(1)} ms`
        : 'Sampling…'
    rows[1].textContent = canvas.width + ' × ' + canvas.height
    rows[2].textContent = land(p.x, p.z)
      ? pavementKind(p.x, p.z) + ' · ' + Math.max(0, p.y - sole - elevation).toFixed(1) + ' m'
      : 'Water'
    gap(3, traffic.feet, traffic.maxFootGap, 0.04)
    gap(4, traffic.tires, traffic.maxTireGap, 0.025)
    rows[5].textContent = (fx.backend === 'webgpu' ? 'WebGPU' : 'CPU') + ' · ' + fx.active + ' live'
    rows[6].textContent = String(fx.bounces)
    const block = blockStats(buildings, lamps, camera.position)
    rows[7].textContent = String(pedestrianCoverage().near70)
    rows[8].textContent = block.standing + ' / ' + block.damaged
    rows[9].textContent = block.entries + ' / ' + block.displays
    rows[10].textContent = String(block.lights)
  }
  return { toggle, sample }
}
