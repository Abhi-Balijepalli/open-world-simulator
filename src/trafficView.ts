import * as T from 'three'

// Preserve the canonical instance order outside the draw. Headlight selection,
// contact probes and gameplay all use the full fleet, including cars behind us.
export function trafficView(scene: T.Scene, meshes: T.InstancedMesh[]) {
  const frustum = new T.Frustum(),
    clip = new T.Matrix4(),
    transform = new T.Matrix4()
  const bounds = new T.Box3()
  const batches = meshes.map((mesh) => {
    mesh.geometry.computeBoundingBox()
    const local = mesh.geometry.boundingBox!
    // Record the source slot for each visible instance. Swapping in ascending
    // order preserves the relative draw order, including overlapping shadows.
    const slots = new Uint32Array(mesh.instanceMatrix.count)
    let count = -1
    function swap(i: number, j: number) {
      exchange(mesh.instanceMatrix, i, j)
      if (mesh.instanceColor) exchange(mesh.instanceColor, i, j)
    }
    function prepare(camera: T.Camera) {
      if (!mesh.visible || mesh.castShadow || !mesh.layers.test(camera.layers)) return
      count = mesh.count
      let visible = 0
      for (let i = 0; i < count; i++) {
        mesh.getMatrixAt(i, transform)
        transform.premultiply(mesh.matrixWorld)
        // A nonuniformly scaled torso can shear the sleeves. Transform the
        // corners of the actual mesh and allow for float32 projection error.
        bounds.copy(local).applyMatrix4(transform).expandByScalar(0.05)
        if (!frustum.intersectsBox(bounds)) continue
        if (i !== visible) swap(i, visible)
        slots[visible++] = i
      }
      mesh.count = visible
      mesh.visible = visible > 0
      if (!visible) return
      prefix(mesh.instanceMatrix, visible)
      if (mesh.instanceColor) prefix(mesh.instanceColor, visible)
    }
    function restore() {
      if (count < 0) return
      for (let i = mesh.count - 1; i >= 0; i--) if (i !== slots[i]) swap(i, slots[i])
      mesh.count = count
      mesh.visible = true
      count = -1
    }
    return { prepare, restore }
  })
  // The native renderer calls onBeforeRender during shader preparation
  // without a matching after hook. Leave all variants available for warmup.
  let warmed = false,
    active = false
  function restore() {
    if (!active) return
    for (const batch of batches) batch.restore()
    active = false
  }
  function primary(camera: T.Camera) {
    return (
      camera instanceof T.PerspectiveCamera &&
      !(camera instanceof T.ArrayCamera) &&
      camera.layers.isEnabled(0)
    )
  }
  const before = scene.onBeforeRender,
    after = scene.onAfterRender
  scene.onBeforeRender = function (...args) {
    const camera = args[2]
    if (primary(camera)) restore()
    before.apply(this, args)
    if (!warmed || !primary(camera)) return
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(clip, camera.coordinateSystem, camera.reversedDepth)
    active = true
    for (const batch of batches) batch.prepare(camera)
  }
  scene.onAfterRender = function (...args) {
    if (primary(args[2])) {
      restore()
      warmed = true
    }
    after.apply(this, args)
  }
  // Also handle an aborted draw before simulation writes the next frame.
  return restore
}

function exchange(attribute: T.InstancedBufferAttribute, i: number, j: number) {
  const { array, itemSize } = attribute
  let a = i * itemSize,
    b = j * itemSize
  for (let n = 0; n < itemSize; n++, a++, b++) {
    const tmp = array[a]
    array[a] = array[b]
    array[b] = tmp
  }
}

function prefix(attribute: T.InstancedBufferAttribute, count: number) {
  attribute.clearUpdateRanges()
  attribute.addUpdateRange(0, count * attribute.itemSize)
  attribute.needsUpdate = true
}
