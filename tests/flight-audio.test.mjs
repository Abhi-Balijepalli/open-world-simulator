import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { districtMotors, flightLoad, passingCar } from '../src/flightAudio.ts'
import { spawn } from '../src/world.ts'

test('thrust follows acceleration and boost, with separate air, gravity and water response', () => {
  const p = spawn()
  const idle = flightLoad(p, false, false)
  assert.ok(idle.jet > 0 && idle.flow === 0)
  assert.deepEqual(flightLoad(p, true, false), idle)
  p.grounded = true
  assert.equal(flightLoad(p, true, false).jet, 0)
  p.grounded = false
  p.az = 200
  assert.ok(flightLoad(p, false, false).jet > idle.jet)
  p.az = 0
  p.speed = p.vz = 62
  const cruise = flightLoad(p, false, false)
  assert.ok(cruise.jet > idle.jet && cruise.flow > 0)
  p.speed = p.vz = 370
  const full = flightLoad(p, true, false)
  assert.ok(full.jet > cruise.jet && full.flow > cruise.flow)
  assert.equal(flightLoad(p, true, true).jet, 0)
  assert.equal(flightLoad(p, true, true).flow, full.flow)
  p.y = 18000
  assert.ok(flightLoad(p, true, false).flow < full.flow * 0.4)
  p.y = -7
  p.speed = p.vz = 13
  const dive = flightLoad(p, false, true)
  assert.ok(dive.wet && dive.city === 0 && dive.jet > 0)
})

test('a crossing car pans past the camera, falls in pitch and quiets down with distance', () => {
  const camera = new T.PerspectiveCamera()
  const player = spawn()
  const at = (x, speed = 12) => {
    districtMotors.clear()
    const pose = new T.Matrix4().makeRotationY(-Math.PI / 2).setPosition(x, -1.5, -4)
    districtMotors.record(3, camera.position, pose, speed, 'coupe')
    return passingCar(districtMotors.cars[0], camera, player)
  }
  const approaching = at(-12),
    side = at(0),
    receding = at(12)
  assert.ok(approaching.pan < -0.85 && side.pan === 0 && receding.pan > 0.85)
  assert.ok(approaching.firingHz > side.firingHz && side.firingHz > receding.firingHz)
  assert.ok(side.tire > receding.tire && receding.engine > at(55).engine * 5)
  assert.equal(at(0, 0).tire, 0)
  camera.rotation.y = Math.PI
  camera.updateMatrixWorld()
  assert.ok(at(12).pan < 0)
  assert.equal(at(12).firingHz, receding.firingHz)
  player.vx = 10
  assert.ok(at(12).firingHz > receding.firingHz)
  player.vx = -440
  assert.ok(at(12).firingHz > 0)
})
