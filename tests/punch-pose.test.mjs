import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { flightMixer } from '../src/suitMotion.ts'
import { steelHands } from '../src/steelHands.ts'
import { spawn } from '../src/world.ts'

const frame = { ...spawn(), grounded: true, yaw: 0, pitch: 0 }
function rig() {
  const body = new T.Group()
  const links = {}
  const bone = (parent, name, x = 0, y = 0, z = 0) => {
    const b = new T.Bone()
    b.name = name
    parent.add(b)
    b.position.set(x, y, z)
    links[name] = b
    return b
  }
  const hips = bone(body, 'Hips')
  const spine = bone(hips, 'Spine', 0, 0.16)
  const chest = bone(spine, 'Chest', 0, 0.2)
  bone(chest, 'Head', 0, 0.4)
  for (const key of ['L', 'R']) {
    const s = key === 'L' ? 1 : -1
    const collar = bone(chest, 'Clavicle_' + key, s * 0.1, 0.2)
    const shoulder = bone(collar, 'UpperArm_' + key, s * 0.12)
    const elbow = bone(shoulder, 'Forearm_' + key, 0, 0.28)
    const wrist = bone(elbow, 'Hand_' + key, 0, 0.28)
    const palm = bone(wrist, 'Palm_' + key, -0.04 * s, 0.1)
    palm.rotation.z = (s * Math.PI) / 2
    for (const digit of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'])
      bone(wrist, digit + '_' + key, 0, 0.1)
    bone(hips, 'Foot_' + key, 0.2 * s, -1)
  }
  body.updateMatrixWorld()
  return { body, links }
}
const pos = (b) => b.getWorldPosition(new T.Vector3())

test('one closed fist drives through contact, with planted feet and a raised guard', (t) => {
  const { body, links } = rig()
  const clips = ['Idle', 'Hover', 'Fly', 'Fire_R'].map((name) => new T.AnimationClip(name, 1, []))
  const mix = flightMixer(body, clips)
  t.after(() => mix.dispose())
  const rest = Object.values(links).map((b) => b.quaternion.clone())
  const checkRest = () =>
    Object.values(links).forEach((b, i) => assert.ok(b.quaternion.equals(rest[i]), b.name))
  for (const left of [true, false]) {
    const side = left ? 'L' : 'R'
    const opposite = left ? 'R' : 'L'
    const hand = links['Hand_' + side]
    const foot = pos(links['Foot_' + side])
    function strike(phase, power = 1, pitch = 0) {
      mix.tick(0.01, { ...frame, pitch, punch: { phase, left, power } })
      assert.equal(mix.state, 'Punch_' + side)
      assert.deepEqual(pos(links['Foot_' + side]), foot)
      return pos(hand)
    }
    mix.shoot(false)
    const draw = strike(0.17)
    const hit = strike(0.4)
    assert.ok(hit.z > draw.z + 0.33)
    assert.ok(hit.z > pos(links['Hand_' + opposite]).z + 0.24)
    assert.ok(pos(links['Hand_' + opposite]).y > 0.45)
    assert.ok(links['Index_' + side].quaternion.angleTo(new T.Quaternion()) > 1.8)
    assert.ok(strike(0.52).y < hit.y)
    assert.ok(strike(0.4, 1.65).z > hit.z + 0.02)
    assert.ok(strike(0.4, 1, -0.6).y < hit.y - 0.23)
    assert.ok(strike(0.4, 1, 0.6).y > hit.y + 0.23)
    for (let i = 0; i < 100; i++) assert.deepEqual(strike(0.4), hit)
    strike(1)
    checkRest()
    strike(0.45)
    mix.tick(0.01, frame)
    assert.equal(mix.state, 'Idle')
    checkRest()
    strike(0.4)
    mix.play('Hover')
    mix.tick(0.01, { ...frame, punch: { left, phase: 0.4, power: 1 } })
    assert.equal(mix.state, 'Hover')
    checkRest()
    mix.reset()
  }
})

test('helmet knuckles cross the sight, curl fully and return to a relaxed hand', (t) => {
  globalThis.document = {
    createElement: () => ({ getContext: () => ({ fillRect() {}, fillText() {} }) }),
  }
  t.after(() => {
    delete globalThis.document
  })
  const { body, links } = rig()
  const bones = Object.values(links)
  const ids = ['Forearm_L', 'Hand_L', 'Index_L', 'Forearm_R', 'Hand_R', 'Index_R']
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      ids.flatMap((k) => pos(links[k]).toArray()),
      3,
    ),
  )
  g.setAttribute(
    'skinIndex',
    new T.Uint16BufferAttribute(
      ids.flatMap((k) => [bones.indexOf(links[k]), 0, 0, 0]),
      4,
    ),
  )
  g.setAttribute(
    'skinWeight',
    new T.Float32BufferAttribute(
      ids.flatMap(() => [1, 0, 0, 0]),
      4,
    ),
  )
  const mesh = new T.SkinnedMesh(g, new T.MeshStandardMaterial())
  mesh.bind(new T.Skeleton(bones))
  body.add(mesh)
  const camera = new T.PerspectiveCamera(57, 1.6, 0.12, 500)
  const hands = steelHands(camera, body)
  for (const left of [false, true]) {
    const side = left ? 'L' : 'R'
    const finger = hands.group.getObjectByName('Cockpit Index_' + side)
    const rest = finger.quaternion.clone()
    const strike = (phase) => {
      hands.update(0.2, 0, 100, 0, 0, { ...frame, punch: { phase, left, power: 1 } })
      return pos(finger)
    }
    const windup = strike(0.16)
    const hit = strike(0.4)
    assert.ok(hit.z < windup.z - 0.1)
    assert.ok(Math.abs(hit.project(camera).x) < 0.15)
    assert.ok(finger.rotation.x < -1.8)
    hands.update(0.2, 0, 100, 0, 0, frame)
    assert.ok(finger.quaternion.equals(rest))
  }
})

test('cleanup grip opens on the upward toss and returns control to the idle clip', (t) => {
  const { body, links } = rig()
  const clips = ['Idle', 'Hover', 'Fly'].map((name) => new T.AnimationClip(name, 1, []))
  const mix = flightMixer(body, clips)
  t.after(() => mix.dispose())
  const left = pos(links.Hand_L)
  const right = pos(links.Hand_R)
  const foot = pos(links.Foot_R)
  function grip(release) {
    mix.tick(0.016, { ...frame, grip: { weight: 1, release } })
    assert.deepEqual(pos(links.Hand_L), left)
    assert.deepEqual(pos(links.Foot_R), foot)
    return pos(links.Hand_R)
  }
  const hold = grip(0)
  assert.ok(links.Index_R.quaternion.angleTo(new T.Quaternion()) > 1)
  const toss = grip(1)
  assert.ok(toss.z > hold.z && toss.y > hold.y)
  assert.ok(links.Index_R.quaternion.equals(new T.Quaternion()))
  mix.tick(0.016, frame)
  assert.deepEqual(pos(links.Hand_R), right)
})
