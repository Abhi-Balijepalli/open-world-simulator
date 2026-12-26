import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, Vector3 } from 'three'
import { conditions } from '../src/skyPresets.ts'
import { snapSunTarget } from '../src/sunAtlas.ts'

test('moving the sun atlas preserves the sample phase at a fixed world point', () => {
  const light = new DirectionalLight()
  for (const { az, el } of conditions) {
    const sun = new Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el))
    for (const extent of [250, 720])
      for (const size of [1024, 2048, 4096]) {
        const camera = light.shadow.camera
        Object.assign(camera, {
          left: -extent,
          right: extent,
          top: extent,
          bottom: -extent,
          near: 10,
          far: 3400,
        })
        camera.updateProjectionMatrix()
        const texel = (2 * extent) / size
        function pixel(x, z) {
          const center = light.target.position.set(x, 65, z)
          const initial = center.clone()
          snapSunTarget(center, sun, texel)
          assert.ok(center.distanceTo(initial) < texel * 0.708)
          light.position.copy(center).addScaledVector(sun, 1650)
          light.target.updateMatrixWorld()
          light.updateMatrixWorld()
          light.shadow.updateMatrices(light)
          return new Vector3(282, 79, 1685).applyMatrix4(light.shadow.matrix).multiplyScalar(size)
        }
        const delta = pixel(270, 1710).sub(pixel(360, 1620))
        for (const shift of [delta.x, delta.y])
          assert.ok(Math.abs(shift - Math.round(shift)) < 1e-6)
      }
  }
})
