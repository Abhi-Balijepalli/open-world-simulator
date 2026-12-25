import { jetWake } from './jetWake'
import { fetchPilot, linkedMedia, releaseMedia } from './releaseMedia'
import { thrustVector } from './thrustVector'
import { palmAim } from './palmAim'
import { overdrivePose } from './overdrivePose'
import { jetLights, lightPilot } from './pilotLighting'
import * as T from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { flightMixer, type SuitFrame } from './suitMotion'
import { steelHands } from './steelHands'
import { jets } from './thrusters'
import { sole, land } from './world'
import { pavementHeight } from './urbanSurface'

async function parseSuit(data: ArrayBuffer) {
  const header = new DataView(data)
  if (
    data.byteLength < 20 ||
    header.getUint32(0, true) !== 0x46546c67 ||
    header.getUint32(4, true) !== 2 ||
    header.getUint32(8, true) !== data.byteLength
  )
    throw new Error('Choose a self-contained GLB 2 file')
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ])
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!/^(blob:|data:)/.test(url)) throw new Error('Embed all textures in the suit file')
    return url
  })
  return new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '')
}

function disposeMeshes(...groups: T.Object3D[]) {
  const materials = new Set<T.Material>(),
    maps = new Set<T.Texture>()
  for (const root of groups) {
    root.removeFromParent()
    root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      o.geometry.dispose()
      if (o instanceof T.SkinnedMesh) o.skeleton.dispose()
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
    })
  }
  for (const m of materials) {
    for (const v of Object.values(m)) if (v instanceof T.Texture) maps.add(v)
    m.dispose()
  }
  for (const t of maps) {
    t.dispose()
    t.image?.close?.()
  }
}

function character(camera: T.PerspectiveCamera, asset: GLTF) {
  const body = asset.scene
  const mixer = flightMixer(body, asset.animations)
  const aim = palmAim(body, camera)
  const dual = asset.animations.some((a) => a.name === 'DualFire')
  const markers = ['Jet_L', 'Jet_R', 'Palm_L', 'Palm_R'].map((name) => {
    const o = body.getObjectByName(name)
    if (!o) throw new Error('Missing joint ' + name)
    return o
  })
  const rig = new T.Group()
  rig.name = 'Local powered armor'
  rig.visible = false
  const hips = body.getObjectByName('Hips')
  if (!hips || hips.getWorldPosition(new T.Vector3()).y < 0.001)
    throw new Error('Missing hips in the Delta bind pose')
  const hands = steelHands(camera, body)
  hands.group.visible = false
  rig.add(body)
  const height = hips.getWorldPosition(new T.Vector3()).y
  const scale = sole / height
  body.scale.multiplyScalar(scale)
  body.position.y = -sole
  const core = overdrivePose(body, camera)
  // A skinned mesh changes shape as the pilot goes prone. The pilot is
  // already hidden explicitly in helmet and scenery views.
  body.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.frustumCulled = false
      m.receiveShadow = true
    }
  })
  lightPilot(body, hands.group)
  const exhaust = jets((x, z) => (land(x, z) ? pavementHeight(x, z) : NaN))
  const drive = thrustVector()
  const wake = jetWake(rig)
  const nozzles = markers.map((_, i) => {
    const origin = new T.Group()
    rig.add(origin)
    exhaust.nozzle(origin, i < 2 ? 'boot' : 'palm')
    return origin
  })
  const knees = ['Shin_L', 'Shin_R'].map((name) => body.getObjectByName(name))
  const joints = [new T.Vector3(), new T.Vector3()]
  const sources = markers.map(() => new T.Vector3())
  const feet = sources.slice(0, 2),
    palms = sources.slice(2)
  const punchPoint = new T.Vector3()
  const fists = ['L', 'R'].map((s) => body.getObjectByName('Hand_' + s))
  const down = new T.Vector3(0, -1, 0),
    axis = new T.Vector3()
  // Helmet gauntlets use a separate projection, with precisely the same
  // palm sockets the player sees when firing. Vent forward on braking.
  const counter = jets(() => NaN)
  const vents = hands.muzzles.map((_, i) => {
    const vent = new T.Group()
    hands.group.add(vent)
    counter.nozzle(vent, 'palm')
    return vent
  })
  const counterLevels = [0, 0]
  let left = false
  const localMatrix = new T.Matrix4()
  function animate(
    time: number,
    dt: number,
    p: SuitFrame,
    first: boolean,
    tool: number,
    charge: number,
    shot: number,
  ) {
    rig.visible = !first
    hands.group.visible = first
    const striking = mixer.previewing ? undefined : p.punch
    if (striking) {
      core.reset()
      aim.reset()
      shot = 0
    }
    const brace = core.prepare(dt)
    aim.prepare()
    const pose = mixer.tick(dt, p, brace)
    rig.position.set(p.x, p.y, p.z)
    rig.rotation.set(pose.pitch, -p.yaw + pose.yawOffset, pose.roll, 'YXZ')
    aim.tick(dt)
    core.pose(p)
    rig.updateMatrixWorld(true)
    core.locate()
    for (let i = 0; i < 4; i++) sources[i].setFromMatrixPosition(markers[i].matrixWorld)
    if (striking) {
      const index = striking.left ? 0 : 1
      const wrist = fists[index]
      if (wrist) punchPoint.set(0, 0.135, -0.029).applyMatrix4(wrist.matrixWorld)
      else punchPoint.copy(palms[index])
    }
    for (let i = 0; i < 2; i++) {
      const knee = knees[i]
      if (knee) joints[i].setFromMatrixPosition(knee.matrixWorld)
      else joints[i].copy(feet[i])
    }
    drive.update(dt, p, pose, sources, joints, core.stabilizer, shot, mixer.previewing)
    if (striking) for (let i = 2; i < 4; i++) drive.engines[i].level = drive.levels[i] = 0
    wake.update(dt, time, camera, p, drive.engines)
    if (first) {
      jetLights[0].w = jetLights[1].w = 0
      const braking = drive.retro * Number(drive.levels[2] > 0 && !p.wet)
      hands.update(time, tool, charge, Math.max(shot, brace * 0.52), p.speed, p, braking)
      for (let i = 0; i < 2; i++) {
        const vent = vents[i]
        vent.position.copy(hands.muzzles[i])
        vent.quaternion.setFromUnitVectors(
          down,
          axis.set(i === 0 ? -0.55 : 0.55, 0.18, -1).normalize(),
        )
        counterLevels[i] = drive.levels[i + 2] * braking
        const light = jetLights[i + 2]
        axis.multiplyScalar(0.084).add(vent.position).applyMatrix4(camera.matrixWorld)
        light.set(axis.x, axis.y, axis.z, counterLevels[i])
      }
      counter.burn(time, pose, p, counterLevels)
      return
    }
    localMatrix.copy(rig.matrixWorld).invert()
    for (let i = 0; i < 4; i++) {
      const engine = drive.engines[i],
        holder = nozzles[i]
      axis.copy(engine.position).addScaledVector(engine.axis, i < 2 ? 0.115 : 0.072)
      jetLights[i].set(axis.x, axis.y, axis.z, engine.level)
      holder.position.copy(engine.position).applyMatrix4(localMatrix)
      holder.quaternion.setFromUnitVectors(
        down,
        axis.copy(engine.axis).transformDirection(localMatrix),
      )
    }
    exhaust.burn(time, pose, p, drive.levels)
  }
  return {
    model: rig,
    drive,
    overdrive: core.overdrive,
    emitter: core.emitter,
    punchPoint,
    inlays: core.inlays,
    feet,
    hands: hands.group,
    animate,
    palms,
    muzzles: hands.muzzles,
    dual,
    get activePalm() {
      return left ? 0 : 1
    },
    shoot(wave: boolean) {
      left = wave ? !left : false
      if (dual) aim.fire()
      mixer.shoot(left)
    },
    get state() {
      return mixer.state
    },
    reset() {
      punchPoint.set(0, 0, 0)
      wake.reset()
      drive.reset()
      hands.reset()
      core.reset()
      aim.reset()
      mixer.reset()
    },
    play(name: string) {
      wake.reset()
      drive.reset()
      hands.reset()
      core.reset()
      aim.reset()
      mixer.play(name)
    },
    get previewing() {
      return mixer.previewing
    },
    hide() {
      rig.visible = hands.group.visible = false
      wake.reset()
    },
    dispose() {
      mixer.dispose()
      disposeMeshes(rig, hands.group)
    },
  }
}

export function localSuit(camera: T.PerspectiveCamera, scene: T.Scene, native = false) {
  const file = document.querySelector<HTMLInputElement>('#characterFile')!
  const status = document.querySelector<HTMLElement>('#characterStatus')!
  const credit = document.querySelector<HTMLElement>('#characterCredit')!
  const label = document.querySelector<HTMLElement>('#characterNotice')!
  const preview = document.querySelector<HTMLElement>('#clipPreview')!
  const motions = document.querySelector<HTMLSelectElement>('#clips')!
  const reload = document.querySelector<HTMLButtonElement>('#reloadSuit')!
  let suit: ReturnType<typeof character> | undefined
  async function install(bytes: Promise<ArrayBuffer>, name: string, included = false) {
    status.textContent = 'Loading ' + name + '…'
    file.disabled = reload.disabled = true
    let asset: GLTF | undefined
    try {
      asset = await parseSuit(await bytes)
      const previousClip = suit?.previewing ? motions.value : ''
      const convert = native ? (await import('./nativePilot')).nativePilot : undefined
      const next = character(camera, asset)
      convert?.(next.model, next.hands)
      suit?.dispose()
      scene.add(next.model)
      suit = next
      motions.replaceChildren(
        new Option('Gameplay', ''),
        ...asset.animations.map((a) => new Option(a.name, a.name)),
      )
      const rights = asset.asset.copyright
      label.textContent = typeof rights === 'string' ? rights : 'Local file • no license metadata'
      credit.hidden = included
      status.textContent =
        name +
        ' • ' +
        asset.animations.length +
        ' motions • ' +
        (included ? 'included suit' : 'local only')
      // The motion picker is a local rig inspection tool. Gameplay still
      // uses the complete animation set and the N / Shift+N shortcuts.
      preview.hidden = !(import.meta.env.DEV && new URLSearchParams(location.search).has('qa'))
      motions.selectedIndex = 0
      if (previousClip && asset.animations.some((c) => c.name === previousClip)) {
        motions.value = previousClip
        next.play(previousClip)
      }
    } catch (err) {
      if (asset) disposeMeshes(asset.scene)
      status.textContent = err instanceof Error ? err.message : 'Cannot load this suit'
    } finally {
      file.disabled = reload.disabled = false
      file.value = ''
    }
  }
  file.onchange = () => {
    const f = file.files?.[0]
    if (f) void install(f.arrayBuffer(), f.name)
  }
  let ready = Promise.resolve()
  const linked = linkedMedia('suit')
  if (linked) {
    const included = !!releaseMedia('suit')
    reload.hidden = false
    if (included) {
      reload.textContent = 'Restore DeltaPilot'
      file.closest('details')!.querySelector('summary')!.textContent = 'Change suit'
    }
    const loadPack = () => install(fetchPilot(linked), 'DeltaPilot.glb', included)
    reload.onclick = () => void loadPack()
    ready = loadPack()
  } else {
    status.textContent = 'Choose your GLB to see the suit and gauntlets.'
    file.closest('details')!.open = true
  }
  return {
    ready,
    active: () => suit,
    motions,
    reset() {
      motions.selectedIndex = 0
      suit?.reset()
    },
  }
}
