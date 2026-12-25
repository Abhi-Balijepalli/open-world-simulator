import { ballardCommons } from './ballardCommons'
import { interbay } from './interbay'
import { drawCampus } from './campus'
import { skyline } from './buildings'
import { landscape } from './terrain'
import * as T from 'three'
import { waterfront } from './waterfront'
import { ballardBridge } from './ballardBridge'
import { ballardTraffic } from './ballardTraffic'
import { ballardLocks } from './ballardLocks'

export function part(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  color: number | T.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new T.Mesh(
    geometry,
    typeof color === 'number' ? new T.MeshLambertMaterial({ color }) : color,
  )
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
const cube = new T.BoxGeometry()
export function box(
  p: T.Object3D,
  c: number | T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const b = part(p, cube, c, x, y, z)
  b.scale.set(w, h, d)
  return b
}
export function pipe(p: T.Object3D, c: number, a: T.Vector3, b: T.Vector3, r: number) {
  const rod = part(p, new T.CylinderGeometry(r, r, a.distanceTo(b), 8), c)
  rod.position.lerpVectors(a, b, 0.5)
  rod.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  return rod
}
export function city(scene: T.Scene, local?: import('./local').Outlines) {
  landscape(scene)
  drawCampus(scene)
  const buildings = skyline(scene, local)
  waterfront(scene, buildings)
  const bridge = ballardBridge(scene)
  ballardLocks(scene)
  interbay(scene)
  ballardCommons(scene)
  ballardTraffic(scene, bridge.root.matrix, bridge.from, bridge.to, bridge.height)
  scene.traverse((obj) => {
    if (
      obj instanceof T.Mesh &&
      obj.material instanceof T.ShaderMaterial === false &&
      !(obj.material instanceof T.MeshBasicMaterial)
    ) {
      obj.receiveShadow = true
      obj.castShadow = obj.position.y >= 0 && !obj.userData.terrain && !obj.userData.movingLift
    }
  })
  return buildings
}

// Batches retain stable face indices through a strike or repair. Suppress
// small facade details outside their visual range while keeping tower crowns.
export function detailLevel(scene: T.Scene) {
  const bridge = scene.getObjectByName('Ballard Bridge')
  const locks = scene.getObjectByName('Ballard Locks')
  const railings = bridge?.children.find((o) => o.userData.bridgeTrim)
  const districts = scene.children
    .filter((o): o is T.Mesh => o.userData.district)
    .map((tile) => {
      // Batch orders trim (5) before crown (6). A draw range ending at
      // trim.start still submits an empty WebGPU draw for that group.
      const full = tile.geometry.groups
      const last = full.at(-1)
      const trim = last?.materialIndex === 5 ? last : undefined
      return { tile, full, coarse: trim ? full.slice(0, -1) : full, end: trim?.start ?? Infinity }
    })
  const terrain = scene.children.filter((o) => o.userData.updateTerrain)
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  let prev = -1
  return (quality: number, eye: T.Vector3) => {
    if (quality === prev && eye.distanceToSquared(last) < 24 ** 2) return
    prev = quality
    last.copy(eye)
    for (const tile of terrain) tile.userData.updateTerrain(eye, quality)
    const range = [2100, 3200, 4600, 7800][quality]
    const fine = [320, 660, 1160, 2200][quality]
    if (locks) locks.visible = eye.distanceTo(locks.position) < range + 290 || eye.y > 1500
    if (bridge && railings) {
      const distance = eye.distanceTo(bridge.position)
      bridge.visible = distance < range + 700 || eye.y > 1500
      railings.visible = distance < fine + 700
    }
    for (const { tile, full, coarse, end } of districts) {
      const g = tile.geometry
      const { center, radius } = g.boundingSphere!
      const d = Math.hypot(eye.x - center.x, eye.z - center.z)
      tile.visible = d < range + radius || eye.y > 1500
      const farDetail = Math.hypot(d, eye.y - center.y) > fine + radius
      g.groups = farDetail ? coarse : full
      g.setDrawRange(0, farDetail ? end : Infinity)
    }
  }
}
