import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { flightToggle } from '../src/flightToggle.ts'
import { move, sole, spawn, terrainHeight } from '../src/world.ts'
import { collisionGrid, moveAgainstBuildings } from '../src/structure.ts'
import { flightMixer } from '../src/suitMotion.ts'

const pavement = (x, z) => terrainHeight(x, z) + 0.156
function street() {
  const p = spawn()
  p.y = pavement(p.x, p.z) + sole
  p.grounded = true
  return p
}

// Input and animation run once per display frame. Movement and contacts use
// the same substeps as the game so the mixer sees the last airborne velocity.
function frame(lift, p, fps, contacts) {
  const steps = Math.ceil(120 / fps)
  const dt = 1 / (fps * steps)
  for (let i = 0; i < steps; i++) {
    const previous = { ...p }
    const input = lift.vertical(p, dt)
    assert.ok(Math.abs(input) <= 1)
    move(p, 0, 0, input, false, dt, lift.braking, false, pavement)
    contacts?.(previous)
  }
}

test('F lifts from paving, settles into hover, and selects the intended touchdown clip', () => {
  for (const fps of [10, 12, 30, 60, 120, 144]) {
    for (const heavy of [false, true]) {
      const p = street()
      const floor = p.y
      const lift = flightToggle(pavement)
      const clips = ['Idle', 'Hover', 'Fly', 'Takeoff', 'Land', 'HardLand'].map(
        (n) => new T.AnimationClip(n, 0.5, []),
      )
      const mixer = flightMixer(new T.Group(), clips)
      const states = new Set()
      function tick() {
        mixer.tick(1 / fps, {
          ...p,
          forward: 0,
          strafe: 0,
          boost: false,
          braking: false,
          hit: false,
          wet: false,
          freefall: false,
          crouch: false,
        })
        states.add(mixer.state)
      }
      tick()
      lift.toggle(p, false)
      for (let i = 0; i < fps; i++) {
        const before = p.y
        frame(lift, p, fps)
        assert.ok(p.y >= before - 1e-6)
        tick()
      }
      assert.ok(states.has('Takeoff'))
      assert.equal(mixer.state, 'Hover')
      assert.ok(Math.abs(p.y - floor - 2.45) < 0.002)
      assert.equal(p.vy, 0)
      assert.equal(lift.active, false)
      lift.toggle(p, heavy)
      for (let i = 0; i < fps * 2; i++) {
        frame(lift, p, fps)
        tick()
        assert.ok(p.y >= floor)
      }
      assert.ok(states.has(heavy ? 'HardLand' : 'Land'), 'Unexpected state at ' + fps + ' Hz')
      assert.equal(states.has(heavy ? 'Land' : 'HardLand'), false)
      assert.equal(mixer.state, 'Idle')
      assert.equal(p.y, floor)
      assert.equal(p.grounded, true)
      assert.equal(lift.active, false)
      mixer.dispose()
    }
  }
})

test('descent brakes horizontal movement and limits vertical speed from altitude', () => {
  for (const heavy of [false, true]) {
    const p = { ...spawn(), vx: 65, speed: 65 }
    const lift = flightToggle(pavement)
    lift.toggle(p, heavy)
    frame(lift, p, 10)
    assert.ok(p.vx < 40 && p.vy === 0)
    let peak = 0,
      contact = 0
    for (let i = 0; i < 2000 && !p.grounded; i++) {
      contact = -p.vy
      frame(lift, p, 120)
      peak = Math.max(peak, -p.vy)
    }
    assert.equal(p.grounded, true)
    assert.ok(Math.abs(peak - (heavy ? 41 : 14)) < 0.001)
    assert.ok(heavy ? contact > 18 : contact < 7)
  }
})

test('swept building contact stops descent and allows another launch from the roof', () => {
  const p = { ...spawn(), x: 0, z: 0, y: 120 }
  const lift = flightToggle(pavement)
  const sweep = collisionGrid([
    {
      x: 0,
      z: 0,
      w: 12,
      d: 12,
      h: 40,
      base: 45,
      hp: 3,
      ring: [
        { x: -6, z: -6 },
        { x: 6, z: -6 },
        { x: 6, z: 6 },
        { x: -6, z: 6 },
      ],
    },
  ])
  const collide = (previous) =>
    moveAgainstBuildings(p, previous, sweep, () => assert.fail('Unintended fracture'))
  lift.toggle(p, false)
  for (let i = 0; i < 240 && lift.active; i++) frame(lift, p, 60, collide)
  assert.equal(p.grounded, true)
  assert.ok(Math.abs(p.y - 85 - sole) < 1e-6)
  lift.toggle(p, false)
  for (let i = 0; i < 60; i++) frame(lift, p, 60, collide)
  assert.ok(Math.abs(p.y - 85 - sole - 2.45) < 0.002)
})

test('normal and heavy landing settle over open water without a submerged frame', () => {
  for (const heavy of [false, true]) {
    for (const y of [0.002, 1.02, 2.45, 40]) {
      const p = { ...spawn(), x: -1600, z: 0, y }
      const lift = flightToggle()
      lift.toggle(p, heavy)
      for (let i = 0; i < 600; i++) {
        frame(lift, p, 120)
        assert.ok(p.y >= 0)
      }
      assert.ok(p.y < 0.0001)
      assert.equal(p.vy, 0)
      assert.equal(lift.active, false)
    }
  }
})

test('reset releases control immediately and a submerged toggle stays inactive', () => {
  const p = street()
  const lift = flightToggle()
  assert.equal(lift.vertical(p, 1 / 60), 0)
  lift.toggle(p, false)
  assert.equal(lift.vertical(p, 0), 0)
  frame(lift, p, 60)
  assert.equal(lift.active, true)
  lift.reset()
  assert.equal(lift.vertical(p, 1 / 60), 0)
  p.vx = 120
  lift.toggle(p)
  assert.ok(lift.braking)
  lift.reset()
  assert.ok(!lift.braking)
  p.y = -3
  lift.toggle(p, true)
  assert.equal(lift.active, false)
})

test('landing over water arrests lateral boost before either descent profile engages', () => {
  for (const [x, z, y, yaw, side] of [
    // Bay hover + Shift+D and Elliott Bay + Shift+A.
    [-1200, 160, 1.74, -1.703, 1],
    [-1330, 840, 7, -1.35, -1],
  ]) {
    for (const fps of [30, 120, 144]) {
      for (const heavy of [false, true]) {
        const p = { ...spawn(), x, y, z, yaw }
        const lift = flightToggle()
        for (let i = 0; i < 120 && p.speed < 350; i++) move(p, 0, side, 0, true, 1 / 120)
        assert.ok(p.speed > 345)
        lift.toggle(p, heavy)
        assert.equal(lift.braking, true)
        for (let i = 0; i < fps * 3 && lift.active; i++) {
          frame(lift, p, fps)
          assert.ok(p.y >= 0, 'Water landing triggered a dive')
          if (Math.hypot(p.vx, p.vz) > 0.05) assert.equal(p.y, y)
        }
        assert.ok(p.y < 0.0001)
        assert.equal(p.speed, 0)
        assert.equal(lift.active, false)
      }
    }
  }
})

test('F uses the powered brake on a descending boost and relaunches from a settled waterline', () => {
  for (const heavy of [false, true]) {
    const p = { ...spawn(), x: -1330, z: 840, y: 7, yaw: -1.35, pitch: 0.03 }
    const lift = flightToggle()
    for (let i = 0; i < 120 && p.speed < 350; i++) move(p, -1, 0, 0, true, 1 / 120)
    assert.ok(p.vy < -10 && p.y < 4)
    lift.toggle(p, heavy)
    assert.ok(lift.braking)
    for (let i = 0; i < 300 && lift.active; i++) {
      frame(lift, p, 120)
      assert.ok(p.y >= 0)
    }
    assert.ok(!lift.active && !lift.braking && p.y < 0.0001)
    const surface = p.y
    lift.toggle(p)
    for (let i = 0; i < 120; i++) frame(lift, p, 120)
    assert.ok(!p.grounded && !lift.active && Math.abs(p.y - surface - 2.45) < 0.002)
    assert.equal(p.speed, 0)
    p.y = 0
    lift.toggle(p)
    frame(lift, p, 120)
    assert.ok(p.vy > 0 && !p.grounded)
    lift.reset()
    assert.ok(!lift.braking)
  }
})
