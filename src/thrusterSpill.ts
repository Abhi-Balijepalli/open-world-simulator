import * as T from 'three'

export type Receiver = (x: number, z: number) => number

// Draw a small patch only when the exhaust ray hits the ground. Sampling
// the same paving triangles as the boots keeps its center on steep grades.
// The shader-free mesh follows the same depth/blending rules on both paths.
export function groundSpill(nozzle: T.Object3D, floor: Receiver) {
  const geom = new T.PlaneGeometry(2, 2, 8, 8)
  const { position, uv } = geom.attributes
  const colors = new T.BufferAttribute(new Float32Array(position.count * 4), 4)
  for (let i = 0; i < position.count; i++) {
    const d2 = (uv.getX(i) * 2 - 1) ** 2 + (uv.getY(i) * 2 - 1) ** 2
    const soft = Math.exp(-d2 * 5.8)
    colors.setXYZW(i, 0.11 + 0.34 * soft, 0.49 + 0.28 * soft, 1, soft * (0.53 + 0.47 * soft))
  }
  geom.setAttribute('color', colors)
  if (position instanceof T.BufferAttribute) position.setUsage(T.DynamicDrawUsage)
  const light = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    blending: T.AdditiveBlending,
    toneMapped: false,
    fog: false,
    depthWrite: false,
  })
  const patch = new T.Mesh(geom, light)
  patch.name = 'Exhaust spill'
  // Vertices are in world space. Keep visibility and resource disposal
  // tied to the local suit even while banking or reloading a rig.
  patch.matrixWorldAutoUpdate = false
  patch.frustumCulled = false
  patch.visible = false
  nozzle.add(patch)
  const start = new T.Vector3()
  const ray = new T.Vector3()
  const hit = new T.Vector3()
  return (watts: number) => {
    patch.visible = false
    if (watts <= 0.015) return
    nozzle.updateWorldMatrix(false, false)
    start.setFromMatrixPosition(nozzle.matrixWorld)
    ray.set(0, -1, 0).transformDirection(nozzle.matrixWorld)
    if (-ray.y < 0.33) return
    hit.copy(start)
    // A second projection corrects for the change of elevation under a
    // tilted nozzle. NaN means open water without a fixed receiver.
    let range = 0
    for (let i = 0; i < 2; i++) {
      range = (start.y - floor(hit.x, hit.z)) / -ray.y
      if (!(range > 0 && range < 5)) return
      hit.copy(start).addScaledVector(ray, range)
    }
    const radius = 0.56 + 0.53 * range
    const beam = T.MathUtils.smoothstep(-ray.y, 0.33, 0.91)
    const fade = 1 - T.MathUtils.smoothstep(range, 2.7, 5)
    light.opacity = (watts * 0.53 * beam * fade) / (1 + 0.4 * range * range)
    if (light.opacity < 0.004) return
    for (let i = 0; i < position.count; i++) {
      const x = hit.x + (uv.getX(i) * 2 - 1) * radius
      const z = hit.z + (1 - uv.getY(i) * 2) * radius
      const y = floor(x, z)
      if (!Number.isFinite(y)) return
      position.setXYZ(i, x, y + 0.009, z)
    }
    position.needsUpdate = true
    patch.visible = true
  }
}
