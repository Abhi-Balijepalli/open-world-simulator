import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { shoulderJets } from '../src/shoulderJets.ts'

const v = (x, y, z) => new T.Vector3(x, y, z)
const miss = () => false
function near(p, q) {
  assert.ok(p.distanceTo(q) < 1e-7, p.toArray() + ' vs ' + q.toArray())
}
function fixture() {
  const scene = new T.Scene(),
    rig = new T.Group(),
    chest = new T.Bone()
  scene.add(rig)
  rig.add(chest)
  rig.visible = false
  const [right, left] = ['R', 'L'].map((side, i) => {
    const bone = new T.Bone()
    bone.name = 'Launcher_' + side
    bone.position.set(i ? 0.239 : -0.239, 0.327, 0.046)
    chest.add(bone)
    return bone
  })
  const jets = shoulderJets(scene)
  return {
    scene,
    rig,
    chest,
    right,
    left,
    jets,
    jet: (s) => scene.getObjectByName('Shoulder jet ' + s),
  }
}

test('hidden first-person rig deploys in pilot axes and restores the animated translations', () => {
  const { rig, chest, jets, right, left, jet } = fixture()
  rig.position.set(82, 39, -240)
  rig.rotation.set(-0.43, 0.64, 0.27)
  chest.rotation.x = 1.25
  chest.scale.setScalar(0.964)
  const goal = v(150, 75, 32)
  const displacement = v(-0.048, 0.112, -0.036).applyQuaternion(rig.quaternion)
  const rest = right.position.clone(),
    start = right.getWorldPosition(v())
  assert.equal(jets.launch(rig, goal), true)
  jets.tick(0.1, miss)
  near(right.getWorldPosition(v()), start.clone().addScaledVector(displacement, 0.5))
  jets.prepare()
  near(right.position, rest)
  // Simulate an animation key changing between frames.
  right.position.y += 0.02
  const keyed = right.position.clone()
  const deployed = right.getWorldPosition(v()).add(displacement)
  jets.tick(0.1, miss)
  near(right.getWorldPosition(v()), deployed)
  assert.equal(jet('R').visible, false)
  jets.tick(0.01, miss)
  assert.equal(jet('R').visible, true)
  near(jet('R').position, deployed)
  assert.equal(jet('L').visible, false)
  rig.position.x += 3
  jets.tick(0.125, miss)
  assert.equal(jet('L').visible, true)
  near(jet('L').position, left.getWorldPosition(v()))
  assert.ok(jet('R').children[0].scale.x > jet('L').children[0].scale.x)
  jets.tick(0.45, miss)
  near(right.getWorldPosition(v()), deployed.add(v(3, 0, 0)).addScaledVector(displacement, -0.5))
  jets.tick(0.22, miss)
  near(right.position, keyed)
})

test('sweeps join continuously, stop at the first hit and reach the copied target even in long frames', () => {
  const { scene, jets, rig, jet } = fixture()
  const target = v(0, 4, 78),
    aim = target.clone()
  assert.ok(jets.launch(rig, aim))
  aim.z = 400
  let hits = 0,
    segments = 0
  let last
  function impact(origin, direction, distance) {
    assert.ok(distance > 0 && Math.abs(direction.length() - 1) < 1e-9)
    if (origin.x < 0) {
      hits++
      return true
    }
    if (last) near(origin, last)
    last = origin.clone().addScaledVector(direction, distance)
    segments++
    return false
  }
  jets.tick(0.8, impact)
  assert.equal(hits, 1)
  assert.equal(jet('R').visible, false)
  assert.equal(scene.getObjectByName('Shoulder plume R').visible, false)
  assert.ok(jet('L').visible && segments > 3)
  assert.ok(
    scene
      .getObjectByName('Shoulder plume L')
      .geometry.attributes.position.array.every(Number.isFinite),
  )
  const { normal, position } = scene.getObjectByName('Shoulder plume L').geometry.attributes
  assert.equal(normal.count, position.count)
  const n = new T.Vector3()
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i)
    assert.ok(Math.abs(n.lengthSq() - 1) < 1e-5)
  }
  jets.tick(1.49, impact)
  assert.equal(hits, 1)
  near(last, target)
  assert.equal(jet('L').visible, false)
  assert.equal(jets.launch(rig, target), false)
  jets.tick(0.01, impact)
  assert.equal(jets.cooldown, 0)
  assert.ok(jets.launch(rig, target))
})

test('reset cancels delayed releases, restores both pods, and reuses scene objects', () => {
  const { scene, rig, jets, right, left } = fixture()
  const count = scene.children.length
  const start = [right.position.clone(), left.position.clone()]
  assert.equal(jets.launch(new T.Group(), v()), false)
  assert.equal(jets.launch(rig, v(NaN, 0, 0)), false)
  for (let i = 0; i < 8; i++) {
    assert.ok(jets.launch(rig, v(0, 2, 15)))
    jets.tick(0.25, miss)
    jets.reset()
    jets.tick(4, () => assert.fail('cancelled launcher fired'))
    near(right.position, start[0])
    near(left.position, start[1])
    assert.equal(scene.children.length, count)
    assert.equal(
      scene.children.some((o) => o.visible),
      false,
    )
  }
})
