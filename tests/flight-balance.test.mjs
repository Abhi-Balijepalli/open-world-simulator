import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { flightMixer } from '../src/suitMotion.ts'
import { palmAim } from '../src/palmAim.ts'
import { overdrivePose } from '../src/overdrivePose.ts'

// Deliberately leave joints unkeyed so a stale procedural transform cannot
// be concealed by the next clip sample. The two shoulder bases are mirrored.
function pilot(t) {
  const body = new T.Group()
  const parts = {}
  function joint(parent, name, x, y) {
    const b = (parts[name] = new T.Bone())
    b.name = name
    b.position.set(x, y, 0)
    parent.add(b)
    return b
  }
  const hips = joint(body, 'Hips', 0, 0)
  const chest = joint(joint(hips, 'Spine', 0, 0.16), 'Chest', 0, 0.17)
  joint(joint(chest, 'Neck', 0, 0.33), 'Head', 0, 0.09)
  for (const [side, sign] of [
    ['L', 1],
    ['R', -1],
  ]) {
    const collar = joint(chest, 'Clavicle_' + side, sign * 0.24, 0.2)
    collar.rotation.y = sign * 1.18
    const arm = joint(collar, 'UpperArm_' + side, 0, 0)
    arm.rotation.y = -collar.rotation.y
    const elbow = joint(arm, 'Forearm_' + side, 0, -0.26)
    const hand = joint(elbow, 'Hand_' + side, 0, -0.28)
    joint(hand, 'Palm_' + side, 0, -0.08)
    const thigh = joint(hips, 'Thigh_' + side, sign * 0.12, 0)
    joint(joint(thigh, 'Shin_' + side, 0, -0.47), 'Foot_' + side, 0, -0.47)
  }
  const rest = Object.values(parts).map((b) => b.quaternion.clone())
  const clips = ['Idle', 'Hover', 'Fly', 'DualFire', 'AirBrake', 'Takeoff', 'HardLand'].map(
    (name) => new T.AnimationClip(name, name === 'AirBrake' ? 0.6 : 1, []),
  )
  const mixer = flightMixer(body, clips)
  t.after(() => mixer.dispose())
  function frame(values = {}, n = 1, dt = 1 / 60, brace = 0) {
    const p = { yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, strafe: 0, ...values }
    p.speed = Math.hypot(p.vx, p.vy, p.vz)
    let pose
    for (let i = 0; i < n; i++) pose = mixer.tick(dt, p, brace)
    return pose
  }
  const pos = (name) => parts[name].getWorldPosition(new T.Vector3())
  const checkRest = () =>
    Object.values(parts).forEach((b, i) => assert.ok(b.quaternion.angleTo(rest[i]) < 1e-6, b.name))
  return { frame, pos, mixer, body, checkRest }
}

test('thrust leans into acceleration and sideslip banks relative to the flight heading', (t) => {
  const { frame, pos } = pilot(t)
  assert.ok(frame({ az: 125 }).pitch > 0.16)
  assert.ok(frame({ az: -125 }, 18).pitch < -0.16)
  const right = frame({ yaw: Math.PI / 2, vx: -90, vz: 43, az: -180 }, 60)
  assert.ok(right.roll > 0.35 && right.roll <= 0.94)
  assert.ok(right.yawOffset > 0.18 && right.yawOffset <= 0.22)
  assert.ok(pos('Shin_R').z > pos('Shin_L').z + 0.03)
  const left = frame({ yaw: Math.PI / 2, vx: -90, vz: -43, az: 180 }, 60)
  assert.ok(Math.abs(left.roll + right.roll) < 0.001)
  assert.ok(pos('Shin_L').z > pos('Shin_R').z + 0.03)
})

test('high speed turns bank more than stationary look and stay smooth across yaw wrap', (t) => {
  function turn(speed, hz) {
    const { frame } = pilot(t)
    let pose
    for (let i = 0; i <= hz; i++) {
      const yaw = (6.1 + i / hz) % (2 * Math.PI)
      pose = frame({ yaw, vx: -speed * Math.sin(yaw), vz: speed * Math.cos(yaw) }, 1, 1 / hz)
      assert.ok(pose.roll >= 0 && pose.roll <= 0.94)
    }
    return pose.roll
  }
  const fast = turn(170, 60)
  assert.ok(fast > turn(0, 60) + 0.2)
  assert.ok(Math.abs(fast - turn(170, 24)) < 0.001)
})

test('hover draws the left knee forward, shifts the hips and releases into cruise', (t) => {
  const { frame, pos, mixer, checkRest } = pilot(t)
  const stagger = () => pos('Foot_L').y - pos('Foot_R').y
  for (let i = 0; i < 300; i++) {
    frame({})
    assert.ok(stagger() > 0.2 && stagger() < 0.41)
    assert.ok(pos('Shin_L').z - pos('Shin_R').z > 0.31)
    assert.ok(pos('Thigh_L').y > pos('Thigh_R').y)
  }
  frame({ vz: 60 }, 90)
  assert.ok(Math.abs(stagger()) < 0.01)
  frame({})
  assert.ok(stagger() < 0.05)
  frame({}, 80)
  assert.ok(stagger() > 0.2)
  mixer.reset()
  checkRest()
})

test('ascending and descending hover shift the leading knee and helmet without banking', (t) => {
  const { frame, pos, body } = pilot(t)
  function height(vy) {
    const pose = frame({ vy }, 75)
    assert.equal(pose.roll, 0)
    const forward = new T.Vector3(0, 0, 1)
    const head = body.getObjectByName('Head')
    forward.applyQuaternion(head.getWorldQuaternion(new T.Quaternion()))
    return { gaze: forward.y, stagger: pos('Shin_R').z - pos('Shin_L').z }
  }
  const rise = height(36)
  const sink = height(-36)
  assert.ok(rise.gaze > sink.gaze + 0.2)
  assert.ok(rise.stagger > sink.stagger + 0.1)
})

test('braking flares both palms, recovery releases them, and freefall spreads arms and legs', (t) => {
  const { frame, pos, mixer } = pilot(t)
  frame({ vz: 90 })
  frame({ braking: true, vz: 24, az: -310 }, 12)
  assert.equal(mixer.state, 'AirBrake')
  assert.ok(pos('Palm_L').x > 0.48 && pos('Palm_R').x < -0.48)
  assert.ok(pos('Palm_L').z > 0.38 && pos('Palm_R').z > 0.38)
  frame({}, 90)
  assert.ok(pos('Palm_L').z < 0.08)
  const span = pos('Palm_L').distanceTo(pos('Palm_R'))
  const fall = frame({ freefall: true, vy: -70 }, 120)
  assert.ok(fall.airPower < 0.001)
  assert.ok(pos('Palm_L').distanceTo(pos('Palm_R')) > span + 0.64)
  assert.ok(pos('Foot_L').distanceTo(pos('Foot_R')) > 0.46)
})

test('unkeyed joints retain no offsets after touchdown, previews, resets or full bracing', (t) => {
  const { frame, checkRest, mixer } = pilot(t)
  const turn = { vx: -38, vy: -4, vz: 60, ax: -185 }
  for (let i = 0; i < 4; i++) {
    frame(turn, 240)
    const pose = frame(turn, 1, 1 / 60, 1)
    assert.ok(!pose.roll && !pose.pitch && !pose.yawOffset)
    checkRest()
    frame(turn)
    frame({ grounded: true })
    checkRest()
    frame(turn, 30)
    mixer.play('Takeoff')
    assert.equal(frame(turn).yawOffset, 0)
    checkRest()
    mixer.reset()
    checkRest()
  }
})

test('the palm shot overrides a braking flare and all three pose layers unwind in reverse', (t) => {
  const { frame, pos, body, mixer, checkRest } = pilot(t)
  const camera = new T.PerspectiveCamera()
  camera.rotation.y = Math.PI
  const aim = palmAim(body, camera)
  const core = overdrivePose(body, camera)
  frame({ vz: 90 })
  mixer.shoot(false)
  aim.fire()
  for (let i = 0; i < 48; i++) {
    core.overdrive(i < 16 ? 0 : 1, 0)
    const brace = core.prepare(1 / 60)
    aim.prepare()
    frame({ braking: true, vz: 14, az: -120 }, 1, 1 / 60, brace)
    aim.tick(1 / 60)
    core.pose({ grounded: false, yaw: 0 })
    if (i === 14) assert.ok(pos('Hand_L').z > 0.49 && pos('Hand_R').z > 0.49)
  }
  assert.ok(pos('Hand_L').x > 0.56)
  core.reset()
  aim.reset()
  mixer.reset()
  checkRest()
})
