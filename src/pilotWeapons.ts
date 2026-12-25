import * as T from 'three'
import { shoulderJets } from './shoulderJets'
import type { damage } from './damage'
import type { localSuit } from './localSuit'
import type { WeaponCue } from './weaponAudio'

type Pilot = ReturnType<ReturnType<typeof localSuit>['active']>
const axis = new T.Vector3(0, 0, 1)

// Keep the two emitters at the moving palm joints while the far end stays
// on the point hit at discharge. The helmet uses its own camera-space rig.
function beams(camera: T.PerspectiveCamera) {
  const tube = new T.CylinderGeometry(1, 1, 1, 12, 1, true).rotateX(Math.PI / 2)
  const core = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  })
  const halo = core.clone()
  // From directly behind, the forearms hide most of the beams. A brief
  // depth-tested corona spills past the fingers at the real muzzle position.
  const corona = new T.RingGeometry(0, 0.5, 32, 10)
  const colors = []
  const points = corona.getAttribute('position')
  for (let i = 0; i < points.count; i++) {
    const r = 2 * Math.hypot(points.getX(i), points.getY(i))
    const light = (1 - r) * (1.8 * Math.exp(-23 * r * r) + 0.47 * Math.exp(-3.5 * r * r))
    colors.push(light, light, light)
  }
  corona.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const flash = core.clone()
  flash.vertexColors = true
  flash.fog = false
  const pair = [-1, 1].map((side) => {
    const g = new T.Group()
    g.name = side < 0 ? 'Left palm pulse' : 'Right palm pulse'
    g.visible = false
    const glow = new T.Mesh(tube, halo)
    glow.scale.set(3.6, 3.6, 1)
    g.add(glow, new T.Mesh(tube, core))
    const flare = new T.Mesh(corona, flash)
    flare.visible = false
    camera.add(g, flare)
    return { beam: g, flare }
  })
  const end = new T.Vector3(),
    origin = new T.Vector3(),
    dir = new T.Vector3()
  return (actor: Pilot, helmet: boolean, tool: number, hit: T.Vector3, life: number) => {
    const strength = T.MathUtils.smoothstep(life, 0, 0.12)
    const radius = (tool === 1 ? 0.043 : 0.012) * Math.sqrt(strength)
    core.color.set(tool === 1 ? 0xffdd90 : 0xc1efff)
    halo.color.set(tool === 1 ? 0xff6e1b : 0x238dff)
    core.opacity = strength
    halo.opacity = 0.22 * strength
    camera.worldToLocal(end.copy(hit))
    flash.color.copy(halo.color).lerp(core.color, 0.29).multiplyScalar(1.8)
    flash.opacity = strength * strength
    pair.forEach(({ beam, flare }, i) => {
      beam.visible = life > 0 && end.z < -0.1 && (actor?.dual || i === (actor?.activePalm ?? 1))
      flare.visible = beam.visible && !!actor && !helmet
      if (!beam.visible) return
      if (!actor) origin.set(0.34, -0.23, -0.9)
      else if (helmet) origin.copy(actor.muzzles[i])
      else camera.worldToLocal(origin.copy(actor.palms[i]))
      flare.position.copy(origin)
      flare.scale.setScalar((tool === 1 ? 0.92 : 0.7) * (1.22 - 0.22 * strength))
      beam.position.lerpVectors(origin, end, 0.5)
      beam.scale.set(radius, radius, dir.subVectors(end, origin).length())
      beam.quaternion.setFromUnitVectors(axis, dir.normalize())
    })
  }
}

export function pilotWeapons(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  physics: ReturnType<typeof damage>,
  say: (message: string) => void,
  cue?: WeaponCue,
) {
  const draw = beams(camera),
    launchers = shoulderJets(scene, cue)
  const target = new T.Vector3()
  let cooldown = 0,
    windup = 0,
    flash = 0,
    equipped = 0,
    deploying = false,
    pilot: Pilot
  function reset() {
    cooldown = windup = flash = 0
    deploying = false
    launchers.reset()
    draw(undefined, false, 0, target, 0)
  }
  function track(actor: Pilot) {
    if (actor === pilot) return
    reset()
    pilot = actor
  }
  function shoot(actor: Pilot, tool: number) {
    track(actor)
    if (tool === 2) {
      cooldown = 0.3
      cue?.('scanner', 1)
      say(physics.use(camera, tool))
      return
    }
    actor?.shoot(tool === 1)
    equipped = tool
    windup = actor?.dual ? 0.224 : 0.008
    cooldown = windup + 0.211
  }
  function deploy(actor: Pilot) {
    track(actor)
    if (!actor) return say('Load a local pilot in Settings')
    if (deploying || launchers.cooldown) return say('Shoulder jets • reloading')
    // Inspection and clip preview place the camera in front of the pilot.
    // Wait for chase to restore the reticle before acquiring a target.
    deploying = true
  }
  function prepare(actor: Pilot, dt: number) {
    track(actor)
    launchers.prepare()
    if (deploying && actor) {
      deploying = false
      say(
        launchers.launch(actor.model, physics.aim(camera))
          ? 'Shoulder jets • deployed'
          : 'No compatible launcher joints',
      )
    }
    cooldown = Math.max(0, cooldown - dt)
    flash = Math.max(0, flash - dt)
    if (windup > 0) {
      windup = Math.max(0, windup - dt)
      if (!windup) {
        flash = 0.21
        const shot = equipped === 1 ? 'blast' : 'pulse'
        // The paired emitters share one target and one damage event.
        if (actor?.dual) {
          cue?.(shot, 0.7, undefined, -1)
          cue?.(shot, 0.7, undefined, 1)
        } else cue?.(shot, 1, undefined, actor?.activePalm === 0 ? -1 : 1)
        say(physics.use(camera, equipped, target))
      }
    }
    return windup ? 0.12 : flash / 0.21
  }
  function update(dt: number, helmet: boolean) {
    launchers.tick(dt, physics.projectile)
    draw(pilot, helmet, equipped, target, flash - 0.064)
  }
  return {
    launchers,
    shoot,
    deploy,
    prepare,
    update,
    reset,
    get ready() {
      return cooldown <= 0 && !deploying
    },
  }
}
