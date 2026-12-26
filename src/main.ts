import { prepare } from './startup'
import { audioBus, pauseSound, unlockSound } from './audioSession'
import { flightAudio } from './flightAudio'
import { weaponAudio } from './weaponAudio'
import { cinema } from './cinema'
import { texturesReady } from './worldTextures'
import { coreBeam } from './coreBeam'
import { closeCombat } from './closeCombat'
import { streetCleanup } from './streetCleanup'
import { dive } from './dive'
import { bedHeight } from './bathymetry'
import { fullCost } from './coreCharge'
import { streetVisits } from './streetVisit'
import { grassland } from './grassland'
import { districtName, margin } from './flightArea'
import { inspection } from './inspection'
import { flightToggle } from './flightToggle'
import { pilotWeapons } from './pilotWeapons'
import { streetCars, bridgeCars, resetImpacts } from './streetTargets.ts'
import { streetParticles } from './streetParticles'
import { pilotProbe } from './pilotProbe'
import { renderBackend, firstFrame } from './renderBackend'
import {
  trafficCameraDistance,
  trafficContacts,
  pedestrianCoverage,
  pedestrianTargets,
  resetPedestrians,
} from './urbanTraffic'
import { optics } from './optics'
import { startingView, viewpoints, destinations as sites } from './viewpoints'
import { cityLight } from './cityLight'
import { shoreline } from './reflections'
import { vegetation } from './vegetation'
import { pavementHeight } from './urbanSurface'
import { urban } from './urban'
import { tickCampus } from './campus'
import { tickBallardTraffic } from './ballardTraffic'
import { tickWaterfront } from './waterfront'
import { streetNames, nearby } from './streets'
import { streetCorners, bladeLabel } from './streetBlades'
import { directory, searchKey } from './directory.ts'
import { chartLocation } from './cityChart.ts'
import businessData from '../data/storefront-names.json' with { type: 'json' }
import { followPlace, followStreet, streetTarget } from './navigation'
import { daylight } from './climate'
import { conditions, savedSky } from './skyPresets.ts'
import pathData from '../data/paths.json' with { type: 'json' }
import './style.css'
import { stored, localMenu, resolveStreetName } from './local'
import buildingData from '../data/buildings.json' with { type: 'json' }
import passageData from '../data/passages.json' with { type: 'json' }
import { northFootprints, southFootprints } from './footprints'
import contextData from '../data/building-context.json' with { type: 'json' }
import sodoStreets from '../data/sodo-streets.json' with { type: 'json' }
import finishData from '../data/facade-tags.json' with { type: 'json' }
import masonryData from '../data/masonry.json' with { type: 'json' }
import roofColors from '../data/roof-colors.json' with { type: 'json' }
import roofData from '../data/roof-heights.json' with { type: 'json' }
import shorelineData from '../data/shoreline.json' with { type: 'json' }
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
import { reticleTop } from './reticle'
import { clamp, move, spawn, land, grid, terrainHeight, sole } from './world'
import { city, detailLevel } from './scenery'
import { environment } from './atmosphere'
import { localSuit } from './localSuit'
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
const launch = new URLSearchParams(location.search)
const collection = launch.has('cleanup') || launch.get('start') === 'street-cleanup'
await prepare('graphics')
const backend = await renderBackend(el('world') as HTMLCanvasElement)
const { renderer } = backend
const canvas = renderer.domElement
const localLayer = await stored().catch(() => undefined)
localMenu(localLayer)
const lens = optics(renderer, backend.device)
renderer.info.autoReset = false
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(57, 1, 0.12, 250000)
scene.add(camera)
const personal = localSuit(camera, scene, !!backend.device)
await prepare('city', backend.name)
const follow = chase(camera)
const controls = {
  distance: 4.45,
  shake: true,
  orbit: 0,
  tilt: 0,
}
const sun = new T.DirectionalLight(0xffd2a3, 2.8)
sun.castShadow = true
sun.shadow.autoUpdate = false
sun.shadow.needsUpdate = true
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
const fill = new T.HemisphereLight()
scene.add(sun, fill)
const fog = new T.FogExp2(0xffd5b6, 0.00026)
scene.fog = fog
const lighting = daylight(renderer, scene, sun, fill, fog)
const weather = environment(scene)
const armory = weaponAudio(camera, audioBus)
const buildings = city(scene, localLayer?.buildings),
  lod = detailLevel(scene, camera, buildings),
  physics = damage(scene, buildings, sun, armory.cue)
const pilotSky = renderer instanceof T.WebGLRenderer ? pilotProbe(renderer, scene) : undefined
await prepare('streets')
const canopy = vegetation(scene, buildings)
const lawn = grassland(scene, buildings)
const particles = streetParticles(scene, backend.device, (x, y, z, strength) => {
  cleanup.kick(x, y, z, strength)
  streetscape.clutter.kick(x, y, z, strength)
})
const streetscape = urban(scene, particles.emit, buildings)
const cleanup = streetCleanup(scene, camera, streetscape.baskets, streetscape.lots, physics, say)
const mist = cityLight(scene, buildings)
const lift = flightToggle(pavementHeight)
const weapons = pilotWeapons(scene, camera, physics, say, armory.cue)
const melee = closeCombat(physics, particles, say)

const reactor = coreBeam(scene, camera, physics, say, armory.cue)
// Include the two persistent reactor lights in both cameras. Changing the
// number of lights between passes invalidates the cached depth shaders.
const reflections = renderer instanceof T.WebGLRenderer ? shoreline(renderer, scene) : undefined
const nativeFrame = backend.nativeScene?.(scene)
const underwater = dive(scene, camera, fog, physics, backend.nativeColumn)
const p = spawn(),
  keys = new Set<string>(),
  previous = new T.Vector3()
const intro = cinema(camera, p)
let sounds: ReturnType<typeof flightAudio> | undefined
let first = false,
  target = 0,
  tool = 0,
  charge = 100,
  elapsed = 0,
  noticeUntil = 0
const panel = el('panel') as HTMLDialogElement
const pref = el('quality') as HTMLSelectElement
// Every Play starts in Ultra, even in a browser that restores form values.
// Players can still turn the quality down for this session.
pref.selectedIndex = 3
const climate = el('climate') as HTMLSelectElement
conditions.forEach((cfg) => climate.add(new Option(cfg.name)))
const sensitivity = el('sensitivity') as HTMLInputElement
const hints = el('showHints') as HTMLInputElement
const cameraMotion = el('cameraMotion') as HTMLInputElement
cameraMotion.checked = !matchMedia('(prefers-reduced-motion: reduce)').matches
const check = el('check') as HTMLButtonElement
let sample = 0,
  frames = 0
let scenic = false
function resize() {
  const quality = pref.selectedIndex
  lighting(elapsed, camera, quality, climate.selectedIndex, p.y < 0)
  scene.traverse((obj) => {
    if (!(obj instanceof T.Mesh) || !obj.userData.terrain || !obj.material.map) return
    const map: T.Texture = obj.material.map
    const anisotropy = [1, 2, 4, 8][quality]
    if (map.anisotropy !== anisotropy) {
      map.anisotropy = anisotropy
      if (map.image) map.needsUpdate = true
    }
  })
  renderer.shadowMap.enabled = quality > 0
  sun.shadow.needsUpdate = true
  lod(quality, camera.position)
  // Let the scenic camera resolve fine wires and road markings on HiDPI
  // screens. Keep the lower fill cost during regular Realistic flight.
  const realistic = Math.min(scenic ? 2 : 1.35, devicePixelRatio)
  const ultra = Math.min(2, Math.max(1.5, devicePixelRatio))
  renderer.setPixelRatio([0.7, 1, realistic, ultra][quality])
  renderer.setSize(innerWidth, innerHeight, false)
  lens.resize(canvas.width, canvas.height, quality === 3)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
  el('qualityInfo').textContent = [
    'Fast flight with a shorter view, reduced resolution and no sun shadows.',
    '1× resolution with a 1K shadow map and sky reflections.',
    '2K shadows and skyline reflections. Up to 1.35× in flight and 2× in scenic view (Y).',
    '4K shadows, light bloom, fine waves and 1.5–2× supersampling.',
  ][quality]
  el('device').textContent =
    backend.name +
    ' • ' +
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
  controls.shake = cameraMotion.checked
  resize()
  try {
    localStorage.setItem(
      'emerald.settings',
      JSON.stringify([
        pref.selectedIndex,
        sensitivity.value,
        hints.checked,
        conditions[climate.selectedIndex].id,
        'sky-v2',
        cameraMotion.checked,
      ]),
    )
  } catch {}
}
try {
  const settings = JSON.parse(localStorage.getItem('emerald.settings') || 'null')
  if (Array.isArray(settings)) {
    const [quality, look, show, sky = 0] = settings
    // The development benchmark harness preselects a tier for matched runs.
    if (import.meta.env.DEV && launch.has('qa') && Number.isInteger(quality))
      pref.selectedIndex = clamp(settings.length === 3 && quality > 0 ? quality + 1 : quality, 0, 3)
    climate.selectedIndex = savedSky(sky, settings[4])
    sensitivity.value = look
    hints.checked = show
    if (typeof settings[5] === 'boolean') cameraMotion.checked = settings[5]
  }
} catch {}
preferences()
el('activeApi').textContent =
  `${backend.name} · ${pref.options[pref.selectedIndex].text.split(' · ')[0]}`
for (const input of [climate, pref, sensitivity, hints, cameraMotion]) input.onchange = preferences
window.onresize = resize
check.onclick = () => {
  sample = performance.now()
  frames = 0
  check.disabled = true
  el('device').textContent = 'Measuring this scene…'
}
function say(message: string, location = false) {
  const notice = el('notice')
  notice.classList.toggle('destination', location)
  notice.textContent = message
  noticeUntil = elapsed + 2
}
// Scenic flight keeps the same navigation, speeds and collision rules.
// Change the projection to zoom without moving through an obstacle.
let priorHud = false
let freshView = false
function clearWake() {
  armory.reset()
  physics.clearWater()
  particles.clearWater()
  freshView = true
}
function sceneryCamera(on: boolean) {
  if (scenic === on) return
  if (on) {
    melee.reset()
    clearWake()
    priorHud = el('hud').hidden
    lift.reset()
    weapons.reset()
    reactor.reset()
  }
  el('hud').hidden = on || priorHud
  controls.orbit = 0
  scenic = on
  if (pref.selectedIndex === 2 && devicePixelRatio > 1.35) resize()
  camera.zoom = 1
  camera.visible = !on
  camera.updateProjectionMatrix()
}
function zoomPhoto(stops: number) {
  camera.zoom = clamp(camera.zoom * 2 ** stops, 0.74, 4)
  camera.updateProjectionMatrix()
}
canvas.addEventListener(
  'wheel',
  (e) => {
    if (!scenic || panel.open || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    zoomPhoto(-clamp(e.deltaY, -100, 100) * 0.002)
  },
  { passive: false },
)
function exitPreview() {
  if (!personal.active()?.previewing) return
  personal.reset()
  controls.orbit = 0
}
function playClip() {
  const actor = personal.active()
  if (!actor) return
  const name = personal.motions.value
  panel.close()
  if (!name) {
    exitPreview()
    return
  }
  if (first) view()
  sceneryCamera(false)
  if (!actor.previewing) controls.orbit = Math.PI + 0.28
  armory.reset()
  melee.reset()
  weapons.reset()
  reactor.reset()
  lift.reset()
  actor.play(name)
  say(name + '  •  ← → orbit  •  N next  •  Move to fly')
}
el('playClip').onclick = playClip
function view() {
  exitPreview()
  sceneryCamera(false)
  controls.orbit = 0
  first = !first
}
let displayedView = ''
function displayView(helmet: boolean) {
  const label = first ? 'Helmet view' : helmet ? 'Auto helmet' : 'Third person'
  if (displayedView === label) return
  displayedView = label
  el('aim').style.top = reticleTop(camera, helmet)
  el('hud').classList.toggle('first', helmet)
  el('view').querySelector('span')!.textContent = label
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
  if (melee.combo.busy || reactor.state.locked || !weapons.ready || panel.open || scenic) return
  if (controls.orbit || personal.active()?.previewing) {
    exitPreview()
    controls.orbit = 0
    return
  }
  const cost = [9, 38, 0][tool]
  if (charge < cost) {
    say('Recharging')
    return
  }
  charge -= cost
  weapons.shoot(personal.active(), tool)
}
function deploy() {
  if (melee.combo.busy || reactor.state.locked || scenic || panel.open) return
  exitPreview()
  controls.orbit = 0
  weapons.deploy(personal.active())
}
function resetPilot() {
  clearWake()
  cleanup.cancel()
  melee.reset()
  lastChart = -1
  drag = undefined
  personal.reset()
  lift.reset()
  weapons.reset()
  reactor.reset()
  keys.clear()
  controls.orbit = 0
}
function home() {
  sceneryCamera(false)
  resetPilot()
  Object.assign(p, spawn())
  charge = 100
  target = 0
  clearStreet()
  panel.close()
  say('Seattle Center', true)
}
function openPage(title: string) {
  intro.end()
  pauseSound(true)
  armory.reset()
  melee.reset()
  reactor.cancel()
  drag = undefined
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
  if (title === 'City map') {
    listing.refresh()
    redraw()
  }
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
const starts = el('viewpoint') as HTMLSelectElement
for (const { name } of viewpoints) starts.add(new Option(name))
el('visit').onclick = () => {
  resetPilot()
  const view = viewpoints[starts.selectedIndex]
  clearStreet()
  Object.assign(p, view.player)
  if (p.grounded) p.y = pavementHeight(p.x, p.z) + sole
  target = view.target
  panel.close()
  say(view.name, true)
}
const input = el('streetSearch') as HTMLInputElement
const suggestions = el('streetNames')
for (const name of streetNames) suggestions.append(new Option(name, name))
// Some named locations have a modeled entrance but no retail node, for
// example Hotel Ballard. Offer the same names as the Start from menu.
const namedViews = new Map(viewpoints.map((v) => [searchKey(v.name), v]))
const namedSites = new Map(sites.map((s) => [searchKey(s.name), s]))
for (const key of new Set([...namedSites.keys(), ...namedViews.keys()])) {
  const { name } = namedSites.get(key) ?? namedViews.get(key)!
  if (streetNames.includes(name.toUpperCase())) continue
  const option = new Option(name, name)
  option.dataset.place = ''
  suggestions.append(option)
}
const redraw = () => chart(p, buildings, target, true, physics.mapVersion)
const listing = directory(p, input, (shop) => {
  input.value = shop.name
  input.setCustomValidity('')
  followPlace(shop)
  redraw()
})
function clearStreet() {
  followStreet('', p)
  input.value = ''
  input.setCustomValidity('')
  listing.reset()
}
const priority = [
  'Space Needle',
  'Pike Place Market',
  'Seattle Aquarium',
  'Lumen Field',
  'T-Mobile Park',
  'Ballard',
  'Interbay',
  'Great Wheel',
]
function rank(name: string) {
  const i = priority.indexOf(name)
  return i < 0 ? priority.length : i
}
for (const s of [...sites].sort((a, b) => rank(a.name) - rank(b.name))) {
  const b = document.createElement('button')
  b.textContent = s.name
  b.onclick = () => {
    clearStreet()
    target = sites.indexOf(s)
    panel.close()
    say('Tracking ' + s.name)
  }
  el('locations').append(b)
}
const mapCanvas = el('bigMap') as HTMLCanvasElement
function mapHit(e: MouseEvent) {
  return chartLocation(
    (e.offsetX * mapCanvas.width) / mapCanvas.clientWidth,
    (e.offsetY * mapCanvas.height) / mapCanvas.clientHeight,
  )
}
mapCanvas.onmousemove = (e) => {
  mapCanvas.style.cursor = mapHit(e) ? 'pointer' : ''
}
mapCanvas.onclick = (e) => {
  const hit = mapHit(e)
  if (!hit) return
  if (hit.shop) return listing.locate(hit.shop)
  clearStreet()
  input.value = hit.name
  findStreet()
}
function lookupKey() {
  const query = searchKey(input.value)
  return query === 'pikesplace' || query === 'pikesplacemarket' ? 'pikeplacemarket' : query
}
function findStreet() {
  const name = resolveStreetName(input.value)
  const key = lookupKey()
  const chosen = listing.selected()
  const exact = namedSites.get(key)
  const view = namedViews.get(key)
  const shop = chosen ?? (key ? listing.first() : undefined)
  // A selected branch takes priority, then exact street and landmark names.
  // Prefer the first visible business over an unrelated partial landmark.
  const site =
    exact ??
    (!view && !shop && key.length >= 4
      ? sites.find((s) => searchKey(s.name).includes(key))
      : undefined)
  // A full viewpoint name beats an expanded SDOT alias. For example
  // "POST AL" addresses the road and "Post Alley" the storefront view.
  if (
    !chosen &&
    (!view || name === view.name.toUpperCase()) &&
    streetNames.includes(name) &&
    followStreet(name, p)
  ) {
    input.value = name
  } else if (!chosen && site) {
    input.value = site.name
    target = sites.indexOf(site)
    followPlace(site)
  } else if (!chosen && view && (!shop || searchKey(shop.name) !== key)) {
    input.value = view.name
    followPlace({ name: view.name, x: view.player.x, z: view.player.z })
  } else if (shop) {
    input.value = shop.name
    followPlace(shop)
  } else {
    input.setCustomValidity('Choose a Seattle street, landmark or business.')
    input.reportValidity()
    return false
  }
  input.setCustomValidity('')
  redraw()
  return true
}
input.oninput = () => {
  input.setCustomValidity('')
  const key = lookupKey()
  listing.filter(
    namedSites.has(key) ||
      namedViews.has(key) ||
      streetNames.includes(resolveStreetName(input.value)),
  )
}
input.onchange = () => {
  if (streetNames.includes(resolveStreetName(input.value))) findStreet()
}
input.onkeydown = (e) => {
  if (e.key === 'Enter') {
    e.preventDefault()
    findStreet()
  }
}
el('overview').onclick = () => {
  clearStreet()
  redraw()
}
const visits = streetVisits(buildings, pavementHeight, physics.cameraDistance)
function flyHere(visit: ReturnType<typeof visits.section>, place?: typeof streetTarget) {
  if (!visit) {
    input.setCustomValidity('No clear street approach inside the flight area. Try Track.')
    input.reportValidity()
    return
  }
  resetPilot()
  Object.assign(p, visit.player)
  input.value = place?.name ?? visit.name
  if (!place) followStreet(visit.name, p)
  panel.close()
  say(place ? place.name + ' · ' + visit.name : visit.name, true)
}
el('streetVisit').onclick = () => {
  if (!findStreet()) return
  if (streetTarget?.place) {
    // Prefer a surveyed camera for landmarks and distinctive entrances.
    // Keep the same-name chain branches separate across neighborhoods.
    const { name, x, z } = streetTarget
    const firstCafe = name === 'Starbucks' && Math.hypot(x + 146, z - 1263) < 12
    const destination = firstCafe
      ? 'First Starbucks'
      : name === 'Pike Place Fish Market'
        ? 'Pike Place Market'
        : name === 'Space Needle'
          ? 'Seattle Center'
          : name === 'Great Wheel'
            ? 'Pier 57'
            : name
    const start = viewpoints.findIndex((v) => v.name === destination)
    if (start !== -1) {
      starts.selectedIndex = start
      el('visit').click()
    } else flyHere(visits.approach(streetTarget), streetTarget)
  } else flyHere(visits.nearest(input.value, p))
}
el('streetGo').onclick = () => {
  if (!findStreet()) return
  panel.close()
  say('Tracking ' + streetTarget!.name)
}
for (const [id, data] of [
  ['dataDownload', pathData],
  ['buildingDownload', buildingData],
  ['passageDownload', passageData],
  ['northDownload', northFootprints],
  ['southDownload', southFootprints],
  ['sodoStreetDownload', sodoStreets],
  ['contextDownload', contextData],
  ['businessDownload', businessData],
  ['waterDownload', waterData],
  ['shoreDownload', shorelineData],
  ['heightDownload', roofData],
  ['finishDownload', finishData],
  ['masonryDownload', masonryData],
  ['roofDownload', roofColors],
] as const) {
  const download = el(id) as HTMLAnchorElement
  // The combined outlines are large. Serialize only when the link is used.
  download.href = '#'
  download.addEventListener(
    'click',
    () => {
      download.href = URL.createObjectURL(
        new Blob([JSON.stringify(data)], { type: 'application/json' }),
      )
    },
    { once: true },
  )
}
el('return').onclick = home
el('replay').onclick = () => {
  unlockSound()
  home()
  first = false
  el('hud').hidden = false
  intro.begin(true)
}
el('reset').onclick = () => {
  resetPedestrians()
  resetImpacts()
  cleanup.reset()
  streetscape.clutter.reset()
  physics.reset()
  home()
}
el('resume').onclick = el('close').onclick = () => panel.close()
panel.onclose = () => {
  sample = 0
  check.disabled = false
}
const shortcuts: Record<string, string> = { KeyH: 'Controls', KeyM: 'City map', KeyP: 'Paused' }
function pickupEnabled() {
  return (
    collection &&
    !scenic &&
    !controls.orbit &&
    !personal.active()?.previewing &&
    !lift.active &&
    !melee.combo.busy &&
    !reactor.state.locked &&
    weapons.ready
  )
}
window.onkeydown = (e) => {
  if (e.repeat || e.target instanceof HTMLInputElement) return
  if (intro.active) {
    if (e.ctrlKey || e.altKey || e.metaKey || e.code === 'Tab') return
    intro.end()
    if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') {
      e.preventDefault()
      return
    }
  }
  if (shortcuts[e.code]) {
    if (panel.open) panel.close()
    else openPage(shortcuts[e.code])
    return
  }
  if (panel.open) return
  if (collection && e.code === 'KeyZ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    if (pickupEnabled()) cleanup.use(p, e.shiftKey)
    return
  }
  if (e.code === 'Space' || e.code === 'Enter') e.preventDefault()
  if (/^(Key[QBG]|Space|ControlLeft)$/.test(e.code)) lift.reset()
  if (e.code === 'KeyE') {
    if (scenic || reactor.state.locked || !weapons.ready || lift.active) return
    if (p.y < 0 || p.speed > 16) return say('Slow down above water to punch', true)
    exitPreview()
    controls.orbit = 0
    melee.combo.press()
  }
  keys.add(e.code)
  if (/^(Key[WASDQYGBFC]|Space|ControlLeft)$/.test(e.code)) exitPreview()
  if (e.code === 'KeyN' && personal.active()) {
    const menu = personal.motions
    const count = menu.options.length - 1
    menu.selectedIndex = e.shiftKey
      ? menu.selectedIndex <= 1
        ? count
        : menu.selectedIndex - 1
      : (menu.selectedIndex % count) + 1
    playClip()
  }
  if (e.code === 'KeyV') view()
  if ((e.code === 'KeyI' || e.code === 'KeyN') && !personal.active()) {
    openPage('Settings')
    return
  }
  // A weapon still winding up must keep the reticle on the flight heading.
  if (e.code === 'KeyI' && !melee.combo.busy && !reactor.state.locked && weapons.ready) {
    sceneryCamera(false)
    if (first) view()
    controls.orbit = controls.orbit ? 0 : Math.PI
  }
  if (e.code === 'KeyX' && !scenic && !melee.combo.busy) {
    if (p.y < 0) return say('Core beam disabled underwater')
    exitPreview()
    controls.orbit = 0
    if (charge < fullCost) say('Core beam requires ' + fullCost + '% energy')
    else if (!weapons.ready || !reactor.state.begin(charge)) say('Core beam cooling')
  }
  if (e.code === 'KeyK') monitor.toggle()
  if (e.code === 'KeyT') {
    climate.selectedIndex = (climate.selectedIndex + 1) % conditions.length
    preferences()
    say(conditions[climate.selectedIndex].name)
  }
  if (e.code === 'KeyY') sceneryCamera(!scenic)
  if (scenic && (e.code === 'BracketRight' || e.code === 'BracketLeft')) {
    zoomPhoto(e.code === 'BracketRight' ? 0.25 : -0.25)
  }
  if (e.code === 'KeyU') {
    if (scenic) sceneryCamera(false)
    else el('hud').hidden = !el('hud').hidden
  }
  if (e.code === 'KeyR') home()
  if (e.code === 'KeyF' && !scenic) lift.toggle(p, e.shiftKey)
  if (e.code === 'Enter') fire()
  if (e.code === 'KeyJ') deploy()
  if (/^Digit[123]$/.test(e.code)) select(Number(e.code.slice(-1)) - 1)
}
window.onkeyup = (e) => {
  if (e.code === 'KeyX') reactor.state.release()
  keys.delete(e.code)
}
window.onblur = () => {
  armory.charge(0)
  melee.reset()
  keys.clear()
  drag = undefined
  reactor.cancel()
}
document.onvisibilitychange = () => {
  if (document.hidden && !panel.open && !el('hud').inert) openPage('Paused')
}
canvas.onmousedown = (e) => {
  if (e.button === 0 && document.pointerLockElement === canvas) {
    keys.add('Primary')
    fire()
  }
}
window.addEventListener('mouseup', () => keys.delete('Primary'))
document.addEventListener('pointerlockchange', () => keys.delete('Primary'))
// A click requests continuous look. Dragging works even when the browser
// denies pointer lock and must never double as a click on a shoulder pod.
let drag: { id: number; x: number; y: number } | undefined
let dragged = false
function look(dx: number, dy: number) {
  const gain = 0.0004 * Number(sensitivity.value)
  p.yaw += dx * gain
  p.pitch = clamp(p.pitch - dy * gain, -1.51, 1.51)
}
canvas.onpointerdown = (e) => {
  if (intro.active) intro.end()
  if (document.pointerLockElement || panel.open || !e.isPrimary || e.button !== 0) return
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
  dragged = false
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove = (e) => {
  if (!drag || e.pointerId !== drag.id || document.pointerLockElement || panel.open) return
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (!dragged && dx * dx + dy * dy < 16) return
  dragged = true
  drag.x = e.clientX
  drag.y = e.clientY
  look(dx, dy)
}
canvas.onlostpointercapture = (e) => {
  if (drag?.id === e.pointerId) drag = undefined
}
canvas.onclick = async (event) => {
  if (dragged || panel.open || document.pointerLockElement === canvas) return
  const pilot = personal.active()
  if (pilot?.model.visible && !scenic) {
    const pointer = new T.Vector2(
      (event.offsetX / canvas.clientWidth) * 2 - 1,
      1 - (event.offsetY / canvas.clientHeight) * 2,
    )
    const ray = new T.Raycaster()
    ray.setFromCamera(pointer, camera)
    const pods = pilot.model
      .getObjectsByProperty('name', 'Pod_L')
      .concat(pilot.model.getObjectsByProperty('name', 'Pod_R'))
    if (ray.intersectObjects(pods, true).length) return deploy()
  }
  try {
    await canvas.requestPointerLock()
  } catch {
    say('Drag or use arrows to aim • Enter to fire')
  }
}
document.onmousemove = (e) => {
  if (document.pointerLockElement === canvas && !panel.open) look(e.movementX, e.movementY)
}
const key = (s: string) => Number(keys.has(s))
let last = performance.now(),
  lastChart = -1
const monitor = inspection(
  backend.name,
  canvas,
  el('device'),
  panel,
  particles,
  buildings,
  scene.userData.lampCenters,
  camera,
)
// Street litter is scenery by default. Keep the earlier pickup interaction
// available to players who launch that activity explicitly.
for (const hint of document.querySelectorAll<HTMLElement>('[data-cleanup]'))
  hint.hidden = !collection
const inspect = launch.has('inspect')
const start = startingView(inspect ? 'broad-street-sidewalk' : launch.get('start'))
if (start >= 0) {
  starts.selectedIndex = start
  el('visit').click()
}
const section = launch.get('section')
if (section && /^\d{1,5}$/.test(section)) {
  const block = visits.section(Number(section))
  if (block) flyHere(block)
}
if (inspect) {
  monitor.toggle()
  sceneryCamera(true)
}
function tick(now: number, preparing = false) {
  const dt = clamp((now - last) / 1000, 0, 0.1)
  last = now
  if (panel.open) {
    if (sample) {
      renderer.info.reset()
      reflections?.draw(camera, pref.selectedIndex, elapsed + (now - sample) / 1000)
      renderer.render(scene, camera)
      lens.draw()
      frames++
      if (now - sample > 3000) {
        const fps = Math.round((frames * 1000) / (now - sample))
        el('device').textContent =
          `${backend.name} • ${fps} FPS at ${canvas.width} × ${canvas.height}. ${'Suggested preset · ' + pref.options[clamp(pref.selectedIndex + (fps < 30 ? -1 : fps > 88 ? 1 : 0), 0, 3)].text}`
        sample = 0
        check.disabled = false
      }
    }
    return
  }
  if (!preparing) {
    pauseSound(false)
    intro.advance(dt)
  }
  elapsed += dt
  if (keys.has('Enter') || keys.has('Primary')) fire()
  const turn = (key('ArrowRight') - key('ArrowLeft')) * dt * 1.45
  if (personal.active()?.previewing) controls.orbit -= turn
  else p.yaw += turn
  p.yaw = (p.yaw + Math.PI * 2) % (Math.PI * 2)
  p.pitch = clamp(p.pitch + (key('ArrowUp') - key('ArrowDown')) * dt, -1.51, 1.51)
  const vertical = key('Space') - Number(keys.has('KeyQ') || keys.has('ControlLeft'))
  if (vertical || key('KeyB') || key('KeyG')) lift.reset()
  // A touchdown can finish between two substeps. Keep the same input
  // snapshot until the next display frame, even with boost held.
  const assisted = lift.active
  const nearbyPerson = melee.tick(
    p,
    dt,
    keys.has('KeyE'),
    !scenic &&
      !assisted &&
      !controls.orbit &&
      !personal.active()?.previewing &&
      !reactor.state.locked &&
      weapons.ready,
  )
  const boost = !assisted && !melee.combo.busy && !!(key('ShiftLeft') || key('ShiftRight'))
  const wasWet = p.y < 0,
    oldY = p.y
  const wasGrounded = p.grounded
  const previousYSpeed = p.vy
  const strafe = assisted ? 0 : key('KeyD') - key('KeyA')
  const braking = !!key('KeyB')
  const forward = assisted
    ? 0
    : melee.combo.approach(
        p,
        braking || vertical ? undefined : nearbyPerson,
        dt,
        key('KeyW') - key('KeyS'),
        strafe,
      )
  let hit = false
  const steps = intro.active ? 0 : Math.ceil(dt * 120)
  for (let i = 0; i < steps; i++) {
    previous.set(p.x, p.y, p.z)
    const walking = p.grounded
    const priorVy = p.vy
    move(
      p,
      forward,
      strafe,
      assisted ? lift.vertical(p, dt / steps) : vertical,
      boost,
      dt / steps,
      braking || lift.braking,
      !!key('KeyG'),
      pavementHeight,
      assisted,
    )
    if (p.grounded) streetscape.clutter.contact.walk(p, walking ? previous : undefined)
    const result = physics.collide(p, previous)
    // The suit may have moved many metres beyond its point of entry by
    // the end of a long frame. Interpolate inside the crossing substep.
    if (!scenic && previous.y < 0 !== p.y < 0) {
      const u = previous.y / (previous.y - p.y)
      const x = previous.x + (p.x - previous.x) * u
      const z = previous.z + (p.z - previous.z) * u
      physics.splash({ ...p, x, y: 0, z }, Math.max(Math.abs(priorVy), Math.abs(p.vy)))
    }
    if (result) {
      hit = true
      say(result)
    }
  }
  const wet = p.y < 0
  const warning = physics.saveWarning()
  if (warning) say(warning)
  if (wet !== wasWet) {
    lastChart = -1
    say(wet ? 'Submerged • Seal engaged' : 'Surface reached', true)
  } else if (wet && vertical > 0 && p.vy <= 0 && !braking) {
    const ceiling = physics.blockedAscent(p)
    if (ceiling) {
      const message = ceiling + ' overhead • Move sideways'
      if (el('notice').textContent !== message) say(message, true)
      noticeUntil = elapsed + 0.4
    }
  }
  const actor = personal.active()
  physics.tick(dt, camera, scenic || !!actor)
  if (wet && reactor.state.charging) {
    reactor.cancel()
    say('Core beam disabled underwater')
  }
  const cost = reactor.prepare(actor, dt, p.speed)
  armory.charge(reactor.state.charging ? reactor.state.amount : 0)
  charge -= cost
  const focus =
    controls.shake && actor && !controls.orbit && !scenic && !wet ? melee.combo.focus : 0
  const helmet = follow(
    p,
    dt,
    first || scenic,
    (eye, desired) =>
      Math.min(
        physics.cameraDistance(eye, desired),
        trafficCameraDistance(eye, desired, elapsed),
        canopy.clearance(eye, desired),
        streetscape.clutter.contact.cameraDistance(eye, desired),
      ),
    controls.orbit ? Math.min(controls.distance, 3.07) : controls.distance - 0.42 * focus,
    controls.shake && !scenic && !actor?.previewing,
    controls.orbit,
    controls.orbit ? -p.pitch + 0.018 : controls.tilt,
    controls.orbit ? 0.13 : 0.75,
    controls.orbit || scenic ? 0 : reactor.shoulder,
    focus,
  )
  intro.frame(!!actor)
  // A shortened chase boom can engage auto helmet on the firing frame.
  if (!scenic) displayView(helmet)
  lod(pref.selectedIndex, camera.position, p.speed)
  camera.updateMatrixWorld()
  const motion = {
    ...p,
    boost,
    wet,
    freefall: !!key('KeyG'),
    forward,
    strafe,
    braking: braking || lift.braking,
    hit,
    punch: melee.combo.pose,
    crouch: !!key('KeyC') || cleanup.reaching,
    grip: pickupEnabled() ? cleanup.grip : undefined,
  }
  const recoil = weapons.prepare(actor, dt)
  if (actor) {
    actor.animate(elapsed, dt, motion, helmet, tool, charge, recoil)
    if (scenic) actor.hide()
  }
  weapons.update(dt, helmet)
  reactor.render(actor, p, helmet, !!cost, elapsed)
  if (controls.shake && !scenic) reactor.shake()
  if (controls.shake && melee.combo.shock > 0.005) {
    camera.rotation.x += 0.014 * melee.combo.shock
    camera.rotation.z += (melee.combo.pose?.left ? -0.008 : 0.008) * melee.combo.shock
  }
  lighting(elapsed, camera, pref.selectedIndex, climate.selectedIndex, wet)
  weather(elapsed, camera, pref.selectedIndex === 3)
  streetscape.update(elapsed, camera, pref.selectedIndex, dt)
  cleanup.tick(dt, p, actor, helmet, pickupEnabled(), pref.selectedIndex)
  particles.update(dt, camera, p, previousYSpeed, wasGrounded, actor?.drive.engines, scenic)
  monitor.sample(p, trafficContacts)
  tickCampus(elapsed)
  tickWaterfront(elapsed)
  tickBallardTraffic(elapsed, camera.position)
  const bus = audioBus()
  if (bus && !preparing && bus.context.state === 'running') {
    sounds ??= flightAudio(bus.context, bus.environment)
    sounds.update(freshView ? 0 : dt, p, camera, boost, motion.freefall && !motion.braking)
  }
  canopy(elapsed, camera, pref.selectedIndex)
  lawn(elapsed, camera, pref.selectedIndex)
  charge = Math.min(100, charge + dt * 5)
  el('energy').textContent = Math.floor(charge) + '%'
  el('meter').style.setProperty('--amount', charge + '%')
  el('altLabel').textContent = wet ? 'DEPTH' : 'ALT'
  el('alt').textContent = Math.round(Math.abs(p.y)).toLocaleString()
  el('spd').textContent = String(Math.round(p.speed * 3.6))
  const edge = margin(p)
  el('district').textContent = districtName(p, land(p.x, p.z))
  if (elapsed > noticeUntil) {
    const message = edge.distance < 210 ? 'Map edge · turn ' + edge.direction : ''
    const notice = el('notice')
    if (notice.textContent !== message) {
      notice.classList.remove('destination')
      notice.textContent = message
    }
  }
  visor(motion, helmet && !scenic, (p.y - oldY) / Math.max(0.001, dt), camera)
  compass(p)
  el('hud').classList.toggle('diving', wet)
  el('hud').classList.toggle('on-foot', p.grounded)
  if (wet) el('poi').hidden = true
  else track(camera, target)
  if (elapsed - lastChart > 0.1) {
    const street = wet
      ? 'Bottom ' + (p.y - bedHeight(p.x, p.z)).toFixed(1) + ' m below'
      : land(p.x, p.z)
        ? nearby(p.x, p.z).name
        : ''
    const cross =
      !wet && street && p.y - terrainHeight(p.x, p.z) < 55
        ? streetCorners.nearest(street, p)
        : undefined
    const line = cross ? bladeLabel(cross.name).toUpperCase() + ' · ' + cross.distance + ' m' : ''
    const label = wet ? street : bladeLabel(street).toUpperCase()
    if (el('nearStreet').textContent !== label) el('nearStreet').textContent = label
    if (el('crossStreet').textContent !== line) el('crossStreet').textContent = line
    if (!el('hud').hidden) chart(p, buildings, target, false, physics.mapVersion)
    lastChart = elapsed
  }
  mist(
    elapsed,
    camera.position,
    canvas.height,
    p,
    p.grounded ? actor?.feet : undefined,
    scenic || !actor,
  )
  nativeFrame?.()
  underwater(elapsed, freshView ? 0 : dt, p, actor, pref.selectedIndex, scenic)
  freshView = false
  if (!preparing) draw()
}
function draw() {
  const actor = personal.active()
  renderer.info.reset()
  if (actor && !scenic)
    pilotSky?.(
      elapsed,
      actor.model.position,
      Math.max(0, terrainHeight(p.x, p.z)),
      pref.selectedIndex,
    )
  reflections?.draw(camera, pref.selectedIndex, elapsed)
  renderer.render(scene, camera)
  lens.draw(
    p,
    camera,
    controls.shake && !scenic && !controls.orbit && !actor?.previewing,
    first || !!actor?.hands.visible,
  )
}
// Prepare the chosen spawn, camera, LOD and lighting before compiling. Keep
// the GPU wait out of the physics clock and do not expose a half-ready sim.
await prepare('assets')
await Promise.all([texturesReady(), personal.ready])
if (el('arrival').dataset.opening) intro.prime()
await prepare('shaders')
tick(last + 1000 / 120, true)
scene.updateMatrixWorld()
if (backend.device) {
  camera.coordinateSystem = T.WebGPUCoordinateSystem
  camera.updateProjectionMatrix()
}
await Promise.all([
  renderer.compileAsync(scene, camera),
  pref.selectedIndex >= 2 && reflections?.prepare(camera),
  lens.prepare(),
])
// Three defers attribute discovery and shader diagnostics until the first
// draw, including for precompiled materials. Finish that work while the
// loading screen is up, before the first jet wake, landing and water pass.
if (renderer instanceof T.WebGLRenderer)
  for (const program of renderer.info.programs ?? []) program.getUniforms()
await prepare('frame')
draw()
await firstFrame(backend)
await new Promise(requestAnimationFrame)
// Shader compilation includes the extra reflection and lens passes. The
// first-frame fence also covers lazy compilation and texture uploads.
performance.mark('emerald:ready')
if (el('arrival').dataset.opening) intro.begin()
else intro.end()
last = performance.now()
if (import.meta.env.DEV && new URLSearchParams(location.search).has('qa')) {
  Object.assign(window, {
    sim: {
      intro,
      audioBus,
      camera,
      scene,
      renderer,
      lens,
      physics,
      launchers: weapons.launchers,
      reactor,
      lift,
      particles,
      visits,
      pedestrianCoverage,
      pedestrianTargets,
      vehicleTargets: () => [...streetCars.visible, ...bridgeCars.visible],
      melee: melee.combo,
      trafficContacts,
      cleanup,
      clutter: streetscape.clutter,
      buildings,
      p,
      controls,
      pref,
      climate,
      view,
      resize,
      home,
      say,
      fire,
      get suit() {
        return personal.active()
      },
      personal,
      grid,
      terrainHeight,
      pavementHeight,
      viewpoints,
      select,
    },
  })
}
await renderer.setAnimationLoop((now: number) => tick(now))
