import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { speedBlur } from '../src/speedBlur.ts'
import { optics } from '../src/optics.ts'

const pilot = { x: 0, y: 90, z: -5, speed: 380, vx: 0, vy: 0, vz: -380, grounded: false }

function chaseCamera() {
  const camera = new T.PerspectiveCamera(74, 1.6, 0.12, 250000)
  camera.position.set(0, 91, 0)
  camera.updateMatrixWorld()
  return camera
}

test('the shutter opens at local Mach 1 and fades through braking without a subsonic trigger', () => {
  const motion = speedBlur()
  const camera = chaseCamera()
  const at = (y, speed, time) => {
    motion.update({ ...pilot, speed, y, vz: -speed }, camera, true, false, time)
    return motion.flow.x
  }
  assert.equal(at(90, 342, 10), 0)
  assert.equal(at(11000, 294, 20), 0)
  const onset = at(11000, 295, 40)
  const sustained = at(11000, 400, 90)
  const decaying = at(11000, 280, 110)
  assert.ok(onset > 0 && sustained > onset && sustained < 1)
  assert.ok(decaying > 0 && decaying < sustained)
  for (let ms = 120; ms <= 500; ms += 10) at(11000, 280, ms)
  assert.equal(motion.flow.x, 0)
})

test('screen motion follows the camera basis and the protected area follows the pilot', () => {
  const motion = speedBlur()
  const camera = chaseCamera()
  motion.update(pilot, camera, true, false, 20)
  const { flow, guard } = motion
  assert.equal(flow.y, 1)
  assert.equal(Math.hypot(flow.z, flow.w), 0)
  const projected = new T.Vector3(pilot.x, pilot.y, pilot.z).project(camera)
  assert.equal(guard.x, 0.5 + projected.x * 0.5)
  assert.equal(guard.y, 0.5 + projected.y * 0.5)
  const fullBoom = guard.z
  camera.position.z = -2
  camera.updateMatrixWorld()
  motion.update(pilot, camera, true, false, 40)
  assert.ok(guard.z > 0 && guard.z < fullBoom)
  camera.rotation.z = Math.PI / 2
  camera.updateMatrixWorld()
  motion.update({ ...pilot, vx: 380, vz: 0 }, camera, true, true, 60)
  assert.ok(Math.abs(flow.y) + Math.abs(flow.z) < 1e-6 && flow.w > 0)
  assert.ok(guard.z < 0, 'helmet must protect both gauntlets')
})

test('camera motion off, scenic view, water contact and landing cancel the effect immediately', () => {
  const camera = chaseCamera()
  for (const conflict of ['disabled', 'scenic', 'water', 'ground']) {
    const motion = speedBlur()
    camera.visible = true
    motion.update(pilot, camera, true, false, 20)
    assert.ok(motion.flow.x > 0)
    camera.visible = conflict !== 'scenic'
    const p = { ...pilot, grounded: conflict === 'ground', y: conflict === 'water' ? -1 : 90 }
    motion.update(p, camera, conflict !== 'disabled', false, 40)
    assert.equal(motion.flow.x, 0)
  }
})

test('WebGL skips normal frames, reuses the frame copy and folds blur into Ultra bloom', () => {
  const copies = [],
    draws = []
  let target, read
  const gl = {
    READ_FRAMEBUFFER: 0x8ca8,
    COLOR_BUFFER_BIT: 0x4000,
    NEAREST: 0x2600,
    bindFramebuffer(binding, source) {
      assert.equal(binding, this.READ_FRAMEBUFFER)
      read = source
    },
    blitFramebuffer(...args) {
      assert.equal(read, null)
      assert.deepEqual(args, [0, 0, 800, 500, 0, 0, 800, 500, this.COLOR_BUFFER_BIT, this.NEAREST])
      assert.equal(target.texture.internalFormat, 'RGB8')
      assert.equal(target.depthBuffer, false)
      copies.push(target)
    },
  }
  const renderer = Object.assign(Object.create(T.WebGLRenderer.prototype), {
    domElement: { width: 800, height: 500 },
    getContext: () => gl,
    setRenderTarget(next) {
      target = read = next
    },
    render: (scene) => draws.push(scene.children[0].material),
  })
  const lens = optics(renderer)
  const camera = chaseCamera()
  lens.resize(800, 500, false)
  lens.draw({ ...pilot, speed: 62 }, camera, true, false, 10)
  assert.equal(copies.length + draws.length, 0)
  lens.draw(pilot, camera, true, false, 30)
  lens.draw(pilot, camera, true, false, 50)
  assert.equal(copies[0], copies[1])
  assert.equal(draws.length, 2)
  assert.equal(draws[0].uniforms.frame.value, copies[0].texture)
  assert.equal(target, null)
  lens.resize(800, 500, true)
  lens.draw(pilot, camera, true, false, 70)
  assert.equal(copies.length, 3)
  assert.equal(draws.length, 4)
  lens.draw()
  assert.equal(lens.strength, 0)
  assert.equal(draws.length, 6)
  assert.equal(target, null)
  let released = false
  copies[0].addEventListener('dispose', () => {
    released = true
  })
  lens.resize(1, 1, false)
  assert.ok(released)
})
