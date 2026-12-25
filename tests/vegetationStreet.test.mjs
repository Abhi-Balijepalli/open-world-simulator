import assert from 'node:assert/strict'
import test from 'node:test'
import { RepeatWrapping, SRGBColorSpace, Vector3 } from 'three'
import { barkMaterial } from '../src/vegetationBark.ts'
import { streetTree } from '../src/vegetationStreet.ts'

test('street trees root below grade, clear the sidewalk and fit the mapped crown', () => {
  let bytes = 0
  const n = new Vector3()
  for (const fir of [false, true]) {
    let last
    for (let i = 0; i < (fir ? 2 : 3); i++) {
      const { wood, crown } = streetTree(fir, i)
      assert.ok((wood.index.count + crown.index.count) / 3 <= 5400)
      for (const geometry of [wood, crown]) {
        geometry.computeBoundingBox()
        const { position, normal } = geometry.attributes
        for (const attr of Object.values(geometry.attributes)) {
          bytes += attr.array.byteLength
          assert.equal(attr.count, position.count)
          assert.ok(attr.array.every(Number.isFinite))
        }
        bytes += geometry.index.array.byteLength
        assert.ok(geometry.index.array.every((x) => x < position.count))
        for (let j = 0; j < normal.count; j++)
          assert.ok(Math.abs(n.fromBufferAttribute(normal, j).length() - 1) < 1e-5)
      }
      assert.ok(wood.boundingBox.min.y < -0.04)
      assert.ok(crown.boundingBox.min.y > 0.19)
      assert.ok(crown.boundingBox.max.y > 0.95 && crown.boundingBox.max.y < 1.1)
      const span = crown.boundingBox.getSize(n)
      assert.ok(Math.min(span.x, span.z) > (fir ? 0.52 : 0.83))
      assert.notDeepEqual(last, crown.attributes.position.array)
      last = crown.attributes.position.array
      assert.deepEqual(streetTree(fir, i).crown.attributes.position.array, last)
    }
  }
  assert.ok(bytes < 1.4e6)
})

test('bark shares one bounded, tileable color and bump texture', () => {
  const bark = barkMaterial()
  assert.equal(bark.map, bark.bumpMap)
  assert.equal(bark.map.wrapS, RepeatWrapping)
  assert.equal(bark.map.wrapT, RepeatWrapping)
  assert.equal(bark.map.colorSpace, SRGBColorSpace)
  assert.equal(bark.map.generateMipmaps, true)
  assert.ok(bark.map.image.data.byteLength <= 2 * 1024 * 1024)
})
