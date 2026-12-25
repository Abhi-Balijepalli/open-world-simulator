import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { overdrivePose } from '../src/overdrivePose.ts'
import { flightMixer } from '../src/suitMotion.ts'
import { palmAim } from '../src/palmAim.ts'

function fixture() {
  const root = new T.Group(),
    camera = new T.PerspectiveCamera()
  const parts = {}
  function link(parent, name, x, y, z = 0) {
    const joint = (parts[name] = new T.Bone())
    joint.name = name
    parent.add(joint)
    joint.position.set(x, y, z)
    return joint
  }
  const spine = link(root, 'Spine', 0, 0.18)
  const chest = link(spine, 'Chest', 0, 0.21)
  link(link(chest, 'Neck', 0, 0.26), 'Head', 0, 0.1)
  for (const [side, s] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const shoulder = link(chest, 'Clavicle_' + side, 0.1 * s, 0.15)
    const arm = link(shoulder, 'UpperArm_' + side, 0.11 * s, 0)
    const elbow = link(arm, 'Forearm_' + side, 0, -0.26)
    const hand = link(elbow, 'Hand_' + side, 0, -0.28)
    link(hand, 'Palm_' + side, 0, -0.08)
    const thigh = link(root, 'Thigh_' + side, 0.12 * s, 0)
    link(link(thigh, 'Shin_' + side, 0, -0.46), 'Foot_' + side, 0, -0.43)
  }
  const g = new T.PlaneGeometry(0.12, 0.12).translate(0, 0.53, 0.26)
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Uint16Array(16), 4))
  g.setAttribute(
    'skinWeight',
    new T.Float32BufferAttribute(
      Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 1 : 0)),
      4,
    ),
  )
  const core = new T.SkinnedMesh(g, new T.MeshBasicMaterial())
  core.name = 'Test core'
  root.add(core)
  root.updateMatrixWorld(true)
  core.bind(new T.Skeleton([chest]))
  root.scale.setScalar(0.94)
  root.position.set(-150, 200, 70)
  const yaw = 0.91
  root.rotation.y = -yaw
  camera.rotation.set(0.24, Math.PI - yaw, 0, 'YXZ')
  const pose = overdrivePose(root, camera)
  function tick(charge, blast, frames, grounded = false) {
    for (let i = 0; i < frames; i++) {
      pose.overdrive(charge, blast)
      pose.prepare(1 / 60)
      pose.pose({ yaw, grounded })
      root.updateMatrixWorld(true)
      pose.locate()
    }
    const expected = new T.Vector3(0, 0.14, 0.26).applyMatrix4(chest.matrixWorld)
    assert.ok(expected.distanceTo(pose.emitter) < 1e-6)
  }
  function local(name) {
    return root.worldToLocal(parts[name].getWorldPosition(new T.Vector3()))
  }
  return { root, parts, camera, pose, tick, local }
}

test('charge spreads both arms, takes a staggered stance and recoils into the beam', () => {
  const { parts, pose, tick, local, camera } = fixture()
  tick(0, 0, 1)
  tick(1, 0, 60)
  const rear = local('Palm_L')
  assert.ok(rear.x > 0.56 && local('Palm_R').x < -0.56)
  assert.ok(local('Shin_R').z > local('Shin_L').z + 0.2)
  const shoulder = local('Chest')
  const power = pose.stabilizer
  tick(0, 1, 5)
  assert.ok(pose.stabilizer > power)
  assert.ok(local('Chest').z < shoulder.z - 0.02)
  tick(0, 0.6, 50)
  const forward = camera.getWorldDirection(new T.Vector3())
  assert.ok(forward.dot(new T.Vector3(0, 0, 1).transformDirection(parts.Chest.matrixWorld)) > 0.999)
  assert.ok(local('Palm_L').z > rear.z + 0.28)
  tick(0, 0, 100)
  assert.equal(pose.stabilizer, 0)
  for (const part of Object.values(parts)) assert.ok(part.quaternion.equals(new T.Quaternion()))
})

test('a grounded attack retains both feet and reset immediately releases all joints', () => {
  const { parts, pose, tick, local } = fixture()
  tick(0, 0, 1, true)
  const foot = local('Foot_L')
  tick(1, 0, 60, true)
  assert.ok(local('Foot_L').distanceTo(foot) < 1e-6)
  pose.reset()
  assert.equal(pose.stabilizer, 0)
  for (const part of Object.values(parts)) assert.ok(part.quaternion.equals(new T.Quaternion()))
})

test('high speed charge moves from prone flight to upright and resumes the same cruise', () => {
  const clips = ['Idle', 'Hover', 'Fly'].map((name) => new T.AnimationClip(name, 1, []))
  const mixer = flightMixer(new T.Group(), clips)
  const p = { vx: 0, vy: 0, vz: 62, yaw: 0, pitch: 0, speed: 62, grounded: false, strafe: 0 }
  mixer.tick(1 / 60, p)
  assert.equal(mixer.state, 'Fly')
  for (let i = 0; i < 60; i++) mixer.tick(1 / 60, p, 1)
  assert.equal(mixer.state, 'Hover')
  for (let i = 0; i < 60; i++) mixer.tick(1 / 60, p, 0)
  assert.equal(mixer.state, 'Fly')
  mixer.dispose()
})

test('a second palm shot preserves the previous reach during recovery', () => {
  const { root, parts, camera } = fixture()
  const aim = palmAim(root, camera)
  aim.fire()
  aim.tick(0.435)
  const arm = parts.UpperArm_L.quaternion.clone()
  aim.prepare()
  aim.fire()
  aim.tick(0.008)
  assert.ok(parts.UpperArm_L.quaternion.angleTo(arm) < 1e-6)
  aim.reset()
})

test('optional lens halos follow both head rotation and the moving pilot', () => {
  const { root, parts, camera, pose } = fixture()
  assert.equal(pose.inlays.eyes, undefined)
  // A pair of lit strips and an unrelated inlay behind the ears. All are
  // weighted to the same joint, with the body already rotated in the scene.
  const geometry = new T.BufferGeometry()
  const vertices = []
  for (const sign of [-1, 1])
    for (const [x, y, z] of [
      [0.03, 0.075, 0.13],
      [0.05, 0.085, 0.13],
      [0.08, 0.07, -0.06],
    ])
      vertices.push(sign * x, y, z)
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Uint16Array(24), 4))
  const skin = new T.SkinnedMesh(
    geometry,
    new T.MeshStandardMaterial({ emissiveMap: new T.Texture() }),
  )
  const head = parts.Head
  head.add(skin)
  root.updateMatrixWorld(true)
  skin.bind(new T.Skeleton([head]))
  const rig = overdrivePose(root, camera)
  for (const angle of [0, 0.68, -1.04]) {
    head.rotation.y = angle
    root.position.x += 14
    root.updateMatrixWorld(true)
    rig.locate()
    const lenses = rig.inlays.eyes
    assert.equal(lenses.length, 2)
    for (const [i, sign] of [-1, 1].entries()) {
      const p = new T.Vector3(0.04 * sign, 0.08, 0.137).applyMatrix4(head.matrixWorld)
      assert.ok(lenses[i].distanceTo(p) < 1e-6)
    }
    assert.ok(rig.emitter.distanceTo(rig.inlays.flare) > 0.04)
  }
})
