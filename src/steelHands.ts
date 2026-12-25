import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { punchCycle, type Punch, type Grip } from './punchPose.ts'

const { clamp, smoothstep, damp } = T.MathUtils
type Side = 'L' | 'R'
const digits = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']

// Extract just the faces belonging to this arm, preserving UV seams, normals
// and the source wrist blend. The original model, textures and rig stay live
// and untouched for the other camera.
function subset(g: T.BufferGeometry, mapping: Int16Array) {
  const { position, skinIndex, skinWeight } = g.attributes
  if (!position || !skinIndex || !skinWeight) return
  const count = position.count
  const coverage = new Float32Array(count)
  let active = false
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 4; j++) {
      if (mapping[skinIndex.getComponent(i, j)] >= 0) coverage[i] += skinWeight.getComponent(i, j)
    }
    if (coverage[i] > 0.5) active = true
  }
  if (!active) return
  const mapped = new Uint32Array(count)
  const vertices: number[] = [],
    index: number[] = []
  const remap = (i: number) => {
    if (!mapped[i]) mapped[i] = vertices.push(i)
    return mapped[i] - 1
  }
  const faces = g.index?.array
  for (let i = 0; i < (faces?.length ?? count); i += 3) {
    const a = faces?.[i] ?? i,
      b = faces?.[i + 1] ?? i + 1,
      c = faces?.[i + 2] ?? i + 2
    if (coverage[a] + coverage[b] + coverage[c] < 1.5) continue
    index.push(remap(a), remap(b), remap(c))
  }
  if (!index.length) return
  const shell = new T.BufferGeometry()
  for (const key of ['position', 'normal', 'tangent', 'uv', 'uv1', 'color']) {
    const attr = g.attributes[key]
    if (!attr) continue
    const size = attr.itemSize,
      values = new Float32Array(size * vertices.length)
    vertices.forEach((v, i) => {
      for (let j = 0; j < size; j++) values[i * size + j] = attr.getComponent(v, j)
    })
    shell.setAttribute(key, new T.BufferAttribute(values, size))
  }
  const joints = new Uint16Array(vertices.length * 4),
    weights = new Float32Array(vertices.length * 4)
  vertices.forEach((v, i) => {
    // Preserve all four original influences across each knuckle. At an
    // elbow seam omit upper-arm weights and normalize the retained ones.
    if (!coverage[v]) {
      weights[4 * i] = 1
      return
    }
    for (let j = 0; j < 4; j++) {
      const joint = mapping[skinIndex.getComponent(v, j)]
      if (joint < 0) continue
      joints[4 * i + j] = joint
      weights[4 * i + j] = skinWeight.getComponent(v, j) / coverage[v]
    }
  })
  shell.setAttribute('skinIndex', new T.BufferAttribute(joints, 4))
  shell.setAttribute('skinWeight', new T.BufferAttribute(weights, 4))
  shell.setIndex(index)
  return shell
}

// Reframe the supplied bind axes as -Z along the arm, +Y on the back
// of the hand. In particular this keeps the two thumbs on the inside.
function cameraFrame(bind: T.Matrix4, back: T.Vector3) {
  const z = new T.Vector3().setFromMatrixColumn(bind, 1).normalize().negate()
  const x = new T.Vector3().crossVectors(back, z).normalize()
  const y = new T.Vector3().crossVectors(z, x)
  return new T.Matrix4().makeBasis(x, y, z).copyPosition(bind).invert()
}
function gauntlet(group: T.Group, source: T.Object3D, side: Side) {
  const arm = new T.Bone(),
    wrist = new T.Bone()
  arm.name = 'Cockpit forearm ' + side
  wrist.name = 'Cockpit wrist ' + side
  arm.add(wrist)
  group.add(arm)
  const fingers: T.Bone[] = []
  const emitter = new T.Vector3(),
    muzzle = new T.Vector3()
  let hasSleeve = false,
    hasHand = false
  source.traverse((mesh) => {
    if (!(mesh instanceof T.SkinnedMesh)) return
    const bones = mesh.skeleton.bones
    const find = (name: string) => bones.findIndex((b) => b.name === name + '_' + side)
    const fore = find('Forearm'),
      hand = find('Hand'),
      palm = find('Palm')
    if (fore < 0 || hand < 0 || palm < 0) return
    const mapping = new Int16Array(bones.length).fill(-1)
    mapping[fore] = 0
    mapping[hand] = mapping[palm] = 1
    const indices = digits.map(find)
    let next = 2
    for (const id of indices) if (id >= 0) mapping[id] = next++
    const geometry = subset(mesh.geometry, mapping)
    if (!geometry) return
    const rest = (i: number) => mesh.skeleton.boneInverses[i].clone().invert()
    const elbow = rest(fore),
      knuckle = rest(hand),
      marker = rest(palm)
    const back = new T.Vector3().setFromMatrixColumn(marker, 1).negate()
    const frame = cameraFrame(knuckle, back)
    const joints = [arm, wrist],
      inverses = [cameraFrame(elbow, back), frame]
    emitter.setFromMatrixPosition(marker).applyMatrix4(frame)
    wrist.position.z = -new T.Vector3()
      .setFromMatrixPosition(elbow)
      .distanceTo(new T.Vector3().setFromMatrixPosition(knuckle))
    indices.forEach((id, i) => {
      if (id < 0) return
      if (!fingers[i]) {
        fingers[i] = new T.Bone()
        fingers[i].name = 'Cockpit ' + bones[id].name
        wrist.add(fingers[i])
      }
      // Rebase around the supplied knuckle, with axes parallel to the
      // wrist. The neutral finger skin matrix exactly matches the hand.
      const pivot = fingers[i].position.setFromMatrixPosition(rest(id)).applyMatrix4(frame)
      joints.push(fingers[i])
      inverses.push(new T.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z).multiply(frame))
    })
    const skeleton = new T.Skeleton(joints, inverses)
    const sleeve = new T.SkinnedMesh(geometry, mesh.material.clone())
    sleeve.name = mesh.name + ' cockpit ' + side
    sleeve.bind(skeleton, mesh.bindMatrix)
    sleeve.frustumCulled = false
    sleeve.receiveShadow = true
    group.add(sleeve)
    const { skinIndex, skinWeight } = geometry.attributes
    for (let i = 0; i < skinWeight.count && !(hasSleeve && hasHand); i++) {
      for (let j = 0; j < 4; j++) {
        if (!skinWeight.getComponent(i, j)) continue
        if (skinIndex.getComponent(i, j) === 0) hasSleeve = true
        if (skinIndex.getComponent(i, j) === 1) hasHand = true
      }
    }
  })
  function update(aim: number, air: number, fist = 0) {
    // Open and spread from the knuckles for discharge. The outer fingers
    // curl more deeply around the palm in relaxed and high-speed poses.
    const sign = side === 'L' ? 1 : -1
    fingers.forEach((finger, i) => {
      if (i === 4) {
        finger.rotation.set(
          -0.28 * fist,
          sign * 0.73 * fist,
          sign * ((0.18 * aim - 0.11) * (1 - fist) - 1.04 * fist),
        )
      } else {
        finger.rotation.set(
          -T.MathUtils.lerp((0.19 + 0.055 * i + air * 0.24) * (1 - aim), 1.93 + i * 0.07, fist),
          sign * (i - 1.25) * 0.083 * aim * (1 - fist),
          0,
        )
      }
    })
    // Compose the palm marker in camera space before the scene updates
    // world matrices, keeping beam origins in sync with this frame.
    muzzle
      .copy(emitter)
      .applyQuaternion(wrist.quaternion)
      .add(wrist.position)
      .applyQuaternion(arm.quaternion)
      .add(arm.position)
  }
  return { arm, wrist, complete: hasSleeve && hasHand, update, muzzle }
}

function instrument(parent: T.Bone) {
  const root = new T.Group()
  root.name = 'WristComputer'
  root.position.set(0.006, 0.103, -0.186)
  root.rotation.set(-0.84, 0.28, 0.124, 'YXZ')
  parent.add(root)
  const rim = new T.MeshStandardMaterial({ color: 0x48556b, metalness: 0.73, roughness: 0.29 })
  const seal = new T.MeshStandardMaterial({ color: 0x111923, metalness: 0.33, roughness: 0.44 })
  const shell = new T.Mesh(new RoundedBoxGeometry(0.121, 0.087, 0.027, 2, 0.009), rim)
  root.add(shell)
  const bezel = new T.Mesh(new RoundedBoxGeometry(0.114, 0.081, 0.017, 2, 0.006), seal)
  bezel.position.z = 0.009
  root.add(bezel)
  // A pitched carrier keeps the face above the stepped cuff.
  const cradle = new T.Mesh(new RoundedBoxGeometry(0.093, 0.073, 0.052, 2, 0.009), seal)
  cradle.position.set(0, -0.009, -0.032)
  root.add(cradle)
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 336
  const ctx = canvas.getContext('2d')!
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const display = new T.Mesh(
    new T.PlaneGeometry(0.102, 0.067),
    new T.MeshBasicMaterial({ map, toneMapped: false }),
  )
  display.position.z = 0.018
  root.add(display)
  let prev = -1
  const draw = (tool: number, charge: number) => {
    const percent = clamp(Math.floor(charge), 0, 100),
      id = tool * 101 + percent
    if (id === prev) return
    prev = id
    const accent = ['#6ee9ff', '#ffc47c', '#81beff'][tool]
    ctx.fillStyle = '#07152a'
    ctx.fillRect(0, 0, 512, 336)
    ctx.fillStyle = accent
    ctx.font = 'bold 66px monospace'
    ctx.fillText(['PULSE', 'IMPACT', 'SCAN'][tool], 24, 69)
    ctx.fillText('0' + (tool + 1), 409, 69)
    ctx.fillRect(24, 87, 464, 4)
    ctx.font = 'bold 161px monospace'
    ctx.fillStyle = '#d5f7ff'
    ctx.fillText(percent + '%', 23, 238)
    for (let j = 0; j < 20; j++) {
      ctx.fillStyle = percent > j * 5 ? accent : '#203248'
      ctx.fillRect(26 + j * 23, 266, 18, 45)
    }
    map.needsUpdate = true
  }
  return draw
}

// A recessed charge indicator on the weapon arm, with a cool perimeter
// and a brief flash in sync with the hand opening.
function chargeRing(arm: T.Bone) {
  const socket = new T.Group()
  socket.name = 'Power reserve'
  socket.position.set(0, 0.089, -0.099)
  socket.rotation.x = -1.24
  arm.add(socket)
  const collar = new T.Mesh(
    new T.CylinderGeometry(0.032, 0.036, 0.019, 32).rotateX(Math.PI / 2),
    new T.MeshStandardMaterial({ color: 0x34435b, metalness: 0.76, roughness: 0.29 }),
  )
  const glass = new T.Mesh(
    new T.CircleGeometry(0.029, 32),
    new T.MeshStandardMaterial({ color: 0x071528, metalness: 0.37, roughness: 0.18 }),
  )
  glass.position.z = 0.0098
  const arc = new T.Mesh(
    new T.RingGeometry(0.019, 0.023, 48, 1, 0.72, Math.PI * 1.56),
    new T.MeshBasicMaterial({ color: 0x63baff, toneMapped: false }),
  )
  arc.position.z = 0.01025
  socket.add(collar, glass, arc)
  return (charge: number, shot: number) => {
    arc.geometry.setDrawRange(0, 6 * Math.ceil(clamp(charge, 0, 100) * 0.48))
    arc.material.color.setRGB(0.077 + shot, 0.41 + shot * 0.6, 1)
    glass.material.emissive.setRGB(0.01 + 0.5 * shot, 0.03 + 0.61 * shot, 0.115 + shot)
  }
}

/** Construct once from a local bind-pose model. Visibility follows the
 * camera switch. No file path, texture bytes or pose asset is embedded. */
export function steelHands(camera: T.PerspectiveCamera, model: T.Object3D) {
  const group = new T.Group()
  group.name = 'Cockpit armor'
  group.visible = false
  const left = gauntlet(group, model, 'L'),
    right = gauntlet(group, model, 'R')
  if (!left.complete || !right.complete)
    throw new Error('The local suit lacks compatible skinned forearms')
  const screen = instrument(left.arm),
    ring = chargeRing(right.arm)
  const arms = [left.arm, right.arm]
  camera.add(group)
  let last = 0,
    aim = 0,
    surge = 0,
    sway = 0,
    lift = 0
  function reset() {
    last = aim = surge = sway = lift = 0
  }
  function update(
    elapsed: number,
    tool: number,
    charge: number,
    shot: number,
    speed: number,
    motion?: {
      yaw: number
      pitch: number
      ax?: number
      ay?: number
      az?: number
      punch?: Punch
      grip?: Grip
    },
    braking = 0,
  ) {
    const dt = clamp(elapsed - last, 0, 0.1)
    last = elapsed
    const air = smoothstep(speed, 5, 105)
    const breath = 0.004 * Math.sin(elapsed * 2.18)
    const width = clamp(camera.aspect / 1.51, 0.55, 1)
    const fov = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((57 * Math.PI) / 360)
    // Lag the arms behind the cockpit, and present open palms into the
    // slipstream on deceleration. Do this before solving the muzzle points.
    const { yaw, pitch, ax = 0, ay = 0, az = 0 } = motion ?? { yaw: 0, pitch: 0 }
    const along = az * Math.cos(yaw) - ax * Math.sin(yaw)
    const normal = ay * Math.cos(pitch) - along * Math.sin(pitch)
    sway = damp(sway, Math.tanh((ax * Math.cos(yaw) + az * Math.sin(yaw)) / 105), 11, dt)
    lift = damp(lift, Math.tanh(normal / 87), 10, dt)
    surge = damp(surge, Math.tanh((along * Math.cos(pitch) + ay * Math.sin(pitch)) / 126), 13, dt)
    aim = damp(aim, shot > 0 ? 1 : braking, shot > 0 ? 34 : braking > aim ? 26 : 8, dt)
    // Leave room around the reticle for the spread hands on narrow displays.
    const spread = 0.09 * (1 - width) * aim
    left.arm.position.set(
      (-0.288 - 0.014 * aim) * width - spread,
      (-0.225 + 0.024 * aim) * fov + breath,
      -0.319 - 0.04 * air - 0.046 * aim + 0.022 * shot,
    )
    left.arm.rotation.set(
      0.113 + 0.079 * aim - 0.045 * air,
      (-0.173 - 0.174 * aim) * width,
      -0.18 + 0.09 * aim,
      'YXZ',
    )
    left.wrist.rotation.set(
      -0.097 + 0.047 * air + 1.023 * aim + 0.19 * shot,
      -0.084 - 0.035 * aim,
      -0.053,
    )
    right.arm.position.set(
      (0.349 - 0.055 * aim) * width + spread,
      (-0.234 + 0.045 * aim) * fov - breath,
      -0.308 - 0.042 * aim + 0.024 * shot,
    )
    right.arm.rotation.set(
      0.107 + 0.072 * aim - 0.045 * air,
      (0.231 + 0.046 * aim) * width,
      0.18 - 0.15 * aim,
      'YXZ',
    )
    right.wrist.rotation.set(0.006 + aim * 0.92 + 0.19 * shot, 0.059 + aim * 0.06, 0.038)
    for (const arm of arms) {
      arm.position.x += sway * 0.032 * width
      arm.position.y += (-0.031 * lift - 0.017 * surge + 0.029 * braking) * fov
      arm.position.z += 0.026 * surge
      arm.rotation.z += sway * 0.088
      arm.rotation.x += 0.054 * lift
    }
    const strike = motion?.punch && punchCycle(motion.punch)
    if (strike) {
      const { guard, heavy, draw, drive, carry } = strike
      for (const hand of [left, right]) {
        const { arm, wrist } = hand
        const s = hand === left ? -1 : 1
        const attacking = strike.left === (hand === left)
        const load = attacking ? draw : 0,
          reach = attacking ? drive : 0,
          through = attacking ? carry : 0
        // The forearm starts below the frame. Sweep the striking fist
        // inward over the sight while the guard protects the other cheek.
        const blend = (a: number, b: number) => T.MathUtils.lerp(a, b, guard)
        arm.position.set(
          blend(
            arm.position.x,
            s * width * (0.336 + 0.081 * load - 0.096 * reach - 0.034 * through),
          ),
          blend(arm.position.y, (-0.273 - 0.031 * load - 0.048 * reach - 0.021 * through) * fov),
          blend(
            arm.position.z,
            -0.261 + 0.031 * load - (0.27 + 0.052 * heavy) * reach + 0.032 * through,
          ),
        )
        arm.rotation.set(
          blend(arm.rotation.x, 0.535 + 0.195 * reach - 0.13 * load - 0.093 * through),
          blend(arm.rotation.y, s * width * (0.31 + 0.31 * reach - 0.08 * load + 0.09 * through)),
          blend(arm.rotation.z, s * (0.86 - 0.74 * reach - 0.19 * through)),
          'YXZ',
        )
        wrist.rotation.set(
          blend(wrist.rotation.x, 0.054 - 0.095 * reach),
          blend(wrist.rotation.y, s * (0.097 - 0.064 * reach)),
          blend(wrist.rotation.z, s * (0.16 - 0.19 * reach)),
        )
      }
    }
    const grip = !strike && motion?.grip
    if (grip) {
      const { weight, release } = grip
      right.arm.position.y += (0.032 + 0.024 * release) * weight * fov
      right.arm.position.z -= (0.043 + 0.096 * release) * weight
      right.arm.rotation.x += (0.29 + 0.14 * release) * weight
      right.arm.rotation.z -= (0.37 - 0.2 * release) * weight
      right.wrist.rotation.x -= 0.105 * weight
    }
    left.update(aim, air, strike?.fist)
    right.update(aim, air, grip ? 0.66 * grip.weight * (1 - grip.release) : strike?.fist)
    screen(tool, charge)
    ring(charge, strike ? 0 : shot)
  }
  update(0, 0, 100, 0, 0)
  const muzzles: [T.Vector3, T.Vector3] = [left.muzzle, right.muzzle]
  return { group, update, muzzles, reset }
}
