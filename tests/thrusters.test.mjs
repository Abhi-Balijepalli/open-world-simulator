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
