import * as T from 'three'
import type { WeaponCue } from './weaponAudio'

type Impact = (origin: T.Vector3, direction: T.Vector3, remaining: number) => boolean
const cycle = 2.3
const forward = new T.Vector3(0, 0, 1)
const { smoothstep } = T.MathUtils

// Centred on the deployed pod, nose along local +Z. Colour the stepped
// nozzle, shell and nose as a single lathed surface.
function fuselage() {
  const rings = [
    [0, -0.115, 0x36404b],
    [0.043, -0.115, 0x485460],
    [0.047, -0.099, 0xd9a559],
    [0.042, -0.089, 0x373f46],
    [0.042, -0.086, 0x8a1915],
    [0.038, 0.061, 0xbd2822],
    [0.037, 0.074, 0xf3c87f],
    [0.034, 0.078, 0x5c626a],
    [0.033, 0.099, 0xd9b471],
    [0.018, 0.162, 0xf6d699],
    [0.002, 0.195, 0x8d949b],
    [0, 0.197, 0x384450],
  ]
  const g = new T.LatheGeometry(
    rings.map(([r, z]) => new T.Vector2(r, z)),
    16,
  )
  const colors = new Float32Array(g.attributes.position.count * 3)
  const tint = new T.Color()
  for (let i = 0; i < colors.length / 3; i++)
    tint.setHex(rings[i % rings.length][2]).toArray(colors, i * 3)
  g.setAttribute('color', new T.BufferAttribute(colors, 3))
  return g.rotateX(Math.PI / 2)
}

function airfoils() {
  const xyz: number[] = [],
    rgb: number[] = []
  // Swept leading edges, chamfered tips and a raised central crease.
  for (const s of [-1, 1]) {
    const section = [
      [0.02, 0, 0.068],
      [0.158, 0.02, -0.052],
      [0.17, 0.02, -0.087],
      [0.032, 0, -0.055],
    ]
    for (const y of [-0.009, 0.011]) {
      for (let i = 0; i < 4; i++) {
        for (const [x, h, z] of [section[i], section[(i + 1) % 4], [0.073, 0.006 + y, -0.012]]) {
          xyz.push(s * x, h, z)
          new T.Color(i === 0 ? 0xe8b96c : i === 1 ? 0x4b565a : 0xa21d17).toArray(rgb, rgb.length)
        }
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.computeVertexNormals()
  return g
}

// Crossed ribbons stay legible edge-on. Sample a short time window of the
// actual path so plume length and curvature are independent of frame rate.
function exhaust(material: T.Material) {
  const n = 20,
    positions = new T.BufferAttribute(new Float32Array(n * 12), 3),
    normals = new T.BufferAttribute(new Float32Array(n * 12), 3)
  positions.setUsage(T.DynamicDrawUsage)
  normals.setUsage(T.DynamicDrawUsage)
  const colors: number[] = [],
    indices: number[] = []
  for (let i = 0; i < n; i++) {
    const fade = 1 - i / (n - 1)
    for (let j = 0; j < 4; j++) {
      if (i === 0) colors.push(1, 0.75, 0.33, 1)
      else if (i === 1) colors.push(0.84, 0.97, 1, 1)
      else colors.push(0.12, 0.52, 1, 0.58 * fade * fade)
    }
    if (i) for (const k of [4 * i, 4 * i + 2]) indices.push(k - 4, k - 3, k, k, k - 3, k + 1)
  }
  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', positions)
  g.setAttribute('normal', normals)
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  const trail = new T.Mesh(g, material)
  trail.frustumCulled = false
  const point = new T.Vector3(),
    side = new T.Vector3(),
    axis = new T.Vector3(),
    up = new T.Vector3()
  function update(
    path: T.CubicBezierCurve3,
    age: number,
    duration: number,
    rotation: T.Quaternion,
  ) {
    side.set(1, 0, 0).applyQuaternion(rotation)
    up.set(0, 1, 0).applyQuaternion(rotation)
    axis.copy(forward).applyQuaternion(rotation)
    const span = Math.min(0.23, (duration * 13) / Math.max(1, path.v0.distanceTo(path.v3)))
    const flicker = Math.sin(119 * age)
    for (let i = 0; i < n; i++) {
      const s = Math.max(0, (i - 2) / (n - 3))
      path.getPoint(Math.max(0, age - s * span) / duration, point)
      point.addScaledVector(axis, i === 0 ? -0.11 : i === 1 ? -0.22 : -0.41 - 0.041 * flicker)
      const r = i === 0 ? 0.038 : i === 1 ? 0.049 + 0.006 * flicker : 0.022 + 0.057 * s
      for (let j = 0; j < 4; j++) {
        const across = j < 2 ? side : up
        const w = j % 2 ? r : -r
        positions.setXYZ(
          i * 4 + j,
          point.x + w * across.x,
          point.y + w * across.y,
          point.z + w * across.z,
        )
        // WebGPU reads normals even for an unlit ribbon. Use the nozzle
        // frame so a collapsed trail on the launch frame stays well-defined.
        if (j < 2) normals.setXYZ(i * 4 + j, up.x, up.y, up.z)
        else normals.setXYZ(i * 4 + j, -side.x, -side.y, -side.z)
      }
    }
    positions.needsUpdate = true
    normals.needsUpdate = true
  }
  return { trail, update }
}

export function shoulderJets(scene: T.Scene, cue?: WeaponCue) {
  const shell = fuselage(),
    wings = airfoils()
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.25,
    metalness: 0.68,
    side: T.DoubleSide,
  })
  const plasma = new T.MeshBasicMaterial({
    transparent: true,
    vertexColors: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    toneMapped: false,
  })
  plasma.forceSinglePass = true
  const jets = (['R', 'L'] as const).map((side) => {
    const body = new T.Mesh(shell, finish)
    const wing = new T.Mesh(wings, finish)
    body.name = 'Shoulder jet ' + side
    body.add(wing)
    const wake = exhaust(plasma)
    wake.trail.name = 'Shoulder plume ' + side
    scene.add(body, wake.trail)
    body.visible = wake.trail.visible = false
    return {
      body,
      wing,
      wake,
      sign: side === 'R' ? -1 : 1,
      delay: side === 'R' ? 0.21 : 0.335,
      path: new T.CubicBezierCurve3(),
      age: 0,
      duration: 1,
      bone: undefined as T.Object3D | undefined,
      rest: new T.Vector3(),
      shifted: new T.Vector3(),
      applied: false,
    }
  })
  type Jet = (typeof jets)[number]
  const goal = new T.Vector3(),
    delta = new T.Vector3(),
    next = new T.Vector3()
  const inverse = new T.Matrix4(),
    linear = new T.Matrix3(),
    orientation = new T.Quaternion()
  let pilot: T.Object3D | undefined
  let clock = cycle
  // Undo only our own offset before the animation mixer samples the next pose.
  // Keyed joint translations are not necessarily rewritten on idle frames.
  function prepare() {
    for (const j of jets) {
      if (j.applied && j.bone && j.bone.position.equals(j.shifted)) j.bone.position.copy(j.rest)
      j.applied = false
    }
  }
  function launch(model: T.Object3D, target: T.Vector3) {
    if (clock < cycle || !Number.isFinite(target.lengthSq())) return false
    const right = model.getObjectByName('Launcher_R'),
      left = model.getObjectByName('Launcher_L')
    if (!right?.parent || !left?.parent) return false
    jets[0].bone = right
    jets[1].bone = left
    pilot = model
    goal.copy(target)
    clock = 0
    return true
  }
  function release(j: Jet, origin: T.Vector3) {
    const { path, body } = j
    const range = origin.distanceTo(goal)
    if (range < 1e-5) return
    const arc = Math.min(1, range / 6)
    const across = delta.set(j.sign, 0, 0).applyQuaternion(orientation)
    path.v0.copy(origin)
    path.v1
      .copy(origin)
      .lerp(goal, Math.min(0.28, 1.8 / range))
      .addScaledVector(across, 2.5 * arc)
    path.v1.y += 3.35 * arc
    path.v2
      .copy(origin)
      .lerp(goal, 0.68)
      .addScaledVector(across, 1.6 * arc)
    path.v2.y += 2 * arc
    path.v3.copy(goal)
    body.position.copy(origin)
    body.quaternion.setFromUnitVectors(forward, delta.subVectors(path.v1, origin).normalize())
    j.age = 0
    j.duration = T.MathUtils.clamp(0.38 + 0.022 * range, 0.46, 1.45)
    body.visible = j.wake.trail.visible = true
    // The right shoulder is on the negative X side in rig space.
    cue?.('rocket', 1, undefined, -j.sign)
  }
  function fly(j: Jet, impact: Impact) {
    const { body, path, duration } = j
    // Split long frames to keep curved launches from skipping a nearby wall.
    const end = Math.min(duration, clock - j.delay)
    while (j.age < end) {
      j.age = Math.min(end, j.age + 1 / 30)
      path.getPoint(j.age / duration, next)
      delta.subVectors(next, body.position)
      const distance = delta.length()
      if (distance > 1e-9) {
        delta.multiplyScalar(1 / distance)
        if (impact(body.position, delta, distance)) {
          body.visible = j.wake.trail.visible = false
          return
        }
        body.quaternion.setFromUnitVectors(forward, delta)
      }
      body.position.copy(next)
    }
    if (j.age >= duration) {
      body.visible = j.wake.trail.visible = false
      return
    }
    j.wing.scale.x = 0.13 + 0.87 * smoothstep(j.age, 0, 0.13)
    j.wake.update(path, j.age, duration, body.quaternion)
  }
  function tick(dt: number, impact: Impact) {
    if (clock >= cycle) return
    prepare()
    const previous = clock
    clock = Math.min(cycle, clock + Math.max(0, dt))
    if (cycle - clock < 1e-9) clock = cycle
    if (pilot) {
      pilot.getWorldQuaternion(orientation)
      const extension = smoothstep(clock, 0, 0.2) * (1 - smoothstep(clock, 0.57, 1))
      for (const j of jets) {
        const bone = j.bone!,
          parent = bone.parent!
        parent.updateWorldMatrix(true, false)
        j.rest.copy(bone.position)
        linear.setFromMatrix4(inverse.copy(parent.matrixWorld).invert())
        delta
          .set(0.048 * j.sign, 0.112, -0.036)
          .applyQuaternion(orientation)
          .applyMatrix3(linear)
        bone.position.copy(j.rest).addScaledVector(delta, extension)
        if (previous < j.delay && clock >= j.delay) {
          next.copy(j.rest).add(delta).applyMatrix4(parent.matrixWorld)
          release(j, next)
        }
        j.shifted.copy(bone.position)
        j.applied = extension > 0
        if (clock >= 1) j.bone = undefined
      }
      if (clock >= 1) pilot = undefined
    }
    for (const j of jets) if (j.body.visible) fly(j, impact)
  }
  function reset() {
    prepare()
    pilot = undefined
    clock = cycle
    for (const j of jets) {
      j.bone = undefined
      j.body.visible = j.wake.trail.visible = false
    }
  }
  return {
    launch,
    tick,
    prepare,
    reset,
    get cooldown() {
      return cycle - clock
    },
  }
}
