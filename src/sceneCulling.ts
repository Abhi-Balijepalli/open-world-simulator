import * as T from 'three'

type Groups = T.BufferGeometry['groups']

// The enclosing sphere covers ~740 m, while a given finish can be present
// on just a few roofs or one storefront. Keep the exact source index ranges
// for raycasts, damage and restoration. Only filter whole material draws.
function coverage(mesh: T.Mesh) {
  const geometry = mesh.geometry
  const positions = geometry.getAttribute('position') as T.BufferAttribute
  const xyz = positions.array
  const indices = geometry.index!.array
  const boxes = new Map<Groups[number], T.Box3>()
  for (const group of geometry.groups) {
    const box = new T.Box3()
    const { min, max } = box
    for (let i = group.start, end = i + group.count; i < end; i++) {
      const offset = 3 * indices[i]
      const x = xyz[offset],
        y = xyz[offset + 1],
        z = xyz[offset + 2]
      min.x = Math.min(min.x, x)
      min.y = Math.min(min.y, y)
      min.z = Math.min(min.z, z)
      max.x = Math.max(max.x, x)
      max.y = Math.max(max.y, y)
      max.z = Math.max(max.z, z)
    }
    boxes.set(group, box.expandByScalar(0.05))
  }
  return {
    mesh,
    positions,
    version: positions.version,
    boxes,
    full: geometry.groups,
    active: [] as Groups,
    source: geometry.groups,
    visible: [] as Groups,
  }
}

// All 3DEP regions are baked at the same 30° rotation. In the original
// east/south grid each tile is a thin box, much tighter than a sphere in
// steep climbs. Include every full-resolution vertex across all LODs.
function terrainBox(mesh: T.Mesh) {
  const a = mesh.geometry.getAttribute('position').array
  const bounds = new T.Box3()
  const cos = Math.sqrt(0.75)
  const point = new T.Vector3()
  for (let i = 0; i < a.length; i += 3) {
    const x = a[i],
      z = a[i + 2]
    bounds.expandByPoint(point.set(cos * x + 0.5 * z, a[i + 1], cos * z - 0.5 * x))
  }
  return { mesh, bounds: bounds.expandByScalar(0.1) }
}

export function sceneCulling(scene: T.Scene, meshes: T.Mesh[]) {
  const districts = meshes.map(coverage)
  const land = scene.children
    .filter(
      (m): m is T.Mesh =>
        m instanceof T.Mesh && m.userData.terrain && m.name.startsWith('3DEP ') && !m.castShadow,
    )
    .map(terrainBox)
  const grid = new T.Matrix4().makeRotationY(-Math.PI / 6)
  const hidden: T.Mesh[] = []
  const identity = new T.Matrix4()
  const shadows = scene.children.filter(
    (o): o is T.DirectionalLight => o instanceof T.DirectionalLight && o.castShadow,
  )
  const frustum = new T.Frustum()
  const matrix = new T.Matrix4()
  const changed: typeof districts = []
  const before = scene.onBeforeRender
  const after = scene.onAfterRender

  function restore() {
    for (const { mesh, source, visible } of changed) {
      if (mesh.geometry.groups === visible) mesh.geometry.groups = source
    }
    changed.length = 0
    for (const tile of hidden) tile.visible = true
    hidden.length = 0
  }
  scene.onBeforeRender = function (...args) {
    restore()
    before.apply(this, args)
    const [renderer, , camera] = args
    if (!(camera instanceof T.PerspectiveCamera) || camera instanceof T.ArrayCamera) return
    const waterEye: T.Vector3 | undefined = camera.userData.shorelineEye
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(
      matrix.multiply(grid),
      camera.coordinateSystem,
      camera.reversedDepth,
    )
    // Let the WebGL depth buffer reject the costly street and ground shaders
    // below opaque buildings. Native log depth writes in the fragment stage,
    // so keep its existing tie order. Water (9) and the sky still draw last.
    const groundOrder = camera.coordinateSystem === T.WebGLCoordinateSystem ? 8 : 0
    for (const { mesh, bounds } of land) {
      mesh.renderOrder = groundOrder
      if (mesh.visible && mesh.matrixWorld.equals(identity) && !frustum.intersectsBox(bounds)) {
        mesh.visible = false
        hidden.push(mesh)
      }
    }
    // WebGL uses this same group list for its shadow pass. Offscreen objects
    // can cast visible shadows, so let the light see every active LOD group.
    if (
      !waterEye &&
      renderer.shadowMap.enabled &&
      shadows.some((o) => o.shadow.autoUpdate || o.shadow.needsUpdate)
    )
      return
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth)
    for (const d of districts) {
      const { mesh, positions, boxes, visible } = d
      // Districts are baked in world space. Fall back to normal renderer
      // culling as soon as an impact has changed this tile's positions.
      if (
        !mesh.visible ||
        positions.version !== d.version ||
        !mesh.matrixWorld.equals(identity) ||
        !frustum.intersectsObject(mesh)
      )
        continue
      const source = mesh.geometry.groups
      visible.length = 0
      for (const group of source) {
        const bounds = boxes.get(group)
        // At 640–1024 px the water pass can resolve the near shore, but
        // distant trim is sub-pixel. Use the eye above the reflecting plane.
        if (waterEye && bounds && (group.materialIndex === 5 || group.materialIndex === 7)) {
          if (bounds.distanceToPoint(waterEye) > 220) continue
        }
        if (!bounds || frustum.intersectsBox(bounds)) visible.push(group)
      }
      if (visible.length < source.length) {
        d.source = source
        mesh.geometry.groups = visible
        changed.push(d)
      }
    }
  }
  scene.onAfterRender = function (...args) {
    restore()
    after.apply(this, args)
  }
  return (eye: T.Vector3, range: number, trimRange: number, shopRange: number) => {
    for (const { mesh, full, boxes, active } of districts) {
      const g = mesh.geometry
      const { center, radius } = g.boundingSphere!
      const d = Math.hypot(eye.x - center.x, eye.z - center.z)
      mesh.visible = d < range + radius || eye.y > 1500
      if (!mesh.visible) continue
      // Keep walls, roofs and tower crowns (6) at full view distance.
      // Cull smaller details using tight cell bounds, without modifying
      // the underlying geometry or making zero-count WebGPU submissions.
      active.length = 0
      for (const group of full) {
        if (group.materialIndex === 5 || group.materialIndex === 7) {
          const limit = group.materialIndex === 5 ? trimRange : shopRange
          if (boxes.get(group)!.distanceToPoint(eye) > limit) continue
        }
        active.push(group)
      }
      g.groups = active
    }
  }
}
