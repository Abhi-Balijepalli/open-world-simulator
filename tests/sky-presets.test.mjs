import assert from 'node:assert/strict'
import test from 'node:test'
import { conditions, savedSky } from '../src/skyPresets.ts'
import { survey } from '../src/flightArea.ts'

test('the new default puts warm sunlight over Elliott Bay above the old sunset angle', () => {
  const [golden, sunset, , aurora, afternoon] = conditions
  const sun = survey({ x: Math.cos(golden.az), z: Math.sin(golden.az) })
  assert.equal(golden.id, 'golden')
  assert.ok(sun.east < -0.96 && sun.south < 0)
  assert.ok(sunset.el < golden.el && golden.el < afternoon.el)
  assert.ok(golden.el > 0.17 && golden.el < 0.25)
  assert.ok(afternoon.lamps < golden.lamps && golden.lamps < sunset.lamps)
  assert.ok(afternoon.night < golden.night && golden.night < aurora.night)
})

test('saved skies use stable IDs and earlier mist and aurora choices survive the new default', () => {
  for (const [index, sky] of conditions.entries()) {
    assert.equal(savedSky(sky.id, 'sky-v2'), index)
  }
  assert.equal(savedSky(0, 'sunset'), 0)
  assert.equal(conditions[savedSky(1, 'sunset')].id, 'mist')
  assert.equal(conditions[savedSky(2, 'sunset')].id, 'aurora')
  for (const value of [undefined, 1, 3, -2, 'mist', '1', {}, NaN]) {
    assert.equal(savedSky(value, undefined), 0)
  }
  assert.equal(savedSky('missing', 'sky-v2'), 0)
  assert.equal(savedSky(3, 'sunset'), 0)
})
