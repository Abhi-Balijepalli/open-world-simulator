import * as T from 'three'

// A planar, linear-radiance pass for the near waterfront. Keep the water,
// cockpit, sky and below-grade terrain out of its camera. Clear alpha marks
// the gaps where the wave shader should sample distant sky radiance.
export const waterView = {
  cityLight: { value: null as T.Texture | null },
  mirrorMatrix: { value: new T.Matrix4() },
  mirrorWeight: { value: 0 },
}
export const reflectionLayer = 2

export function shoreline(renderer: T.WebGLRenderer, scene: T.Scene) {
  scene.traverse((obj) => {
    if (
      obj instanceof T.Light ||
      obj.userData.campusSolid ||
      obj.userData.district ||
      obj.name === 'Fractured exterior' ||
      obj.name === 'Ferry' ||
      /^(Sloop|Launch) /.test(obj.name)
    )
      obj.layers.enable(reflectionLayer)
  })
  const mirror = new T.PerspectiveCamera()
  mirror.layers.set(reflectionLayer)
  const direction = new T.Vector3(),
    clear = new T.Color()
  const target = new T.WebGLRenderTarget(1, 1, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
  })
  target.texture.name = 'Waterfront radiance'
  // A linear render target selects different tone mapping and shader
  // variants from the canvas. Compile only the reflected batches, using
  // the original scene lights, without reparenting any of its meshes.
  function prepare(camera: T.PerspectiveCamera) {
    const images = new T.Group()
    scene.traverse((o) => {
      if (o instanceof T.Mesh && o.layers.test(mirror.layers)) images.children.push(o)
    })
    const pass = renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    try {
      return renderer.compileAsync(images, camera, scene)
    } finally {
      renderer.setRenderTarget(pass)
    }
  }
  let last = -Infinity
  function draw(camera: T.PerspectiveCamera, quality: number, t: number) {
    const { x, y, z } = camera.position
    const range = 1 - T.MathUtils.smoothstep(y, 310, 560)
    const coast = 1 - T.MathUtils.smoothstep(x, -390, 100)
    waterView.mirrorWeight.value = y > 0 && quality >= 2 ? range * coast : 0
    if (!waterView.mirrorWeight.value) {
      if (waterView.cityLight.value && quality < 2) {
        target.dispose()
        waterView.cityLight.value = null
      }
      last = -Infinity
      return
    }
    // A cached pass remains locked to world positions, even when the main
    // view moves. Refresh at most 30 or 60 times per second.
    if (t >= last && t - last < (quality === 3 ? 1 / 60 : 1 / 30) - 0.0004) return
    last = t
    const width = quality === 3 ? 1024 : 640
    target.setSize(width, Math.min(1280, Math.round(width / camera.aspect)))
    mirror.position.set(x, -y, z)
    mirror.userData.shorelineEye = camera.position
    camera.getWorldDirection(direction)
    direction.y *= -1
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    mirror.up.y *= -1
    mirror.lookAt(direction.add(mirror.position))
    mirror.aspect = camera.aspect
    mirror.fov = Math.min(110, camera.fov + 11)
    mirror.near = 0.25
    mirror.far = 6200
    mirror.updateProjectionMatrix()
    const pass = renderer.getRenderTarget()
    const alpha = renderer.getClearAlpha(),
      shadows = renderer.shadowMap.autoUpdate
    renderer.getClearColor(clear)
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    try {
      renderer.render(scene, mirror)
      waterView.mirrorMatrix.value.multiplyMatrices(
        mirror.projectionMatrix,
        mirror.matrixWorldInverse,
      )
      waterView.cityLight.value = target.texture
    } finally {
      renderer.shadowMap.autoUpdate = shadows
      renderer.setRenderTarget(pass)
      renderer.setClearColor(clear, alpha)
    }
  }
  return { prepare, draw }
}
