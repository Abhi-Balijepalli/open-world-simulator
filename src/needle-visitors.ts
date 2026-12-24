import * as T from 'three'
import { campus } from './campus-sites'
import { Fleet, StreetKit } from './urbanKit'
import { wardrobe, denim, dress } from './urbanWalkers'
import { random } from './world'

function guest(index: number, far: boolean) {
  const { coat, skin, trim } = wardrobe[index]
  const kit = new StreetKit(coat)
  dress(kit, index, far)
  const photo = index === 0,
    folded = index === 2
  const trouser = denim[index % 2]
  const up = new T.Vector3(0, 1, 0)
  const joint = new T.SphereGeometry(0.5, far ? 5 : 9, far ? 3 : 6)
  function limb(c: number, a: T.Vector3, b: T.Vector3, start: number, end: number) {
    const axis = b.clone().sub(a)
    const g = new T.CylinderGeometry(end, start, axis.length() + 0.034, far ? 5 : 9)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, axis.normalize()))
    const mid = a.clone().lerp(b, 0.5)
    kit.add(g, c, mid.x, mid.y, mid.z, 1, 1, 1, 0.85)
  }
  for (const s of [-1, 1]) {
    const hip = new T.Vector3(0.094 * s, 0.918, 0)
    const knee = new T.Vector3(0.12 * s, 0.505, 0.043 * s - 0.026)
    const foot = new T.Vector3(0.137 * s, 0.09, 0.094 * s)
    limb(trouser, hip, knee, 0.098, 0.078)
    limb(trouser, knee, foot, 0.077, 0.056)
    kit.add(joint, 0x302d2a, foot.x, 0.072, foot.z - 0.05, 0.141, 0.138, 0.29)
    if (!far) kit.box(0xc8bdad, foot.x, 0.016, foot.z - 0.05, 0.12, 0.032, 0.23)
    const shoulder = new T.Vector3(0.206 * s, 1.331, 0)
    const elbow = new T.Vector3(
      0.246 * s,
      photo ? 1.236 : 1.041,
      photo ? -0.257 : folded ? -0.1 : 0.012,
    )
    const hand = photo
      ? new T.Vector3(0.075 * s, 1.531, -0.396)
      : folded
        ? new T.Vector3(-0.08 * s, 1.17 + 0.054 * s, -0.209)
        : new T.Vector3(0.24 * s, 0.751, -0.102)
    limb(coat, shoulder, elbow, 0.087, 0.069)
    limb(coat, elbow, hand, 0.073, 0.049)
    kit.add(joint, coat, shoulder.x, shoulder.y, 0, 0.176, 0.163, 0.176)
    kit.add(joint, coat, elbow.x, elbow.y, elbow.z, 0.15, 0.137, 0.143)
    kit.add(joint, skin, hand.x, hand.y - (photo ? 0 : 0.04), hand.z, 0.081, 0.131, 0.095)
  }
  if (photo) {
    kit.box(0x242528, 0, 1.553, -0.413, 0.168, 0.082, 0.014, 0.3)
    if (!far) kit.box(0xb5e4ea, 0, 1.553, -0.404, 0.149, 0.065, 0.006, 0.24, 1)
  }
  if (!far && index === 1) kit.box(trim, 0.068, 1.29, -0.154, 0.078, 0.044, 0.009)
  return kit
}

export function visitors(scene: T.Scene) {
  const rand = random(19620421)
  const center = new T.Vector3(0, campus.needle.base + 157.63, 0)
  const guests: {
    pos: T.Vector3
    yaw: number
    index: number
    scale: T.Vector3
    phase: number
    dye: T.Color
  }[] = []
  const palette = [
    0x88524d, 0x393c40, 0x455972, 0xe8bd66, 0x484c42, 0xb75e4a, 0xadbec0, 0x366263, 0xc5ad95,
    0x344969,
  ]
  const color = random(450)
  // Choose small groups between benches. Keep the downtown-facing arrival
  // position and its camera path free, including the walk out to the glass.
  for (let i = 0; i < 26; i++) {
    const a = ((i + 0.46 + 0.45 * (rand() - 0.5)) * Math.PI * 2) / 26
    const n = 1 + Math.floor(rand() * 2.6)
    const style = Math.floor(rand() * wardrobe.length)
    for (let k = 0; k < n; k++) {
      const delta = k - (n - 1) * 0.5
      const angle = a + 0.055 * delta
      if (Math.abs(angle - 1.505) < 0.155) continue
      const index = (style + k) % wardrobe.length
      const r = 14.83 + rand() * 1.15
      const pos = new T.Vector3(Math.cos(angle) * r, center.y, Math.sin(angle) * r)
      const turn = index === 0 ? 0.02 : 0.84 * delta + (rand() - 0.5) * 1.35
      const yaw = -angle - Math.PI / 2 + turn
      const scale = new T.Vector3().setScalar(wardrobe[index].fit * (0.94 + 0.11 * rand()))
      const base = new T.Color(wardrobe[index].coat)
      const dye = new T.Color(palette[Math.floor(color() * palette.length)])
      dye.setRGB(dye.r / base.r, dye.g / base.g, dye.b / base.b)
      guests.push({ pos, yaw, index, scale, phase: rand() * 6.28, dye })
    }
  }
  // The city shadow atlas spans hundreds of metres. Give each pair of
  // shoes a soft local contact patch even when the sun is behind the tower.
  const footfall = new T.PlaneGeometry(0.97, 0.74).rotateX(-Math.PI / 2)
  const shadow = new T.MeshBasicMaterial({
    color: 0x101018,
    opacity: 0.55,
    transparent: true,
    depthWrite: false,
  })
  shadow.onBeforeCompile = (shader) => {
    shader.defines = { ...shader.defines, USE_UV: '' }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      diffuseColor.a *= 1.-smoothstep(.05,.5,distance(vUv,vec2(.5)));
      #include <opaque_fragment>
    `,
    )
  }
  const contacts = new T.InstancedMesh(footfall, shadow, guests.length)
  guests.forEach(({ pos, yaw }, i) => {
    contacts.setMatrixAt(
      i,
      new T.Matrix4().makeRotationY(yaw).setPosition(pos.x, pos.y + 0.006, pos.z),
    )
  })
  contacts.name = 'Observation deck contact shadows'
  scene.add(contacts)
  const groups = wardrobe.map((_, i) => {
    const f = new Fleet('Observation deck visitors', guest(i, false), 365, false, guest(i, true))
    f.mount(scene, guests.filter((g) => g.index === i).length)
    return f
  })
  const pivot = new T.Euler(0, 0, 0, 'YXZ'),
    rotation = new T.Quaternion(),
    pose = new T.Matrix4()
  let visible = false,
    last = -Infinity
  return (t: number, camera: T.Camera, quality: number) => {
    const d = camera.position.distanceTo(center)
    const inside = d < [130, 235, 365, 460][quality]
    contacts.visible = inside && d < 110
    if (!inside && !visible) return
    if (inside && visible && t - last < (d < 110 ? 0.04 : 0.25)) return
    visible = inside
    last = t
    for (const group of groups) group.refresh(camera, quality, true)
    if (!visible) return
    for (const { pos, yaw, scale, index, phase, dye } of guests) {
      const lean = 0.017 * Math.sin(t * 0.91 + phase)
      pivot.set(0, yaw + 0.075 * Math.sin(t * 0.61 + phase), lean)
      pose.compose(pos, rotation.setFromEuler(pivot), scale)
      groups[index].move(pose, undefined, dye)
    }
  }
}
