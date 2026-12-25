import { test } from 'node:test'
import assert from 'node:assert/strict'
import { move, sole, spawn, terrainHeight } from '../src/world.ts'

const level = (speed = 0) => ({ ...spawn(), pitch: 0, yaw: 0, vz: speed, speed })
const dt = 1 / 120
const thrust = (p) => Math.hypot(p.ax, p.ay, p.az)

test('steady flight spools up, carries its weight, then trims without oscillating', () => {
  const up = level(),
    down = level(),
    forward = level()
  const acceleration = []
  for (let i = 0; i < 60; i++) {
    move(up, 0, 0, 1, false, dt)
    move(down, 0, 0, -1, false, dt)
    move(forward, 1, 0, 0, false, dt)
    acceleration.push(forward.az)
    assert.ok(forward.az >= 0 && forward.az <= 208 && forward.speed <= 62)
    if (i === 18) {
      assert.ok(up.vy < forward.vz && forward.vz < -down.vy)
      assert.ok(-down.ay - up.ay > 18)
    }
  }
  assert.ok(acceleration[0] > 0 && acceleration[0] < 24)
  assert.ok(acceleration[6] > acceleration[0] && acceleration[12] > 200)
  assert.ok(acceleration[42] < 100 && acceleration[42] > 0)
  assert.equal(forward.speed, 62)
  assert.equal(forward.y, 185)
  assert.equal(thrust(forward), 0)
})

test('a boost turn banks across the previous heading and a reversal passes through low speed', () => {
  const bank = level(370),
    reverse = level(370)
  let slowest = Infinity
  for (let i = 1; i <= 180; i++) {
    move(bank, 0, 1, 0, true, dt)
    move(reverse, -1, 0, 0, true, dt)
    slowest = Math.min(slowest, reverse.speed)
    assert.ok(thrust(bank) < 850 && thrust(reverse) < 850)
    if (i === 24) {
      assert.ok(bank.vx < -45 && bank.vz > 280)
      assert.ok(reverse.vz > 250)
    }
  }
  assert.ok(slowest < 4)
  assert.ok(bank.vx < -370 && bank.vz === 0)
  assert.ok(reverse.vz < -370)
})

test('suit telemetry tracks the powered world velocity change even during a bank and brake', () => {
  const p = level()
  p.yaw = 0.87
  p.pitch = 0.31
  for (let i = 0; i < 180; i++) {
    const { vx, vy, vz } = p
    move(p, 1, i >= 60 ? -1 : 0, 0, true, dt, i >= 120)
    assert.ok(Math.abs(p.ax - (p.vx - vx) / dt) < 1e-8)
    assert.ok(Math.abs(p.ay - (p.vy - vy) / dt) < 1e-8)
    assert.ok(Math.abs(p.az - (p.vz - vz) / dt) < 1e-8)
  }
  assert.equal(p.speed, 0)
  assert.equal(thrust(p), 0)
})

test('brakes arrest a boost progressively and a cruise within a car length across physics rates', () => {
  for (const hz of [120, 144, 180, 240]) {
    for (const speed of [62, 350]) {
      const p = level(speed),
        coast = level(speed)
      const start = p.z
      let n = 0
      while (p.speed > 0 && n < hz) {
        n++
        move(p, 1, 0, 0, true, 1 / hz, true)
        move(coast, 0, 0, 0, true, 1 / hz)
        assert.ok(p.vz >= 0 && p.az <= 0 && thrust(p) < 1250)
      }
      assert.equal(p.speed, 0)
      assert.ok(coast.speed > 10)
      const distance = p.z - start
      if (speed === 350) {
        assert.ok(n / hz >= 0.33 && n / hz <= 0.45)
        assert.ok(distance > 58 && distance < 70)
      } else {
        assert.ok(n / hz < 0.15 && distance < 4)
      }
      for (let i = 0; i < hz; i++) move(coast, 0, 0, 0, false, 1 / hz)
      assert.equal(coast.speed, 0)
      assert.ok(coast.z > p.z)
    }
  }
})

test('ballistic flight, walking and hard contact never register an engine impulse', () => {
  const p = level()
  move(p, 1, 0, 0, true, dt)
  assert.ok(thrust(p) > 0)
  move(p, 1, 0, 0, true, dt, false, true)
  assert.ok(p.vy < 0)
  assert.equal(thrust(p), 0)
  p.y = terrainHeight(p.x, p.z) + sole + 0.01
  p.vy = -32
  move(p, 1, 0, -1, true, dt)
  assert.equal(p.grounded, true)
  assert.equal(thrust(p), 0)
  move(p, 1, 0, 0, false, dt)
  assert.ok(p.speed > 0)
  assert.equal(thrust(p), 0)
  const water = { ...level(120), x: -1600, z: 0, y: 0.02, vy: -65 }
  move(water, 0, 0, -1, true, dt)
  assert.ok(water.y < 0 && water.vz < 30)
  assert.equal(thrust(water), 0)
})
