import assert from 'node:assert/strict'
import test from 'node:test'
import { bedHeight } from '../src/bathymetry.ts'
import { waterContact } from '../src/waterContact.ts'
import { constrain, margin } from '../src/flightArea.ts'
import { flightToggle } from '../src/flightToggle.ts'
import { land, move, spawn, random, sole, shorelines, terrainHeight } from '../src/world.ts'

const dt = 1 / 120

function swimmer(x, z, vx, vz) {
  return { ...spawn(), x, z, y: -1.9, pitch: 0, yaw: Math.atan2(-vx, vz), vx, vz, speed: 40 }
}

test('boost cannot cross a pier corner between two water samples, but flight clears it', () => {
  // Sweep one boost tick over every mapped shoreline vertex from twelve
  // headings, offset 3 cm either side to include tiny slivers of land.
  let crossed = 0
  for (const ring of shorelines)
    for (const point of ring) {
      if (margin(point).distance < 3) continue
      for (let j = 0; j < 12; j++) {
        const dx = Math.sin((Math.PI * j) / 12),
          dz = Math.cos((Math.PI * j) / 12)
        for (const sign of [-1, 1]) {
          const x = point.x - 0.03 * sign * dz,
            z = point.z + 0.03 * sign * dx
          if (!land(x, z) || land(x - dx / 6, z - dz / 6) || land(x + dx / 6, z + dz / 6)) continue
          const p = swimmer(x - dx / 6, z - dz / 6, 40 * dx, 40 * dz)
          const ray = waterContact(p, { x: dx, y: 0, z: dz }, 1 / 3)
          assert.equal(ray?.surface, 'Shoreline')
          assert.ok(ray.distance > 0 && ray.distance <= 1 / 6 + 1e-9)
          const air = { ...p, y: 200 }
          move(p, 1, 0, 0, true, dt)
          for (const t of [0.25, 0.5, 0.75, 1]) {
            assert.equal(land(air.x + (p.x - air.x) * t, air.z + (p.z - air.z) * t), false)
          }
          // Several SoDo pier tips lie inside the perimeter braking zone.
          // Even there the airborne pilot must travel at least as fast
          // as the incoming velocity clipped to the mapped flight area.
          const incoming = { ...air }
          constrain(incoming, dt)
          move(air, 1, 0, 0, true, dt)
          assert.ok(air.speed >= Math.hypot(incoming.vx, incoming.vz) - 1e-6)
          crossed++
        }
      }
    }
  assert.ok(crossed > 1200)
})

test('Ship Canal glancing strike slides along the wall, stops at the inside corner and can reverse', () => {
  const p = swimmer(887.568416, -3594.408892, -39.103377, -8.421752)
  const start = { ...p }
  for (let i = 0; i < 70; i++) {
    move(p, 1, 0, 0, true, dt)
    assert.equal(land(p.x, p.z), false)
    if (i === 0) assert.ok(Math.abs(p.speed - 32) < 0.01)
  }
  assert.equal(p.speed, 0)
  assert.ok(Math.hypot(p.x - start.x, p.z - start.z) > 4.5)
  const corner = { ...p }
  for (let i = 0; i < 30; i++) {
    move(p, -1, 0, 0, true, dt)
    assert.equal(land(p.x, p.z), false)
  }
  assert.ok(Math.hypot(p.x - corner.x, p.z - corner.z) > 1)
})

test('late F and Shift+F landings stay dry inside stopping distance and permit takeoff again', () => {
  const rand = random(489)
  for (let seed = 0; seed < 128; seed++) {
    const vy = -rand() * 260,
      vx = rand() * 245,
      y = 0.01 + 90 * rand()
    const p = { ...spawn(), x: -1330, z: 840, y, yaw: -1.36, vx, vy, speed: Math.hypot(vx, vy) }
    const lift = flightToggle()
    lift.toggle(p, seed % 2 === 0)
    for (let i = 0; i < 120 * 12 && lift.active; i++) {
      const assisted = lift.active
      const u = lift.vertical(p, dt)
      move(p, 0, 0, u, false, dt, lift.braking, false, terrainHeight, assisted)
      assert.ok(p.y >= 0)
    }
    assert.equal(lift.active, false)
    assert.ok(p.y < 0.0001)
    assert.ok(p.speed < 0.05)
    lift.toggle(p)
    move(p, 0, 0, lift.vertical(p, dt), false, dt, false, false, terrainHeight, true)
    assert.ok(p.vy > 0)
  }
})

test('manual dives, braking and freefall still penetrate the surface and stop at the bed', () => {
  for (const [vertical, brake, fall] of [
    [-1, false, false],
    [0, true, false],
    [0, false, true],
  ]) {
    const p = { ...spawn(), x: -1330, z: 840, y: 0.005, vy: -100, speed: 100 }
    move(p, 0, 0, vertical, true, dt, brake, fall)
    assert.ok(p.y < 0)
    const floor = bedHeight(p.x, p.z) + sole
    for (let i = 0; i < 240; i++) move(p, 0, 0, -1, true, dt)
    assert.equal(p.y, floor)
    assert.equal(p.grounded, false)
    // A teleport near the floor must not retain stale walking traction.
    p.y = floor - 1
    const swimming = { ...p }
    p.grounded = true
    move(p, 1, 0, 0, true, dt)
    move(swimming, 1, 0, 0, true, dt)
    assert.equal(p.speed, swimming.speed)
    assert.equal(p.y, bedHeight(p.x, p.z) + sole)
    assert.equal(p.grounded, false)
    for (let i = 0; i < 240; i++) move(p, 0, 0, 1, true, dt)
    assert.ok(p.y > 0)
  }
})
