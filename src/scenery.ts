import { sceneCulling } from './sceneCulling'
import { facadeRelief } from './facadeRelief.ts'
import { streetPlinth } from './streetPlinth.ts'
import { storefrontGardens } from './storefrontGardens.ts'
import { pavementHeight } from './urbanSurface'
import { ballardCommons } from './ballardCommons'
import { ballardBellTower } from './ballardHistoricBell.ts'
import { stadiumDetail, stadiumDistrict } from './stadiumDistrict.ts'
import { balmerYard } from './balmerYard.ts'
import { smithCove } from './smithCove.ts'
import { elliottBayPark } from './elliottBayPark.ts'
import { interbay } from './interbay'
import { drawCampus } from './campus'
import { queenAnne } from './queenAnne'
import { skyline, type Building } from './buildings'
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
  stadiumDistrict(scene)
  queenAnne(scene)
  const buildings = skyline(scene, local)
  waterfront(scene, buildings)
  const bridge = ballardBridge(scene)
  ballardLocks(scene)
  interbay(scene)
  balmerYard(scene)
  smithCove(scene)
  elliottBayPark(scene)
  ballardCommons(scene)
  ballardBellTower(scene)
  ballardTraffic(scene, bridge.root.matrix, bridge.from, bridge.to, bridge.height)
  scene.traverse((obj) => {
    if (
      obj instanceof T.Mesh &&
      obj.material instanceof T.ShaderMaterial === false &&
      !(obj.material instanceof T.MeshBasicMaterial)
    ) {
      obj.receiveShadow = true
      if (!obj.userData.terrain) obj.castShadow = obj.position.y >= 0 && !obj.userData.movingLift
    }
  })
  return buildings
}

// Batches retain stable face indices through a strike or repair. Suppress
// small facade details outside their visual range while keeping tower crowns.
export function detailLevel(scene: T.Scene, camera: T.PerspectiveCamera, buildings: Building[]) {
  const venues = stadiumDetail(scene)
  const bridge = scene.getObjectByName('Ballard Bridge')
  const locks = scene.getObjectByName('Ballard Locks')
  const railings = bridge?.children.find((o) => o.userData.bridgeTrim)
  const blocks = scene.children.filter((o): o is T.Mesh => o.userData.district)
  const districts = sceneCulling(scene, blocks)
  const relief = facadeRelief(scene, blocks, camera)
  const plinth = streetPlinth(scene, blocks, camera, pavementHeight)
  const gardens = storefrontGardens(scene, buildings, pavementHeight)
  const terrain = scene.children.filter((o) => o.userData.updateTerrain)
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  let prev = -1,
    fast = false
  return (quality: number, eye: T.Vector3, speed = 0) => {
    const flying = speed > (fast ? 85 : 140)
    relief(eye, quality, flying)
    plinth(eye, quality, flying)
    gardens(eye, quality, flying)
    if (quality === prev && fast === flying && eye.distanceToSquared(last) < 24 ** 2) return
    prev = quality
    fast = flying
    last.copy(eye)
    // Use the next coarser distant terrain mesh at high speed. This changes
    // no elevations or physics and keeps the full nearby grid on all tiers.
    const terrainQuality = fast ? Math.max(0, quality - 1) : quality
    for (const tile of terrain) tile.userData.updateTerrain(eye, terrainQuality)
    const range = [2100, 3200, 4600, 7800][quality]
    const fine = [320, 660, 1160, 2200][quality]
    if (locks) locks.visible = eye.distanceTo(locks.position) < range + 290 || eye.y > 1500
    if (bridge && railings) {
      const distance = eye.distanceTo(bridge.position)
      bridge.visible = distance < range + 700 || eye.y > 1500
      railings.visible = distance < fine + 700
    }
    const shopRange = (fast ? [65, 95, 135, 220] : [95, 155, 230, 350])[quality]
    const trimRange = fast ? [160, 270, 415, 760][quality] : fine
    venues(eye, range, trimRange)
    districts(eye, range, trimRange, shopRange)
  }
}
