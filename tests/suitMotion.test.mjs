import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { flightMixer } from '../src/suitMotion.ts'

const essential = ['Idle', 'Hover', 'Fly']
const motions = [
  ...essential,
  'Walk',
  'Run',
  'Boost',
  'Takeoff',
  'AirBrake',
  'Land',
  'HardLand',
  'Knockdown',
  'GetUp',
  'Hit_L',
  'Hit_R',
  'Crash',
  'Breakthrough',
  'Fire_L',
  'Fire_R',
  'ServiceCheck',
]
const ground = { grounded: true }
const flight = { vz: 62, forward: 1 }
const walking = { ...ground, forward: 1, vz: 2.3 }

// Each synthetic clip places the thigh at a distinct height. An authored
// shot also moves one forearm away from a deliberately nonzero reference.
// This distinguishes an additive recoil from an absolute pose replacement.
function clip(name) {
  const y = motions.indexOf(name) + 1
  const tracks = [new T.VectorKeyframeTrack('Thigh_L.position', [0, 0.4], [0, y, 0, 0, y, 0])]
  for (const side of ['L', 'R']) {
    const fire = name === 'Fire_' + side
    const rest = fire ? 4 : 1
    tracks.push(
      new T.VectorKeyframeTrack(
        'Forearm_' + side + '.position',
        [0, 0.2, 0.4],
        [rest, 0, 0, rest + Number(fire), 0, 0, rest, 0, 0],
      ),
    )
  }
  return new T.AnimationClip(name, 0.4, tracks)
}

function near(actual, expected, tolerance = 0.001) {
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should approach ${expected}`)
}

function rig(t, names = motions) {
  const model = new T.Group()
  const [leg, left, right] = ['Thigh_L', 'Forearm_L', 'Forearm_R'].map((name) => {
    const bone = new T.Bone()
    bone.name = name
    model.add(bone)
    return bone
  })
  const mixer = flightMixer(model, names.map(clip))
  t.after(() => mixer.dispose())

  function tick(frame = {}, frames = 1) {
    const p = {
      grounded: false,
      pitch: 0,
      yaw: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      strafe: 0,
      forward: 0,
      crouch: false,
      boost: false,
      braking: false,
      wet: false,
      hit: false,
      freefall: false,
      ...frame,
    }
    p.speed = Math.hypot(p.vx, p.vy, p.vz)
    let pose
    for (let i = 0; i < frames; i++) pose = mixer.tick(1 / 60, p)
    return pose
  }
  function check(name, legPose = name) {
    assert.equal(mixer.state, name)
    near(leg.position.y, motions.indexOf(legPose) + 1)
  }
  return { mixer, tick, check, left, right }
}

test('ground gait blends through takeoff and hover into powered flight, near-vertical dive and braking', (t) => {
  const { tick, check } = rig(t)
  near(tick(ground).airPower, 0)
  check('Idle')
  tick(walking, 45)
  check('Walk')
  tick({ ...walking, vz: 7 }, 60)
  check('Run')
  tick({ vy: 10, hit: true })
  tick({ vy: 10 }, 8)
  check('Takeoff')
  near(tick({}, 45).airPower, 1)
  check('Hover')
  const transition = tick(flight)
  assert.ok(transition.cruise > 0 && transition.cruise < 1)
  tick(flight, 75)
  check('Fly')
  near(tick({ ...flight, boost: true, vz: 180 }, 60).sprint, 1)
  check('Boost')
  const dive = tick({ pitch: -1.5, vy: -90, vz: 6, strafe: 1 }, 75)
  check('Fly')
  near(dive.pitch, 1.5)
  assert.ok(dive.roll > 0.2)
  tick({ braking: true }, 9)
  check('AirBrake')
  const stopped = tick({ braking: true }, 60)
  check('Hover')
  near(stopped.cruise, 0)
  near(stopped.roll, 0)
})

test('landing outranks an impact and distinguishes normal descent from a hard landing', (t) => {
  for (const [vy, expected] of [
    [-5, 'Land'],
    [-24, 'HardLand'],
  ]) {
    const { tick, check } = rig(t)
    tick({ vy })
    tick({ ...ground, hit: true })
    tick(ground, 8)
    check(expected)
    tick(ground, 45)
    check('Idle')
    tick({ ...ground, crouch: true }, 60)
    check('Crouch', 'HardLand')
    tick(ground, 60)
    check('Idle')
  }
})

test('a grounded hit plays knockdown followed by recovery without retriggering on contact', (t) => {
  const { tick, check } = rig(t)
  tick(ground)
  tick({ ...ground, hit: true }, 10)
  check('Knockdown')
  tick({ ...ground, hit: true }, 24)
  check('GetUp')
  tick(ground, 32)
  check('Idle')
})

test('airborne impact outranks braking and chooses a reaction from speed, posture and bank', (t) => {
  for (const [before, impact, reaction] of [
    [flight, { ...flight, braking: true }, 'Breakthrough'],
    [flight, { vz: 19, braking: true }, 'Crash'],
    [{ strafe: 1 }, {}, 'Hit_L'],
    [{ strafe: -1 }, {}, 'Hit_R'],
  ]) {
    const { tick, check } = rig(t)
    tick(before)
    tick({ ...impact, hit: true })
    tick(impact, 8)
    check(reaction)
  }
})

test('unpowered falls and submerged movement use a flying pose with different thrust', (t) => {
  const { tick, check } = rig(t)
  near(tick({ freefall: true, vy: -30 }).airPower, 0)
  check('Fly')
  const underwater = tick({ wet: true, vx: 9 }, 45)
  near(underwater.airPower, 0.47)
  check('Fly')
})

test('braking restores thrust while the gravity key is still down', (t) => {
  const { tick, check } = rig(t)
  const falling = tick({ freefall: true, boost: true, vy: -30 })
  check('Fly')
  near(falling.airPower, 0)
  near(falling.sprint, 0)
  const stopped = tick({ freefall: true, braking: true }, 70)
  check('Hover')
  near(stopped.airPower, 1)
  near(stopped.cruise, 0)
  near(tick({ freefall: true, vy: -5 }, 60).airPower, 0)
  check('Fly')
})

test('submerged vertical controls keep the nozzles down and re-enable aquatic thrust', (t) => {
  const { tick, check } = rig(t)
  tick({ freefall: true, vy: -12 })
  for (const vy of [-13, 0, 13]) {
    const vertical = tick({ freefall: true, wet: true, vy }, 70)
    near(vertical.airPower, 0.47)
    near(vertical.cruise, 0)
    check('Hover')
  }
  const swim = tick({ freefall: true, wet: true, forward: 1, vz: 13 }, 70)
  near(swim.airPower, 0.47)
  check('Fly')
  const steep = tick({ wet: true, forward: 1, pitch: 1.5, vy: 13, vz: 1 }, 70)
  near(steep.pitch, -1.5)
  check('Fly')
})

test('additive fire preserves the active leg pose and uses only the selected arm', (t) => {
  for (const [frame, pose, fireLeft] of [
    [flight, 'Fly', true],
    [walking, 'Walk', false],
  ]) {
    const { mixer, tick, check, left, right } = rig(t)
    tick(frame)
    check(pose)
    mixer.shoot(fireLeft)
    tick(frame, 12)
    check(fireLeft ? 'Fire_L' : 'Fire_R', pose)
    near(left.position.x, fireLeft ? 2 : 1)
    near(right.position.x, fireLeft ? 1 : 2)
    tick(frame, 20)
    check(pose)
    near(left.position.x, 1)
    near(right.position.x, 1)
  }
})

test('preview plays unknown and unmodified authored clips, then resets directly into gameplay', (t) => {
  const { mixer, tick, check, right } = rig(t)
  tick(ground)
  mixer.play('ServiceCheck')
  assert.ok(mixer.previewing)
  tick({ hit: true, boost: true }, 40)
  check('ServiceCheck')
  mixer.play('Fire_R')
  tick(flight, 12)
  check('Fire_R')
  near(right.position.x, 5)
  mixer.reset()
  assert.ok(!mixer.previewing)
  tick(flight)
  check('Fly')
  near(right.position.x, 1)
  mixer.play('Boost')
  const preview = tick(ground)
  assert.equal(preview.sprint, 1)
  assert.equal(preview.airPower, 1)
  mixer.play('Missing')
  assert.ok(!mixer.previewing)
  tick(ground)
  check('Idle')
})

test('partial packs reuse available gait and flight loops without losing weight', (t) => {
  for (const walk of [false, true]) {
    const { mixer, tick, check } = rig(t, walk ? [...essential, 'Walk'] : essential)
    tick({ ...walking, vz: 7, crouch: true })
    check(walk ? 'Walk' : 'Idle')
    mixer.shoot(true)
    tick({ ...flight, boost: true }, 80)
    check('Fly')
    tick({ braking: true }, 75)
    check('Hover')
  }
  for (const missing of essential) {
    const clips = motions.filter((name) => name !== missing).map(clip)
    assert.throws(() => flightMixer(new T.Group(), clips), new RegExp('Missing pose ' + missing))
  }
})
