import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NearestFilter, RepeatWrapping } from 'three'
import { apertures, planSize, roomPlan, windowPlan } from '../src/windowRooms.ts'
import { bayCounts, floorPitch } from '../src/wallLayout.ts'

test('the four curtain planes fit the clear opening inside one bay and one storey', () => {
  assert.equal(apertures.length, bayCounts.length)
  for (const [style, [x, y, w, h]] of apertures.entries()) {
    const width = 16 / bayCounts[style]
    assert.ok(x > 0 && y > 0 && w > 1 && h > 1)
    assert.ok(Math.abs(x * 2 + w - width) < 1e-6)
    assert.ok(y + h < floorPitch(style))
  }
})

test('a single nearest-filtered room plan keeps neighbouring light states distinct', () => {
  const texture = windowPlan()
  assert.equal(texture, windowPlan())
  assert.equal(texture.wrapS, RepeatWrapping)
  assert.equal(texture.wrapT, RepeatWrapping)
  assert.equal(texture.magFilter, NearestFilter)
  assert.equal(texture.minFilter, NearestFilter)
  assert.equal(texture.generateMipmaps, false)
  const data = texture.image.data
  assert.deepEqual(data, roomPlan())
  assert.equal(data.length, 4 * planSize ** 2)
  let horizontal = 0,
    vertical = 0,
    closed = 0,
    open = 0,
    warm = 0,
    cool = 0
  for (let i = 0; i < data.length; i += 4) {
    const nextColumn = data[(i + 4) % data.length]
    const nextFloor = data[(i + 4 * planSize) % data.length]
    if (Math.abs(data[i] - nextColumn) < 45) horizontal++
    if (Math.abs(data[i] - nextFloor) < 45) vertical++
    if (data[i + 1] < 86) warm++
    if (data[i + 1] > 169) cool++
    if (data[i + 2] < 32) open++
    if (data[i + 2] > 224) closed++
  }
  const total = planSize ** 2
  assert.ok(horizontal - vertical > total * 0.12)
  assert.ok(horizontal < total * 0.9)
  assert.ok(warm > total * 0.2 && cool > total * 0.2)
  assert.ok(open > total * 0.09 && closed > total * 0.09)
})
