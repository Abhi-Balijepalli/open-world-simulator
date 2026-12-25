import assert from 'node:assert/strict'
import test from 'node:test'
import { bondWidth, bondHeight, runningBond, facadeAtlas } from '../src/facadeAtlas.ts'
import { cladding, claddingDensity, sidingCourses } from '../src/cladding.ts'
import { bayCounts, floorPitch } from '../src/wallLayout.ts'
import { apertures } from '../src/windowRooms.ts'

test('siding grain follows the boards and precast aggregate stays neutral in both axes', () => {
  assert.equal(16 * claddingDensity, 1536)
  const pitch = floorPitch(1) / sidingCourses
  assert.ok(pitch > 0.18 && pitch < 0.2)
  for (const [style, base] of [
    [1, [212, 207, 197]],
    [2, [199, 195, 186]],
  ]) {
    const { width, height, data } = cladding(style)
    assert.deepEqual(data, cladding(style).data)
    assert.ok(width >= (16 / bayCounts[style]) * claddingDensity)
    assert.ok(height >= floorPitch(style) * claddingDensity)
    let dx = 0,
      dy = 0
    const sum = [0, 0, 0]
    for (let i = 0; i < data.length; i += 4) {
      for (let j = 0; j < 3; j++) sum[j] += data[i + j]
      if (i % (4 * width)) dx += Math.abs(data[i] - data[i - 4])
      if (i >= 4 * width) dy += Math.abs(data[i] - data[i - 4 * width])
    }
    for (let j = 0; j < 3; j++) assert.ok(Math.abs(sum[j] / (width * height) - base[j]) < 1)
    assert.ok(dy / (width * height) > 4, 'grain should remain visible at atlas resolution')
    if (style === 1) assert.ok(dy > 4 * dx, 'long horizontal fibres')
    else assert.ok(Math.abs(dx / dy - 1) < 0.08, 'aggregate has no directional banding')
  }
})

test('brushed metal highlights and shadows modulate the enamel without recoloring it', () => {
  const { data } = cladding(0)
  let highlights = 0,
    shadows = 0
  for (let i = 0; i < data.length; i += 4) {
    assert.equal(data[i], data[i + 1])
    assert.equal(data[i], data[i + 2])
    assert.ok(data[i + 3] < 34)
    if (data[i + 3]) {
      if (data[i]) highlights++
      else shadows++
    }
  }
  assert.ok(highlights > data.length / 16 && shadows > data.length / 16)
})

test('brick tint follows the photographed bond, including the seam across the atlas', () => {
  const tone = runningBond()
  assert.deepEqual(tone, runningBond())
  assert.equal(bondWidth, 16 * 5 * 2)
  assert.equal(bondHeight, 16 * 14)
  const at = (x, y) =>
    tone.subarray((y * bondWidth + (x % bondWidth)) * 4, (y * bondWidth + (x % bondWidth)) * 4 + 4)
  const reds = new Set()
  for (let y = 0; y < bondHeight; y++) {
    for (let x = (y + 1) % 2; x < bondWidth; x += 2) {
      const pixel = at(x, y)
      assert.deepEqual(pixel, at(x + 1, y))
      assert.equal(pixel[3], 255)
      reds.add(pixel[0])
    }
  }
  assert.ok(reds.size > 32)
})

test('painted glass stays inside the four room apertures and weathering never writes the mask', (t) => {
  // Capture the painter commands directly in metres. No GPU or browser is needed.
  const mask = {
    fillRect(x, y, w, h) {
      calls.push({ color: this.fillStyle, x, y, w, h })
    },
  }
  const c = {
    fillRect() {},
    drawImage() {},
    createLinearGradient() {
      return { addColorStop() {} }
    },
  }
  globalThis.document = { createElement: () => ({ getContext: () => ({ putImageData() {} }) }) }
  globalThis.ImageData = class {}
  t.after(() => {
    delete globalThis.document
    delete globalThis.ImageData
  })
  const calls = []
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7)
  for (const [style, bays] of bayCounts.entries()) {
    calls.length = 0
    facadeAtlas(style, c, mask)
    const glass = calls.filter((p) => p.color === '#f00')
    assert.equal(calls.length, [172, 140, 136, 168][style])
    const floor = floorPitch(style)
    const [x, y, , height] = apertures[style]
    assert.equal(glass.length, (16 / floor) * bays)
    for (const [i, p] of glass.entries()) {
      const col = i % bays
      const inset = style === 2 && col % 2 === 0 ? 0.21 : x
      const seal = (style === 0 ? 0.027 : 0.056) * 0.4
      near(p.x, (col * 16) / bays + inset + seal)
      near(p.y, (Math.floor(i / bays) + 1) * floor - y - height + seal)
      near(p.w, 16 / bays - 2 * (inset + seal))
      near(p.h, height - 2 * seal)
    }
  }
})
