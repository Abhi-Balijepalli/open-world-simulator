import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { freightPaving, surfaceWear } from '../src/pavementWear.ts'

test('street, sidewalk and yard detail use small, filtered, repeatable maps', () => {
  const yard = freightPaving()
  for (const texture of [surfaceWear, yard]) {
    assert.equal(texture.wrapS, T.RepeatWrapping)
    assert.equal(texture.wrapT, T.RepeatWrapping)
    assert.equal(texture.magFilter, T.LinearFilter)
    assert.equal(texture.minFilter, T.LinearMipmapLinearFilter)
    assert.ok(texture.generateMipmaps)
  }
  assert.equal(surfaceWear.colorSpace, T.NoColorSpace)
  assert.equal(yard.colorSpace, T.SRGBColorSpace)
  assert.ok(surfaceWear.image.data.byteLength <= 256 * 1024)
  assert.ok(yard.image.data.byteLength <= 1024 * 1024)
  assert.ok(yard.image.data.every((v, i) => i % 4 !== 3 || v === 255))
  assert.deepEqual(yard.image.data, freightPaving().image.data)
})

test('the close range wear layer has neutral mineral brightness and sparse tar', () => {
  const { data, width, height } = surfaceWear.image
  const area = width * height
  let brightness = 0
  let tar = 0
  let holes = 0
  for (let i = 0; i < data.length; i += 4) {
    brightness += data[i]
    if (data[i + 2] > 127) tar++
    if (data[i + 1] > 160) holes++
  }
  // A neutral average keeps the filtered road color stable during flight.
  assert.ok(Math.abs(brightness / area - 127.5) < 2)
  assert.ok(tar / area > 0.01 && tar / area < 0.06)
  assert.ok(holes / area > 0.08 && holes / area < 0.24)
})

test('the binder mask has no high contrast seam when adjacent tiles wrap', () => {
  const { data, width, height } = surfaceWear.image
  const binder = (x, y) => data[(y * width + x) * 4 + 1]
  let horizontal = 0
  let vertical = 0
  for (let x = 0; x < width; x++) horizontal += Math.abs(binder(x, 0) - binder(x, height - 1))
  for (let y = 0; y < height; y++) vertical += Math.abs(binder(0, y) - binder(width - 1, y))
  assert.ok(horizontal / width < 12 && vertical / height < 12)
})
