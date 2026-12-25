import { palmAim } from './palmAim'
import { overdrivePose } from './overdrivePose'
import { lightPilot } from './pilotLighting'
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
  const boots = markers.slice(0, 2).map(() => {
    const origin = new T.Group()
    rig.add(origin)
    exhaust.nozzle(origin)
    return origin
  })
  const feet = [new T.Vector3(), new T.Vector3()]
  const palms = [new T.Vector3(), new T.Vector3()]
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
    const brace = core.prepare(dt)
    aim.prepare()
    const pose = mixer.tick(dt, p, brace)
    rig.position.set(p.x, p.y, p.z)
    rig.rotation.set(pose.pitch, -p.yaw, pose.roll, 'YXZ')
    aim.tick(dt)
    core.pose(p)
    rig.updateMatrixWorld(true)
    core.locate()
    for (let i = 0; i < 2; i++) {
      feet[i].setFromMatrixPosition(markers[i].matrixWorld)
      palms[i].setFromMatrixPosition(markers[2 + i].matrixWorld)
    }
    if (first) {
      hands.update(time, tool, charge, Math.max(shot, brace * 0.52), p.speed)
      return
    }
    localMatrix.copy(rig.matrixWorld).invert()
    const stabilization = p.grounded || p.wet ? 0 : core.stabilizer
    boots.forEach((holder, i) => {
      holder.position.copy(feet[i]).applyMatrix4(localMatrix)
      holder.rotation.set(
        pose.cruise * Math.PI * 0.5 + stabilization * 0.27,
        0,
        stabilization * (i ? -0.25 : 0.25),
      )
    })
    pose.airPower *= 1 + 0.46 * stabilization
    exhaust.burn(time, pose, p)
  }
  return {
    model: rig,
    overdrive: core.overdrive,
    emitter: core.emitter,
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
      core.reset()
      aim.reset()
      mixer.reset()
    },
    play(name: string) {
      core.reset()
      aim.reset()
      mixer.play(name)
    },
    get previewing() {
      return mixer.previewing
    },
    hide() {
      rig.visible = hands.group.visible = false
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
  async function install(bytes: Promise<ArrayBuffer>, name: string) {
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
      credit.hidden = false
      status.textContent = name + ' • ' + asset.animations.length + ' motions • local only'
      preview.hidden = false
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
  // Only the local Vite server can offer an automatic pack. A static build
  // accepts a user-selected file for the current session without uploading it.
  const local = document.querySelector<HTMLMetaElement>('meta[name=local-suit]')?.content
  if (
    local &&
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
    !(import.meta.env.DEV && new URLSearchParams(location.search).has('manual'))
  ) {
    reload.hidden = false
    const loadPack = () =>
      install(
        fetch(local, { cache: 'no-store' }).then((r) => {
          if (!r.ok) throw new Error('Choose your local GLB or retry the link')
          return r.arrayBuffer()
        }),
        'DeltaPilot.glb',
      )
    reload.onclick = () => void loadPack()
    void loadPack()
  } else {
    status.textContent = 'Choose your GLB to see the suit and gauntlets.'
    file.closest('details')!.open = true
  }
  return {
    active: () => suit,
    motions,
    reset() {
      motions.selectedIndex = 0
      suit?.reset()
    },
  }
}
