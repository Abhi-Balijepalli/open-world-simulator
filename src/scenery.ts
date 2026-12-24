import { drawCampus } from './campus'
import { skyline } from './buildings'
import { landscape } from './terrain'
import * as T from 'three'
import { terrainHeight, sites } from './world.ts'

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
  const wheel = sites[3]
  part(
    scene,
    new T.TorusGeometry(26, 1, 8, 48),
    0xeee6dc,
    wheel.x,
    terrainHeight(wheel.x, wheel.z) + 27,
    wheel.z,
  ).rotation.y = Math.PI / 2
  for (let i = 0; i < 10; i++) {
    box(
      scene,
      0xdbdfda,
      wheel.x,
      terrainHeight(wheel.x, wheel.z) + 27,
      wheel.z,
      1,
      52,
      0.4,
    ).rotation.x = i * 0.314
  }
  scene.traverse((obj) => {
    if (
      obj instanceof T.Mesh &&
      obj.material instanceof T.ShaderMaterial === false &&
      !(obj.material instanceof T.MeshBasicMaterial)
    ) {
      obj.receiveShadow = true
      obj.castShadow = obj.position.y >= 0 && !obj.userData.terrain
    }
  })
  return buildings
}

// Batches retain stable face indices through a strike or repair. Suppress
// small facade details outside their visual range while keeping tower crowns.
export function detailLevel(scene: T.Scene) {
  const districts = scene.children.filter((o) => o.userData.district) as T.Mesh[]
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
    for (const tile of districts) {
      const g = tile.geometry
      const { center, radius } = g.boundingSphere!
      const d = Math.hypot(eye.x - center.x, eye.z - center.z)
      tile.visible = d < range + radius || eye.y > 1500
      const farDetail = Math.hypot(d, eye.y - center.y) > fine + radius
      const trim = g.groups.find((group) => group.materialIndex === 5)
      const crown = g.groups.some((group) => group.materialIndex === 6)
      g.setDrawRange(0, farDetail && !crown && trim ? trim.start : Infinity)
    }
  }
}
