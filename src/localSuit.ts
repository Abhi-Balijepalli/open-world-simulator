import { lightPilot } from './pilotLighting'
import * as T from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { flightMixer, type SuitFrame } from './suitMotion'
import { steelHands } from './steelHands'
import { jets } from './armor'
import { sole } from './world'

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

// Broad sky and high-rise reflections on very metallic personal assets.
// Use view-space light shapes for legible highlights on the shaded side
// of the suit without adding a lamp to every material in Seattle.
function visorFill(mat: T.Material) {
  if (!(mat instanceof T.MeshStandardMaterial)) return
  mat.customProgramCacheKey = () => 'powered-finish'
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 eye=normalize(vViewPosition);
      vec3 r=reflect(-eye,normal);
      float edge=pow(1.-max(0.,dot(eye,normal)),3.);
      float cool=pow(max(0.,dot(r,normalize(vec3(-.74,.54,.37)))),9.);
      float warm=pow(max(0.,dot(r,normalize(vec3(.49,.77,.53)))),17.);
      float window=smoothstep(.87,.985,abs(r.x))*smoothstep(-.6,.34,r.y);
      float keyLight=max(0.,dot(normal,normalize(vec3(-.42,.78,1.))));
      vec3 polished=mix(vec3(.075), diffuseColor.rgb,metalnessFactor);
      vec3 skyBounce=vec3(.69,.82,1.)*(.11+.24*keyLight)+vec3(.16,.091,.053);
      float gold=smoothstep(.36,.80,diffuseColor.r)*smoothstep(.11,.36,diffuseColor.g);
      outgoingLight+=diffuseColor.rgb*skyBounce*(1.-.58*gold);
      vec3 buildings=(vec3(.7,.86,1.)*(cool*1.21+window*.88)+vec3(1.,.8,.58)*warm*1.92);
      outgoingLight+=(polished+.082)*buildings*(1.-roughnessFactor*.68)*(1.-.27*gold);
      outgoingLight+=vec3(.087,.115,.164)*edge;
      #include <opaque_fragment>
    `,
    )
  }
}

function character(camera: T.PerspectiveCamera, asset: GLTF) {
  const body = asset.scene
  const mixer = flightMixer(body, asset.animations)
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
  // A skinned mesh changes shape as the pilot goes prone. The pilot is
  // already hidden explicitly in helmet and scenery views.
  body.traverse((m) => {
    if (m instanceof T.Mesh) {
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) visorFill(mat)
      m.frustumCulled = false
      m.receiveShadow = true
    }
  })
  lightPilot(body, hands.group)
  const exhaust = jets()
  const boots = markers.slice(0, 2).map(() => {
    const origin = new T.Group()
    rig.add(origin)
    exhaust.nozzle(origin, 0, 0.86, 0.37)
    return origin
  })
  const shotPoint = new T.Vector3()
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
    const pose = mixer.tick(dt, p)
    rig.position.set(p.x, p.y, p.z)
    rig.rotation.set(pose.pitch, -p.yaw, pose.roll, 'YXZ')
    if (first) {
      hands.update(time, tool, charge, shot, p.speed)
      return
    }
    rig.updateMatrixWorld(true)
    localMatrix.copy(rig.matrixWorld).invert()
    boots.forEach((holder, i) => {
      holder.position.setFromMatrixPosition(markers[i].matrixWorld).applyMatrix4(localMatrix)
      holder.rotation.x = pose.cruise * Math.PI * 0.5
    })
    exhaust.burn(time, pose.airPower, pose.sprint)
    shotPoint.setFromMatrixPosition(markers[left ? 2 : 3].matrixWorld)
  }
  return {
    model: rig,
    hands: hands.group,
    animate,
    shotPoint,
    shoot(wave: boolean) {
      left = wave ? !left : false
      mixer.shoot(left)
    },
    get state() {
      return mixer.state
    },
    reset: mixer.reset,
    play: mixer.play,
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

export function localSuit(camera: T.PerspectiveCamera, scene: T.Scene) {
  const choice = document.querySelector<HTMLSelectElement>('#character')!
  const file = document.querySelector<HTMLInputElement>('#characterFile')!
  const status = document.querySelector<HTMLElement>('#characterStatus')!
  const credit = document.querySelector<HTMLElement>('#characterCredit')!
  const label = document.querySelector<HTMLElement>('#characterNotice')!
  const preview = document.querySelector<HTMLElement>('#clipPreview')!
  const motions = document.querySelector<HTMLSelectElement>('#clips')!
  const reload = document.querySelector<HTMLButtonElement>('#reloadSuit')!
  const custom = choice.options[1]
  let suit: ReturnType<typeof character> | undefined
  const active = () => (choice.value === 'local' ? suit : undefined)
  function change() {
    preview.hidden = !active()
    motions.selectedIndex = 0
    suit?.hide()
    suit?.reset()
    try {
      localStorage.setItem('emerald.suit', choice.value)
    } catch {}
  }
  choice.onchange = change
  async function install(bytes: Promise<ArrayBuffer>, name: string, select: boolean) {
    status.textContent = 'Loading ' + name + '…'
    file.disabled = reload.disabled = true
    let asset: GLTF | undefined
    try {
      asset = await parseSuit(await bytes)
      const previousClip = suit?.previewing ? motions.value : ''
      const next = character(camera, asset)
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
      custom.disabled = false
      custom.text = name.replace(/\.glb$/i, '')
      if (select) choice.value = 'local'
      change()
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
    if (f) void install(f.arrayBuffer(), f.name, true)
  }
  // Only the local Vite server can offer an automatic pack. A static build
  // accepts a user-selected file for the current session without uploading it.
  const local = document.querySelector<HTMLMetaElement>('meta[name=local-suit]')?.content
  if (
    local &&
    ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
    new URLSearchParams(location.search).get('suit') !== 'original'
  ) {
    let selected = true
    try {
      selected = localStorage.getItem('emerald.suit') !== 'original'
    } catch {}
    reload.hidden = false
    const loadPack = (activate: boolean) =>
      install(
        fetch(local, { cache: 'no-store' }).then((r) => {
          if (!r.ok) throw new Error('Local suit unavailable')
          return r.arrayBuffer()
        }),
        'steel-man-mock.glb',
        activate,
      )
    reload.onclick = () => void loadPack(true)
    void loadPack(selected)
  }
  return {
    active,
    motions,
    reset() {
      motions.selectedIndex = 0
      suit?.reset()
    },
  }
}
