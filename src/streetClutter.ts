import * as T from 'three'
import { dumpsterGeometry } from './dumpster'
import { cardboardGeometry } from './cardboard'
import { gutterGeometry } from './gutter'
import { streetMaterial } from './urbanKit'
import { contactShadow, litterMesh } from './litterView'
import { litterMotion } from './litterMotion'
import { pavementHeight, pavementKind } from './urbanSurface'
import {
  curbPlan,
  patches,
  scatter,
  type ClutterKind,
  type Lots,
  type Patch,
  type Prop,
  type Scrap,
} from './curbClutter'
import { blocks } from './curbFixtures'
import { curbContact } from './curbContact'
import { curbWear } from './curbWear'
import { urbanLand } from './urbanLand'
import type { Road } from './urbanNetwork'
import type { furniture } from './urbanFixtures'
import type { Basket } from './litter'

const surface = { height: pavementHeight, kind: pavementKind }
const dimensions: Record<ClutterKind, [number, number]> = {
  waste: [3.4, 1.9],
  recycling: [3.4, 1.9],
  open: [0.91, 0.72],
  parcel: [0.82, 0.57],
  tied: [1.05, 0.67],
  bag: [0.89, 0.79],
  leaf: [0.205, 0.15],
  receipt: [0.265, 0.1],
  wrapper: [0.24, 0.12],
  bottle: [0.35, 0.14],
}
function renderer(scene: T.Scene) {
  function batch(name: ClutterKind, geometry: T.BufferGeometry, count: number) {
    // Mark the paint for the existing per-instance tint channel. A single
    // maple model can range from dark, damp brown to sun-dried yellow.
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, -Math.abs(uv.getX(i)))
    const m = new T.InstancedMesh(geometry, streetMaterial, count)
    m.name = 'Curb detail • ' + name
    m.receiveShadow = true
    m.setColorAt(0, new T.Color())
    return m
  }
  const groups = {
    waste: batch('waste', dumpsterGeometry(), 48),
    recycling: batch('recycling', dumpsterGeometry(true), 48),
    open: batch('open', cardboardGeometry('open'), 56),
    tied: batch('tied', cardboardGeometry('tied'), 56),
    parcel: batch('parcel', cardboardGeometry('parcel'), 56),
    bag: litterMesh('bag', 64),
    leaf: batch('leaf', gutterGeometry('leaf'), 620),
    receipt: batch('receipt', gutterGeometry('receipt'), 100),
    wrapper: batch('wrapper', gutterGeometry('wrapper'), 100),
    bottle: batch('bottle', gutterGeometry('bottle'), 100),
  }
  groups.bag.name = 'Curb detail • bag'
  const shadows = contactShadow(1200)
  shadows.name = 'Curb detail • contact shadows'
  const batches = [...Object.values(groups), shadows]
  for (const m of batches) {
    m.frustumCulled = false
    m.count = 0
    scene.add(m)
  }
  const obj = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    normal = new T.Vector3()
  const tint = new T.Color()
  const wheel = new T.Vector3()
  const leaves = [0x937f67, 0xcba993, 0xffdf87, 0xf5faca, 0xb2be73, 0xa36460, 0xffcea7].map(
    (c) => new T.Color(c),
  )
  function draw(q: Prop) {
    const { x, y, z, kind, size, tone } = q
    const m = groups[kind]
    if (m.count >= m.instanceMatrix.count) return
    const [w, h] = dimensions[kind]
    const d = Math.min(0.38, h * 0.32)
    normal
      .set(
        pavementHeight(x - d, z) - pavementHeight(x + d, z),
        d * 2,
        pavementHeight(x, z - d) - pavementHeight(x, z + d),
      )
      .normalize()
    obj.quaternion.setFromUnitVectors(up, normal)
    obj.rotateY(q.yaw)
    const floor = pavementHeight(x, z)
    const base = Math.max(0, 1 - Math.abs(floor - y) * 5) * size
    if (base > 0 && shadows.count < shadows.instanceMatrix.count) {
      obj.position.set(x, floor + 0.005, z)
      obj.scale.set(w * base, 1, h * base)
      obj.updateMatrix()
      shadows.setMatrixAt(shadows.count++, obj.matrix)
      if (kind === 'waste' || kind === 'recycling') {
        // Each fork swivels a few centimetres about its mounting plate.
        for (const s of [-1, 1])
          for (const t of [-1, 1]) {
            if (shadows.count >= shadows.instanceMatrix.count) break
            wheel.set(s * 0.638, 0, t * 0.301).applyQuaternion(obj.quaternion)
            const u = x + wheel.x,
              v = z + wheel.z
            obj.position.set(u, pavementHeight(u, v) + 0.004, v)
            obj.scale.set(0.285, 1, 0.34)
            obj.updateMatrix()
            shadows.setMatrixAt(shadows.count++, obj.matrix)
          }
      }
    }
    if (q.tilt) obj.rotateX(q.tilt)
    obj.position.set(x, y + 0.003, z)
    obj.scale.setScalar(size)
    obj.updateMatrix()
    if (m.instanceColor) {
      if (kind === 'leaf') tint.copy(leaves[Math.floor(tone * leaves.length)]).multiplyScalar(1.55)
      else if (kind === 'wrapper' && tone < 0.44) tint.setRGB(0.45, 0.78, 0.91)
      else tint.setScalar(0.74 + tone * 0.4)
      m.setColorAt(m.count, tint)
    }
    m.setMatrixAt(m.count++, obj.matrix)
  }
  return (cargo: Prop[], scraps: Prop[]) => {
    for (const m of batches) m.count = 0
    for (const q of cargo) draw(q)
    for (const q of scraps) draw(q)
    for (const m of batches) {
      m.visible = m.count > 0
      if (m.visible)
        for (const a of [m.instanceMatrix, m.instanceColor])
          if (a) {
            a.clearUpdateRanges()
            a.addUpdateRange(0, a.itemSize * m.count)
            a.needsUpdate = true
          }
    }
  }
}

export function streetClutter(
  scene: T.Scene,
  roads: Road[],
  fixtures: ReturnType<typeof furniture>,
  baskets: Basket[],
  lots: Lots,
) {
  const draw = renderer(scene)
  const wear = curbWear(scene)
  const stains: Patch[] = []
  const motion = litterMotion()
  const areas = curbPlan(roads, fixtures, baskets, lots, surface)
  const contact = curbContact(areas)
  const index = patches<Patch>(32)
  for (const area of areas) index.add(area)
  const cargo: Prop[] = [],
    scraps: Scrap[] = []
  const center = new T.Vector3(Infinity, Infinity, Infinity)
  let last = -1
  function safeFloor(x: number, z: number) {
    if (pavementKind(x, z) === 'ground' || !urbanLand(x, z) || contact.avoid(x, z)) return
    const p = { x, z }
    for (const b of lots(p)) if (blocks(p, b, 0.078)) return
    return pavementHeight(x, z)
  }
  function refresh(eye: T.Vector3, quality: number) {
    cargo.length = scraps.length = stains.length = 0
    const reach = [32, 48, 66, 84][quality]
    const close = [13, 19, 26, 33][quality]
    index.nearby(eye, reach, (area) => {
      const d2 = (area.x - eye.x) ** 2 + (area.z - eye.z) ** 2 + (area.y - eye.y) ** 2
      if (d2 > reach * reach) return
      for (const p of area.cargo) cargo.push(p)
      if (d2 > close * close) return
      if (area.cargo.length || area.seed % 3 !== 0) stains.push(area)
      const loose = (area.scraps ??= scatter(area, surface, lots))
      for (const p of loose) scraps.push(p)
    })
    last = quality
    wear(stains)
    center.copy(eye)
  }
  function tick(dt: number, eye: T.Vector3, quality: number) {
    const active = motion.active
    motion.step(dt, safeFloor)
    if (quality !== last || center.distanceToSquared(eye) > 16) refresh(eye, quality)
    else if (!active) return
    draw(cargo, scraps)
  }
  function kick(x: number, y: number, z: number, strength: number) {
    if (scraps.length) motion.kick(scraps, x, y, z, strength)
  }
  function reset() {
    motion.reset()
    for (const a of areas) a.scraps = undefined
    last = -1
  }
  return { tick, kick, reset, areas, cargo, scraps, contact }
}
