import * as T from 'three'
import { streetMaterial } from './urbanKit'
import { pavementHeight } from './urbanSurface'
import { litterGeometry, type LitterKind } from './litterModels'
import { labels, type Piece } from './litter'

// Reuse the same roughness and reflection channels as the street fixtures.
// That gives trash the same warm bounce from storefronts and street lamps.
export function litterMesh(kind: LitterKind, capacity: number) {
  const geometry = litterGeometry(kind)
  const uv = new T.BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2)
  const roughness = { bag: 0.37, cup: 0.66, can: 0.275, carton: 0.86 }[kind]
  for (let i = 0; i < uv.count; i++) uv.setXY(i, roughness, kind === 'can' ? -1 : 0)
  geometry.setAttribute('uv', uv)
  const m = new T.InstancedMesh(geometry, streetMaterial, capacity)
  m.name = 'Street litter • ' + labels[kind]
  m.receiveShadow = true
  return m
}
export function contactShadow(capacity: number) {
  const n = 48,
    data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const r2 = ((((i % n) + 0.5) / n) * 2 - 1) ** 2 + (((Math.floor(i / n) + 0.5) / n) * 2 - 1) ** 2
    data[i * 4 + 3] = Math.round(196 * Math.max(0, 1 - r2) ** 2)
  }
  const map = new T.DataTexture(data, n, n)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  const m = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    capacity,
  )
  m.name = 'Litter contact shadows'
  return m
}
const shade = { bag: [0.87, 0.81], can: [0.25, 0.128], cup: [0.31, 0.165], carton: [0.46, 0.41] }
export function litterView(scene: T.Scene, capacity: number) {
  // Each site contains at most one instance per kind, including the item
  // that has left the ground. No geometry or meshes are created in flight.
  const props = {
    bag: litterMesh('bag', capacity),
    can: litterMesh('can', capacity),
    cup: litterMesh('cup', capacity),
    carton: litterMesh('carton', capacity),
  }
  const shadows = contactShadow(capacity * 4)
  const batches = [...Object.values(props), shadows]
  for (const m of batches) {
    m.frustumCulled = false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.count = 0
    scene.add(m)
  }
  const item = new T.Object3D()
  const up = new T.Vector3(0, 1, 0)
  const normal = new T.Vector3()
  function draw(q: Piece, grounded: boolean) {
    const { x, y, z, yaw, size, kind } = q
    if (grounded) {
      const d = kind === 'bag' ? 0.21 : 0.09
      normal
        .set(
          pavementHeight(x - d, z) - pavementHeight(x + d, z),
          2 * d,
          pavementHeight(x, z - d) - pavementHeight(x, z + d),
        )
        .normalize()
      item.quaternion.setFromUnitVectors(up, normal)
      item.rotateY(yaw)
      const floor = pavementHeight(x, z)
      const strength = Math.max(0, 1 - Math.abs(floor - y) * 3)
      if (strength > 0) {
        const [w, h] = shade[kind]
        item.position.set(x, floor + 0.009, z)
        item.scale.set(w * size * strength, 1, h * size * strength)
        item.updateMatrix()
        shadows.setMatrixAt(shadows.count++, item.matrix)
      }
    } else item.rotation.set(0, yaw, 0)
    if (q.tilt) item.rotateX(q.tilt)
    item.position.set(x, y + 0.002, z)
    item.scale.setScalar(size)
    item.updateMatrix()
    const mesh = props[kind]
    mesh.setMatrixAt(mesh.count++, item.matrix)
  }
  // Leave settled instances on the GPU until the nearby set changes.
  const previous: Piece[] = []
  let dirty = true
  return (pieces: readonly Piece[], held?: Piece, moving = false) => {
    if (
      !moving &&
      !dirty &&
      !held &&
      pieces.length === previous.length &&
      pieces.every((q, i) => previous[i] === q)
    )
      return
    dirty = !!held
    previous.length = 0
    for (const m of batches) m.count = 0
    for (const q of pieces) {
      draw(q, true)
      previous.push(q)
    }
    if (held) draw(held, false)
    for (const m of batches) {
      m.visible = m.count > 0
      if (!m.visible) continue
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, m.count * 16)
      m.instanceMatrix.needsUpdate = true
    }
  }
}
