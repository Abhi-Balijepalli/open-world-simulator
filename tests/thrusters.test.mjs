import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { jets } from '../src/thrusters.ts'

function rig(t, surface = () => 0) {
  const fx = jets(surface)
  const boots = [new T.Group(), new T.Group()]
  for (const boot of boots) {
    boot.position.y = 1
    fx.nozzle(boot)
    t.after(() =>
      boot.traverse((mesh) => {
        if (!mesh.isMesh) return
        mesh.geometry.dispose()
        mesh.material.dispose()
      }),
    )
  }
  const [left, right] = boots.map((boot) => boot.getObjectByName('Boot exhaust'))
  function burn(pose = {}, motion = {}, time = 0) {
    fx.burn(
      time,
      { airPower: 1, cruise: 0, sprint: 0, ...pose },
      { y: 2, speed: 0, vy: 0, braking: false, wet: false, ...motion },
    )
    return left.scale.y
  }
  return { boot: boots[0], left, right, burn, spot: boots[0].getObjectByName('Exhaust spill') }
}

test('nozzles pulse independently and respond to speed, climb, boost and altitude', (t) => {
  const { burn, left, right } = rig(t)
  const hover = burn()
  assert.notEqual(left.scale.y, right.scale.y)
  assert.notEqual(hover, burn({}, {}, 0.05))
  assert.equal(hover, burn({ sprint: 1 })) // Holding Shift alone supplies no thrust
  assert.ok(burn({}, { speed: 38, vy: 38 }) > hover)
  const cruise = burn({ cruise: 1 }, { speed: 62 })
  assert.ok(cruise > hover)
  const boost = burn({ cruise: 1, sprint: 1 }, { speed: 280 })
  assert.ok(boost > cruise)
  const seaRadius = left.scale.x
  assert.ok(burn({ cruise: 1, sprint: 1 }, { speed: 280, y: 14000 }) > boost)
  assert.ok(left.scale.x > seaRadius)
  assert.ok(burn({ airPower: 0.47, cruise: 1, sprint: 1 }, { wet: true, speed: 40 }) < cruise)
})

test('a banked boot casts its light onto the actual slope and turns it off on open water', (t) => {
  const grade = (x, z) => 1 + 0.15 * x - 0.09 * z
  const { boot, spot, burn } = rig(t, (x, z) => (x < 0 ? NaN : grade(x, z)))
  boot.position.set(5, 3, 1)
  boot.rotation.z = 0.4
  burn()
  boot.updateMatrixWorld(true)
  assert.ok(spot.visible)
  const position = spot.geometry.getAttribute('position')
  const v = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(spot.matrixWorld)
    assert.ok(Math.abs(v.y - grade(v.x, v.z) - 0.009) < 0.0001)
  }
  v.fromBufferAttribute(position, Math.floor(position.count / 2))
  const beam = new T.Ray(boot.position, new T.Vector3(0, -1, 0).applyQuaternion(boot.quaternion))
  assert.ok(beam.distanceToPoint(v) < 0.02)
  boot.position.x = -5
  burn()
  assert.ok(!spot.visible)
})

test('no stale spill during horizontal flight, landing, freefall or submersion', (t) => {
  const { boot, burn, spot, left } = rig(t)
  burn()
  assert.ok(left.visible && spot.visible)
  const bright = spot.material.opacity
  boot.position.y = 3
  burn()
  assert.ok(spot.visible && spot.material.opacity < bright)
  boot.position.y = 60
  burn()
  assert.ok(!spot.visible)
  boot.position.y = 1
  boot.rotation.x = Math.PI / 2
  burn({ cruise: 1 })
  assert.ok(left.visible && !spot.visible)
  boot.rotation.x = 0
  burn()
  assert.ok(spot.visible)
  burn({ airPower: 0 })
  assert.ok(!left.visible && !spot.visible)
  burn({ airPower: 0.47 }, { wet: true })
  assert.ok(left.visible && !spot.visible)
})

function poweredRig(t) {
  const fx = jets(() => 0)
  const root = new T.Group()
  const engines = []
  for (const kind of ['boot', 'boot', 'palm', 'palm']) {
    const joint = new T.Group()
    root.add(joint)
    joint.position.y = 1
    fx.nozzle(joint, kind)
    engines.push(joint.getObjectByName(kind === 'boot' ? 'Boot exhaust' : 'Palm exhaust'))
  }
  t.after(() =>
    root.traverse((m) => {
      if (!m.isMesh) return
      m.geometry.dispose()
      m.material.dispose()
    }),
  )
  function burn(levels, time = 0, motion = {}) {
    fx.burn(
      time,
      { airPower: 0, cruise: 0, sprint: 0 },
      { y: 1, speed: 0, vy: 0, wet: false, braking: false, ...motion },
      levels,
    )
  }
  return { root, engines, burn }
}

test('four independent actuators follow thrust even when coasting or braking', (t) => {
  const { root, engines, burn } = poweredRig(t)
  const spills = root.getObjectsByProperty('name', 'Exhaust spill')
  assert.equal(spills.length, 2)
  const drive = engines.map((m) => m.material.uniforms.drive.value)
  assert.equal(new Set(drive).size, 4)
  const levels = Object.freeze([1, 0, 0.4, 1.25])
  burn(levels)
  assert.deepEqual(
    engines.map((m) => m.visible),
    [true, false, true, true],
  )
  assert.deepEqual(
    spills.map((m) => m.visible),
    [true, false],
  )
  assert.equal(drive[1].y, 0)
  assert.ok(drive[2].y > 0 && drive[2].y < drive[3].y)
  assert.ok(engines[2].scale.y < engines[3].scale.y)
  const stationary = engines.map((m) => m.scale.clone())
  burn(levels, 0, { speed: 320, vy: 91, braking: true })
  assert.deepEqual(
    engines.map((m) => m.scale),
    stationary,
  )
  burn([0, 0, 0, 0], 1, { speed: 370 })
  assert.ok([...engines, ...spills].every((m) => !m.visible))
})

test('boot jets preserve useful length throughout the pulse cycle and turn off wet spill', (t) => {
  const { root, engines, burn } = poweredRig(t)
  for (let n = 0; n < 120; n++) {
    const time = n / 120
    let light = 0
    for (const [level, min] of [
      [0.47, 0.3],
      [1, 0.7],
      [1.55, 1.2],
      [2.4, 2],
    ]) {
      burn([level, level], time, { wet: level < 1 })
      assert.ok(engines.slice(0, 2).every((m) => m.scale.y > min))
      assert.equal(root.getObjectByName('Exhaust spill').visible, level >= 1)
      const watts = engines[0].material.uniforms.drive.value.y
      assert.ok(watts > light)
      light = watts
    }
  }
})

test('pressure follows a throttle step without jumping the exhaust clock or firing a cut engine', (t) => {
  const { engines, burn } = poweredRig(t)
  const drive = engines.map((mesh) => mesh.material.uniforms.drive.value)
  const idle = [1, 1, 0.38, 0.38]
  const brake = [0.5, 0.5, 1.25, 0]
  burn(idle, 4300)
  const phase = drive[2].x
  burn(brake, 4300 + 1 / 60)
  const peak = engines[2].scale.y
  const bright = drive[2].y
  assert.ok(drive[2].x - phase > 0.016 && drive[2].x - phase < 0.021)
  assert.equal(engines[3].visible, false)
  assert.equal(drive[3].y, 0)
  for (let n = 2; n <= 45; n++) burn(brake, 4300 + n / 60)
  assert.ok(peak > 1.12 * engines[2].scale.y)
  assert.ok(bright > 1.12 * drive[2].y)
})

test('ignition and decay follow elapsed time at both 30 and 120 Hz', (t) => {
  const trace = (hz) => {
    const { engines, burn } = poweredRig(t)
    burn([1, 1, 0.38, 0.38], 0)
    const samples = []
    for (let n = 1; n <= hz; n++) {
      burn([2.4, 2, 0.8, 0.71], n / hz)
      if (n % (hz / 30) === 0) samples.push(...engines.map((m) => m.scale.y))
    }
    return samples
  }
  const slow = trace(30)
  trace(120).forEach((length, i) => assert.ok(Math.abs(length - slow[i]) < 1e-8))
})

test('the gas volume has entry and exit faces along axial, oblique and side rays', (t) => {
  const { root, engines, burn } = poweredRig(t)
  burn([1, 2.4, 0.38, 1.25])
  root.updateMatrixWorld(true)
  for (const jet of engines) {
    assert.equal(jet.scale.x, jet.scale.z)
    assert.equal(jet.material.depthWrite, false)
    // Miss shared cap vertices by a millimeter so each boundary is sampled once.
    const center = jet.localToWorld(new T.Vector3(0.003, -0.4, 0.005))
    for (const direction of [
      [0, 1, 0],
      [0.01, 1, 0],
      [0, -1, 0],
      [1, 0, 0],
      [0.4, 1, 0.3],
    ]) {
      const ray = new T.Vector3(...direction).normalize()
      const from = center.clone().addScaledVector(ray, -4)
      const hits = new T.Raycaster(from, ray).intersectObject(jet, false)
      assert.ok(hits[0].distance < 4 && hits.at(-1).distance > 4)
    }
  }
})
