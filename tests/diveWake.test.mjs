import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { diveWake } from '../src/diveWake.ts'
import { spawn } from '../src/world.ts'
import { jets } from '../src/thrusters.ts'

function setup(t) {
  const group = new T.Group()
  const tick = diveWake(group)
  assert.equal(group.children.length, 1)
  const mesh = group.children[0]
  const camera = new T.PerspectiveCamera()
  camera.position.set(0, -5, 4)
  camera.updateMatrixWorld()
  const pilot = { ...spawn(), x: 0, y: -5, z: 0 }
  t.after(() => {
    mesh.material.map.dispose()
    mesh.material.dispose()
    mesh.geometry.dispose()
  })
  const { position, uv, color } = mesh.geometry.attributes
  const step = (engines, dt = 1 / 60, quality = 2) => {
    tick(dt, camera, pilot, engines, quality)
    const n = mesh.geometry.drawRange.count / 6
    assert.equal(mesh.visible, n > 0)
    return Array.from({ length: n }, (_, j) => {
      const i = j * 4
      return {
        x: (position.getX(i) + position.getX(i + 3)) / 2,
        y: (position.getY(i) + position.getY(i + 3)) / 2,
        size: position.getX(i + 3) - position.getX(i),
        bubble: uv.getX(i) === 0,
        alpha: color.getW(i),
      }
    })
  }
  return { step, mesh, pilot }
}

test('entrained air leaves the real outlet, slows, rises and expands once detached', (t) => {
  const { step } = setup(t)
  const engine = { position: new T.Vector3(0.65, -6, 0), axis: new T.Vector3(1, 0, 0), level: 1 }
  const emitted = step([engine])
  assert.ok(emitted.length > 0 && emitted.every((a) => a.x > 0.65 && Math.abs(a.y + 6) < 0.09))
  const start = emitted.find((a) => a.bubble)
  assert.ok(start)
  engine.position.x = -3
  engine.level = 0
  const detached = () => {
    let frame
    for (let i = 0; i < 20; i++) frame = step([engine])
    return frame.find((a) => a.bubble && a.x > 0.65)
  }
  const a = detached(),
    b = detached()
  assert.ok(b.x - a.x < (a.x - start.x) * 0.25)
  assert.ok(b.y > a.y && b.y > start.y)
  assert.ok(b.size > a.size && a.size > start.size)
})

test('entry without a rig sheds air below the surface, dry and paused frames clear history', (t) => {
  const { step, mesh, pilot } = setup(t)
  pilot.vy = -16
  pilot.speed = 16
  const burst = step(undefined, 0.05)
  assert.ok(burst.length > 4 && burst.every((a) => a.y < 0 && a.alpha > 0))
  assert.equal(mesh.material.depthWrite, false)
  const { data, width, height } = mesh.material.map.image
  const alpha = (x, y) => data[4 * (y * width + x) + 3]
  assert.ok(alpha(width / 4, height / 2) < 12)
  assert.ok(alpha(Math.round(width * 0.16), Math.round(height * 0.76)) > 170)
  assert.equal(step(undefined, 0).length, 0)
  pilot.y = -0.03
  assert.ok(step(undefined, 0.1).every((a) => a.y < 0))
  pilot.y = 0
  assert.equal(step().length, 0)
})

test('submerged exhaust changes to a short cool jet and recovers the dry profile on exit', (t) => {
  const fx = jets(() => NaN),
    boot = new T.Group()
  fx.nozzle(boot)
  const mesh = boot.getObjectByName('Boot exhaust')
  const drive = mesh.material.uniforms.drive.value
  const burn = (wet) =>
    fx.burn(
      1,
      { airPower: 0.8, cruise: 1, sprint: 0 },
      { wet, y: wet ? -5 : 0, vy: 0, speed: 12, braking: false },
      [0.8],
    )
  burn(false)
  const dry = drive.clone(),
    length = mesh.scale.y
  burn(true)
  assert.ok(drive.w < 0 && drive.y > 0 && drive.y < dry.y)
  assert.ok(mesh.scale.y > 0.5 && mesh.scale.y < length)
  burn(false)
  assert.equal(mesh.scale.y, length)
  assert.ok(drive.equals(dry))
  t.after(() =>
    boot.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    }),
  )
})

test('a fast turn leaves a continuous trail at lower frame rates in one bounded batch', (t) => {
  const counts = []
  for (let quality = 0; quality < 4; quality++) {
    const { step, mesh, pilot } = setup(t)
    pilot.speed = 40
    const engine = { position: new T.Vector3(-2, -6, 0), axis: new T.Vector3(0, -1, 0), level: 1.2 }
    step([engine], 0.05, quality)
    engine.position.x = 2
    const trail = step([engine], 0.1, quality)
    counts.push(trail.length)
    assert.ok(trail.some((a) => a.y < -5.9 && Math.abs(a.x) < 1))
    engine.axis.set(1, 0, 0)
    engine.position.y = -7.5
    const turn = step([engine], 0.05, quality)
    assert.ok(turn.some((a) => a.x > 1.9 && a.y < -6.55))
    assert.ok(turn.some((a) => a.x < -1.4))
    if (quality === 3) {
      const sources = [engine, engine, engine, engine]
      for (let i = 0; i < 40; i++) {
        step(sources, 0.1, quality)
        assert.ok(mesh.geometry.drawRange.count <= mesh.geometry.index.count)
      }
    }
  }
  assert.ok(counts[0] < counts[1] && counts[1] < counts[2] && counts[2] < counts[3])
})
