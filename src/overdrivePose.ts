import * as T from 'three'
import { aimDirection } from './reticle.ts'
import type { SuitFrame } from './suitMotion.ts'

const { clamp, damp, smoothstep } = T.MathUtils

// Resolve the core in joint space once, before the first animation frame.
// The same skin can contain smaller emitters on the legs, arms and pods.
function socket(body: T.Object3D, chest: T.Object3D) {
  const offset = new T.Vector3(0, 0.18, 0.22)
  const normal = new T.Vector3(0, 0, 1)
  const p = new T.Vector3(),
    n = new T.Vector3()
  let largest = 0
  body.traverse((mesh) => {
    if (!(mesh instanceof T.SkinnedMesh) || !/luminous.*insert|reactor|core/i.test(mesh.name))
      return
    const joint = mesh.skeleton.bones.indexOf(chest as T.Bone)
    if (joint < 0) return
    const { position, normal: normals, skinIndex } = mesh.geometry.attributes
    if (!normals || !skinIndex) return
    const frame = new T.Matrix4().multiplyMatrices(
      mesh.skeleton.boneInverses[joint],
      mesh.bindMatrix,
    )
    const center = new T.Vector3(),
      axis = new T.Vector3()
    let count = 0
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== joint) continue
      n.fromBufferAttribute(normals, i).transformDirection(frame)
      if (n.z < 0.75) continue
      center.add(p.fromBufferAttribute(position, i).applyMatrix4(frame))
      axis.add(n)
      count++
    }
    if (count <= largest) return
    largest = count
    offset.copy(center).multiplyScalar(1 / count)
    normal.copy(axis).normalize()
  })
  return {
    found: largest > 0,
    offset,
    correction: new T.Quaternion().setFromUnitVectors(normal, new T.Vector3(0, 0, 1)),
  }
}

// Find the paired forward-facing lenses in the emissive skin. Work in the
// bind pose, so head turns and animated clips don't drag a flare off the face.
function visor(body: T.Object3D) {
  const head = body.getObjectByName('Head')
  if (!head) return
  const bounds = [new T.Box3(), new T.Box3()]
  const v = new T.Vector3()
  body.traverse((mesh) => {
    if (!(mesh instanceof T.SkinnedMesh) || !mesh.material.emissiveMap) return
    const j = mesh.skeleton.bones.indexOf(head as T.Bone)
    if (j < 0) return
    const { position, skinIndex } = mesh.geometry.attributes
    if (!skinIndex) return
    const local = new T.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[j], mesh.bindMatrix)
    for (let i = 0; i < position.count; i++) {
      if (skinIndex.getX(i) !== j) continue
      v.fromBufferAttribute(position, i).applyMatrix4(local)
      // Exclude the side and rear inlays on the helmet.
      if (v.z > 0.113 && v.y > 0.045 && v.y < 0.123 && Math.abs(v.x) < 0.069)
        bounds[Number(v.x > 0)].expandByPoint(v)
    }
  })
  if (bounds.some((b) => b.isEmpty())) return
  const offsets = bounds.map((b) => {
    const p = b.getCenter(new T.Vector3())
    p.z = b.max.z + 0.007
    return p
  })
  const eyes = offsets.map(() => new T.Vector3())
  return {
    eyes,
    locate() {
      for (let i = 0; i < 2; i++) eyes[i].copy(offsets[i]).applyMatrix4(head.matrixWorld)
    },
  }
}

type Input = Pick<SuitFrame, 'yaw' | 'grounded'>

export function overdrivePose(body: T.Object3D, camera: T.Camera) {
  const chest = body.getObjectByName('Chest') ?? body
  const { offset, correction, found } = socket(body, chest)
  const helmet = visor(body)
  const emitter = new T.Vector3()
  const flare = new T.Vector3()
  const face = new T.Vector3(0, 0, 1).applyQuaternion(correction.clone().invert())
  const axis = new T.Vector3(),
    target = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  const delta = new T.Quaternion(),
    inverse = new T.Quaternion(),
    heading = new T.Quaternion()
  const euler = new T.Euler(0, 0, 0, 'YXZ')
  const joints: { joint: T.Object3D; rest: T.Quaternion }[] = []
  let applied = false
  function track(name: string) {
    const joint = body.getObjectByName(name)
    if (!joint?.parent) return
    const link = { joint, rest: new T.Quaternion() }
    joints.push(link)
    return link
  }
  // Aim a bone by swinging its existing axis, retaining the clip's twist.
  function link(name: string, childName: string) {
    const item = track(name),
      child = body.getObjectByName(childName)
    if (!item || !child || child.parent !== item.joint || child.position.lengthSq() < 1e-10)
      return () => {}
    const { joint, rest } = item
    return (x: number, y: number, z: number, weight: number) => {
      if (!weight) return
      joint.parent!.getWorldQuaternion(inverse).invert()
      target.set(x, y, z).normalize().applyQuaternion(heading).applyQuaternion(inverse)
      axis.copy(child.position).normalize().applyQuaternion(rest)
      delta.setFromUnitVectors(axis, target).multiply(rest)
      joint.quaternion.slerp(delta, weight)
    }
  }
  const torso = track('Chest')
  const spine = link('Spine', 'Chest'),
    neck = link('Neck', 'Head')
  const sides = ['L', 'R'].map((s, i) => ({
    sign: i ? -1 : 1,
    collar: link('Clavicle_' + s, 'UpperArm_' + s),
    arm: link('UpperArm_' + s, 'Forearm_' + s),
    fore: link('Forearm_' + s, 'Hand_' + s),
    wrist: link('Hand_' + s, 'Palm_' + s),
    thigh: link('Thigh_' + s, 'Shin_' + s),
    shin: link('Shin_' + s, 'Foot_' + s),
  }))
  let charge = 0,
    blast = 0,
    draw = 0,
    weight = 0,
    reach = 0,
    impulse = 0,
    age = Infinity
  function restore() {
    if (applied) for (const { joint, rest } of joints) joint.quaternion.copy(rest)
    applied = false
  }
  function reset() {
    restore()
    charge = blast = draw = weight = reach = impulse = 0
    age = Infinity
  }
  function overdrive(power: number, release: number) {
    charge = clamp(power, 0, 1)
    if (release > 0 && !blast) age = 0
    blast = clamp(release, 0, 1)
  }
  function prepare(dt: number) {
    restore()
    age += dt
    // Lead with the shoulders, then arrest the release with the spine and legs.
    // Keep the arms clear of the beam through the end of the pulse.
    const firing = blast > 0 || age < 0.23
    impulse = smoothstep(age, 0, 0.083) * (1 - smoothstep(age, 0.083, 0.34))
    weight = damp(
      weight,
      firing ? 1 : smoothstep(charge, 0, 0.26),
      firing ? 24 : charge ? 14 : 9,
      dt,
    )
    draw = damp(draw, charge, 12, dt)
    reach = damp(reach, Number(firing), firing ? 13 : 7, dt)
    if (weight < 0.0005) weight = 0
    return weight
  }
  function pose(p: Input) {
    if (!weight) return
    for (const { joint, rest } of joints) rest.copy(joint.quaternion)
    applied = true
    heading.setFromAxisAngle(up, -p.yaw)
    const pitch = clamp(Math.asin(clamp(aimDirection(camera, target).y, -1, 1)), -0.57, 0.64)
    const kick = impulse * weight
    const pull = draw * (1 - reach)
    spine(0, 1, -0.09 * pull - 0.43 * kick + 0.07 * reach, weight)
    if (torso) {
      const { joint } = torso
      joint.parent!.getWorldQuaternion(inverse).invert()
      delta
        .setFromEuler(euler.set(-pitch - 0.09 * pull - 0.12 * kick, 0, 0))
        .premultiply(heading)
        .multiply(correction)
        .premultiply(inverse)
      joint.quaternion.slerp(delta, weight)
    }
    neck(0, 1, -0.62 * pitch + 0.29 * kick, weight * 0.84)
    const brace = p.grounded ? 0 : weight
    for (const { sign: s, collar, arm, fore, wrist, thigh, shin } of sides) {
      collar(s, 0.07 + 0.11 * kick, -0.21 * pull + 0.14 * reach - 0.37 * kick, weight)
      arm(
        s * (0.78 + 0.2 * pull - 0.28 * reach),
        -0.57 + 0.31 * reach + s * 0.07,
        -0.48 * pull + 0.74 * reach - 0.27 * kick,
        weight,
      )
      fore(
        s * (0.63 - 0.48 * reach),
        -0.48 + 0.4 * reach + pitch * 0.6,
        0.55 + 0.55 * reach,
        weight,
      )
      wrist(s * 0.28, -0.37 + 0.84 * reach, 0.88, weight * 0.82)
      thigh(s * 0.33, -1, (s > 0 ? 0.08 : 1.04) + 0.25 * kick, brace)
      shin(s * 0.11, -1, (s > 0 ? -0.35 : -0.48) - 0.24 * kick, brace)
    }
  }
  return {
    overdrive,
    prepare,
    pose,
    reset,
    emitter,
    inlays: { core: found, flare, eyes: helmet?.eyes },
    locate() {
      emitter.copy(offset).applyMatrix4(chest.matrixWorld)
      // Lift only the optical halo above the raised rim. Damage rays must
      // still start on the original skin, even when pressed against a wall.
      flare.copy(offset).addScaledVector(face, 0.046).applyMatrix4(chest.matrixWorld)
      helmet?.locate()
    },
    get stabilizer() {
      return weight * (0.49 + 0.21 * draw + 0.29 * impulse + 0.22 * reach)
    },
  }
}
