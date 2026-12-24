import { streetNames, nearby } from './streets'
import { followStreet, streetTarget } from './navigation'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import pathData from '../data/paths.json' with { type: 'json' }
import './style.css'
import { stored, localMenu } from './local'
import buildingData from '../data/buildings.json' with { type: 'json' }
import waterData from '../data/water.json' with { type: 'json' }
import { visor } from './visor'
import * as T from 'three'
import {
  createIcons,
  Video,
  Settings,
  Pause,
  MapPin,
  Crosshair,
  Waves,
  ScanLine,
  Zap,
  X,
  Navigation,
  RotateCcw,
  Play,
} from 'lucide'
import { chase } from './chase'
import { clamp, move, spawn, sites, land, grid, terrainHeight } from './world'
import { city, box, detailLevel } from './scenery'
import { environment } from './atmosphere'
import { armor } from './armor'
import { chart, compass, track } from './navigation'
import { damage } from './damage'

createIcons({
  icons: {
    Video,
    Settings,
    Pause,
    MapPin,
    Crosshair,
    Waves,
    ScanLine,
    Zap,
    X,
    Navigation,
    RotateCcw,
    Play,
  },
})
const el = (id: string) => document.getElementById(id)!
const canvas = el('world') as HTMLCanvasElement
if (!canvas.getContext('webgl2', { antialias: true, alpha: false })) {
  el('hud').remove()
  document.body.append('Emerald City needs WebGL 2. Enable hardware acceleration and reload.')
  throw Error('WebGL 2 unavailable')
}
const localLayer = await stored().catch(() => undefined)
localMenu(localLayer)
const renderer = new T.WebGLRenderer({ canvas, antialias: true, reversedDepthBuffer: true })
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(57, 1, 0.12, 250000)
scene.add(camera)
const follow = chase(camera)
const controls = {
  distance: 4.45,
  shake: true,
  open: false,
  wear: 1,
  orbit: 0,
  tilt: 0,
  center: 1.03,
}
const sun = new T.DirectionalLight(0xffd2a3, 2.8)
sun.position.set(-1050, 785, 460)
sun.castShadow = true
sun.shadow.mapSize.set(2048, 2048)
Object.assign(sun.shadow.camera, {
  left: -840,
  right: 840,
  top: 840,
  bottom: -840,
  near: 20,
  far: 2900,
})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.normalBias = 0.45
sun.shadow.autoUpdate = false
sun.shadow.needsUpdate = true
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
scene.add(sun, new T.HemisphereLight(0xe1f2ff, 0xc1b5ad, 1.74))
const fog = new T.FogExp2(0xffd5b6, 0.00026)
scene.fog = fog
const weather = environment(scene)
const buildings = city(scene, localLayer?.buildings),
  lod = detailLevel(scene),
  physics = damage(scene, buildings, sun),
  suit = armor(camera)
const flash = box(camera, new T.MeshBasicMaterial({ color: 0x8bffef }), 0, 0, -45, 0.08, 0.08, 89)
let reflections: T.Texture | undefined
const p = spawn(),
  keys = new Set<string>(),
  previous = new T.Vector3()
let first = false,
  target = 0,
  tool = 0,
  charge = 100,
  elapsed = 0,
  shot = 0,
  noticeUntil = 0
const panel = el('panel') as HTMLDialogElement
const pref = el('quality') as HTMLSelectElement
const sensitivity = el('sensitivity') as HTMLInputElement
const hints = el('showHints') as HTMLInputElement
const check = el('check') as HTMLButtonElement
let sample = 0,
  frames = 0
function resize() {
  const quality = pref.selectedIndex
  if (quality > 0 && !reflections) {
    const pmrem = new T.PMREMGenerator(renderer)
    const studio = new RoomEnvironment()
    reflections = pmrem.fromScene(studio, 0.025).texture
    studio.dispose()
    pmrem.dispose()
  }
  scene.environment = quality > 0 ? reflections! : null
  scene.environmentIntensity = 0.65
  renderer.shadowMap.enabled = quality > 0
  sun.shadow.needsUpdate = true
  lod(quality === 0, camera.position)
  renderer.setPixelRatio(
    quality === 0
      ? 0.7
      : quality === 1
        ? Math.min(1.35, devicePixelRatio)
        : Math.min(2, Math.max(1.5, devicePixelRatio)),
  )
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  el('qualityInfo').textContent = [
    'Reduced resolution, shorter draw distance and no shadows.',
    'Native resolution up to 1.35×. Recommended for flight.',
    'Ultra adds fine waves, layered cloud shading and 1.5–2× supersampling. The city still uses procedural models and textures.',
  ][quality]
  el('device').textContent =
    'WebGL 2 • ' +
    canvas.width +
    ' × ' +
    canvas.height +
    ' • ' +
    navigator.hardwareConcurrency +
    ' logical cores'
  sample = 0
  check.disabled = false
}
function preferences() {
  el('hints').hidden = !hints.checked
  resize()
  try {
    localStorage.setItem(
      'emerald.settings',
      JSON.stringify([pref.selectedIndex, sensitivity.value, hints.checked]),
    )
  } catch {}
}
try {
  const settings = JSON.parse(localStorage.getItem('emerald.settings') || 'null')
  if (settings) [pref.selectedIndex, sensitivity.value, hints.checked] = settings
} catch {}
preferences()
pref.onchange = sensitivity.onchange = hints.onchange = preferences
window.onresize = resize
check.onclick = () => {
  sample = performance.now()
  frames = 0
  check.disabled = true
  el('device').textContent = 'Measuring this scene…'
}
function say(message: string) {
  el('notice').textContent = message
  noticeUntil = elapsed + 2
}
function view() {
  first = !first
  el('hud').classList.toggle('first', first)
  el('view').querySelector('span')!.textContent = first ? 'Helmet view' : 'Third person'
}
el('view').onclick = view
const tools = ['Pulse cannon', 'Impact wave', 'Survey scanner']
const slots = document.querySelectorAll<HTMLButtonElement>('#slots button')
function select(i: number) {
  tool = i
  slots.forEach((b, n) => b.classList.toggle('selected', n === i))
  el('toolName').textContent = tools[i]
}
slots.forEach((b, i) => (b.onclick = () => select(i)))
function fire() {
  if (shot > 0 || panel.open) return
  const cost = [9, 38, 0][tool]
  if (charge < cost) {
    say('Recharging')
    return
  }
  charge -= cost
  shot = 0.21
  ;(flash.material as T.MeshBasicMaterial).color.set([0x82ffec, 0xffb555, 0x80baff][tool])
  flash.scale.x = flash.scale.y = tool === 1 ? 0.18 : 0.045
  say(physics.use(camera, tool))
}
function home() {
  Object.assign(p, spawn())
  charge = 100
  shot = 0
  target = 0
  clearStreet()
  panel.close()
  say('Seattle Center')
}
function openPage(title: string) {
  document.exitPointerLock?.()
  keys.clear()
  panel.querySelector('h2')!.textContent = title
  for (const [id, page] of Object.entries({
    menu: 'Paused',
    help: 'Controls',
    prefs: 'Settings',
    atlas: 'City map',
    credits: 'Credits',
    localMaps: 'Local maps',
  }))
    el(id).hidden = title !== page
  if (title === 'City map') chart(p, buildings, target, true)
  if (!panel.open) panel.showModal()
}
for (const [id, page] of Object.entries({
  settings: 'Settings',
  controls: 'Controls',
  map: 'City map',
  pause: 'Paused',
})) {
  el(id).onclick = () => openPage(page)
}
document
  .querySelectorAll<HTMLButtonElement>('[data-page]')
  .forEach((b) => (b.onclick = () => openPage(b.dataset.page!)))
sites.forEach((s, i) => {
  const b = document.createElement('button')
  b.textContent = s.name
  b.onclick = () => {
    clearStreet()
    target = i
    panel.close()
    say('Tracking ' + s.name)
  }
  el('locations').append(b)
})
const input = el('streetSearch') as HTMLInputElement
for (const name of streetNames) el('streetNames').append(new Option(name, name))
function clearStreet() {
  followStreet('', p)
  input.value = ''
  input.setCustomValidity('')
}
function findStreet() {
  const name = input.value.trim().toUpperCase()
  if (!followStreet(name, p)) {
    input.setCustomValidity('Choose a street from the Seattle list.')
    input.reportValidity()
    return false
  }
  input.setCustomValidity('')
  input.value = name
  chart(p, buildings, target, true)
  return true
}
input.oninput = () => input.setCustomValidity('')
input.onchange = () => {
  if (input.value) findStreet()
}
input.onkeydown = (e) => {
  if (e.key === 'Enter') {
    e.preventDefault()
    findStreet()
  }
}
el('overview').onclick = () => {
  clearStreet()
  chart(p, buildings, target, true)
}
el('streetGo').onclick = () => {
  if (!findStreet()) return
  panel.close()
  say('Tracking ' + streetTarget!.name)
}
for (const [id, data] of [
  ['dataDownload', pathData],
  ['buildingDownload', buildingData],
  ['waterDownload', waterData],
] as const) {
  const download = el(id) as HTMLAnchorElement
  download.href = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: 'application/json' }),
  )
}
el('return').onclick = home
el('reset').onclick = () => {
  physics.reset()
  home()
}
el('resume').onclick = el('close').onclick = () => panel.close()
panel.onclose = () => {
  sample = 0
  check.disabled = false
}
const shortcuts: Record<string, string> = { KeyH: 'Controls', KeyM: 'City map', KeyP: 'Paused' }
window.onkeydown = (e) => {
  if (e.repeat || e.target instanceof HTMLInputElement) return
  if (shortcuts[e.code]) {
    if (panel.open) panel.close()
    else openPage(shortcuts[e.code])
    return
  }
  if (panel.open) return
  if (e.code === 'Space') e.preventDefault()
  keys.add(e.code)
  if (e.code === 'KeyV') view()
  if (e.code === 'KeyO') controls.open = !controls.open
  if (e.code === 'KeyU') el('hud').hidden = !el('hud').hidden
  if (e.code === 'KeyR') home()
  if (e.code === 'KeyF') fire()
  if (/^Digit[123]$/.test(e.code)) select(Number(e.code.slice(-1)) - 1)
}
window.onkeyup = (e) => keys.delete(e.code)
window.onblur = () => keys.clear()
document.onvisibilitychange = () => {
  if (document.hidden && !panel.open) openPage('Paused')
}
canvas.onclick = async () => {
  if (document.pointerLockElement === canvas) fire()
  else
    try {
      await canvas.requestPointerLock()
    } catch {
      say('Use arrows to look and F to fire')
    }
}
document.onmousemove = (e) => {
  if (document.pointerLockElement !== canvas) return
  p.yaw += e.movementX * 0.0004 * Number(sensitivity.value)
  p.pitch = clamp(p.pitch - e.movementY * 0.0004 * Number(sensitivity.value), -1.51, 1.51)
}
const key = (s: string) => Number(keys.has(s))
let last = performance.now(),
  lastChart = -1
function tick(now: number) {
  const dt = clamp((now - last) / 1000, 0, 0.1)
  last = now
  if (panel.open) {
    if (sample) {
      renderer.render(scene, camera)
      frames++
      if (now - sample > 3000) {
        const fps = Math.round((frames * 1000) / (now - sample))
        el('device').textContent =
          `WebGL 2 • ${fps} FPS at ${canvas.width} × ${canvas.height}. ${fps < 30 ? 'Try Performance or a smaller window.' : fps < 55 ? 'Keep this setting for 30 FPS.' : 'Smooth in this scene.'}`
        sample = 0
        check.disabled = false
      }
    }
    return
  }
  elapsed += dt
  shot = Math.max(0, shot - dt)
  if (elapsed > noticeUntil) el('notice').textContent = ''
  p.yaw += (key('ArrowRight') - key('ArrowLeft')) * dt * 1.45
  p.yaw = (p.yaw + Math.PI * 2) % (Math.PI * 2)
  p.pitch = clamp(p.pitch + (key('ArrowUp') - key('ArrowDown')) * dt, -1.51, 1.51)
  const boost = !!(key('ShiftLeft') || key('ShiftRight'))
  const wasWet = p.y < 0,
    oldY = p.y
  const entry = Math.abs(p.vy)
  const forward = key('KeyW') - key('KeyS')
  const strafe = key('KeyD') - key('KeyA')
  const braking = !!key('KeyB')
  const steps = Math.ceil(dt * 120)
  for (let i = 0; i < steps; i++) {
    previous.set(p.x, p.y, p.z)
    move(
      p,
      key('KeyW') - key('KeyS'),
      key('KeyD') - key('KeyA'),
      key('Space') - Number(keys.has('KeyQ') || keys.has('ControlLeft')),
      boost,
      dt / steps,
      braking,
      !!key('KeyG'),
    )
    const result = physics.collide(p, previous)
    if (result) say(result)
  }
  const wet = p.y < 0
  if (wet !== wasWet) physics.splash(p, Math.max(entry, Math.abs(p.vy)))
  const warning = physics.saveWarning()
  if (warning) say(warning)
  if (wet !== wasWet) say(wet ? 'Submerged • Seal engaged' : 'Surface reached')
  fog.color.set(wet ? 0x064957 : 0xffd5b6)
  fog.density = wet ? 0.016 : 0.000276 / (1 + Math.max(0, p.y - 350) * 0.0009)
  physics.tick(dt, camera)
  const close = follow(
    p,
    dt,
    first,
    physics.cameraDistance,
    controls.distance,
    controls.shake,
    controls.orbit,
    controls.tilt,
    controls.center,
  )
  lod(pref.selectedIndex === 0, camera.position)
  camera.updateMatrixWorld()
  suit(elapsed, first || close, boost && p.speed > 0, tool, shot / 0.21, charge, {
    ...p,
    wet,
    ...{ freefall: !!key('KeyG') },
    forward,
    strafe,
    braking,
    wear: controls.wear,
    open: controls.open,
    crouch: !!key('KeyC'),
  })
  flash.visible = shot > 0.1
  if (flash.visible) {
    const origin = first ? new T.Vector3(0.44, -0.26, -1.1) : new T.Vector3(0.6, -1.9, -6.4)
    const end = new T.Vector3(0, 0, -170)
    flash.position.lerpVectors(origin, end, 0.5)
    flash.scale.z = origin.distanceTo(end)
    flash.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), end.sub(origin).normalize())
  }
  weather(elapsed, camera, pref.selectedIndex >= 2)
  charge = Math.min(100, charge + dt * 5)
  el('energy').textContent = Math.floor(charge) + '%'
  el('meter').style.setProperty('--amount', charge + '%')
  el('altLabel').textContent = wet ? 'DEPTH' : 'ALT'
  el('alt').textContent = Math.round(Math.abs(p.y)).toLocaleString()
  el('spd').textContent = String(Math.round(p.speed * 3.6))
  el('district').textContent = !land(p.x, p.z)
    ? p.x > 0
      ? 'Lake Union'
      : 'Elliott Bay'
    : p.z < 550
      ? 'Seattle Center'
      : p.z < 1250
        ? 'Belltown'
        : 'Downtown'
  visor(p, first, (p.y - oldY) / Math.max(0.001, dt))
  compass(p)
  track(camera, target)
  if (elapsed - lastChart > 0.1) {
    el('nearStreet').textContent = land(p.x, p.z) ? nearby(p.x, p.z).name : ''
    chart(p, buildings, target)
    lastChart = elapsed
  }
  renderer.render(scene, camera)
}
if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa')) {
  Object.assign(window, {
    sim: {
      camera,
      scene,
      renderer,
      physics,
      buildings,
      p,
      controls,
      pref,
      view,
      resize,
      home,
      say,
      fire,
      suit,
      grid,
      terrainHeight,
      select,
    },
  })
}
renderer.setAnimationLoop(tick)
