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

// Keep canonical instance indices for damage. Draw only nearby instances on
// lower-power devices, refreshing this list as the camera crosses the city.
export function detailLevel(scene: T.Scene) {
  const districts = scene.children.filter((o) => o.userData.district) as T.Mesh[]
  const batches: {
    source: T.InstancedMesh
    draw: T.InstancedMesh
    range: number
    version: number
  }[] = []
  scene.traverse((obj) => {
    if (!(obj instanceof T.InstancedMesh) || obj.instanceMatrix.count < 4000) return
    const facades = Array.isArray(obj.material)
    const draw = new T.InstancedMesh(obj.geometry, obj.material, obj.instanceMatrix.count)
    draw.visible = false
    draw.frustumCulled = false
    batches.push({
      source: obj,
      draw,
      range: facades ? 2400 : 820,
      version: -1,
    })
  })
  for (const { draw } of batches) scene.add(draw)
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  const m = new T.Matrix4(),
    tint = new T.Color()
  return (low: boolean, eye: T.Vector3) => {
    for (const tile of districts) {
      const center = tile.geometry.boundingSphere!.center
      tile.visible = !low || Math.hypot(eye.x - center.x, eye.z - center.z) < 2650
    }
    const moved = last.distanceTo(eye) > 125
    if (moved) last.copy(eye)
    for (const entry of batches) {
      const { source, draw, range } = entry
      if (!low) {
        source.visible = true
        draw.visible = false
        continue
      }
      const version = source.instanceMatrix.version + source.instanceColor!.version
      if (!source.visible && !moved && entry.version === version) continue
      entry.version = version
      source.visible = false
      draw.visible = true
      draw.count = 0
      for (let n = 0; n < source.count; n++) {
        source.getMatrixAt(n, m)
        const a = m.elements
        const distance = (a[12] - eye.x) ** 2 + (a[14] - eye.z) ** 2
        if (distance > range ** 2 && a[5] < 95) continue
        source.getColorAt(n, tint)
        draw.setColorAt(draw.count, tint)
        draw.setMatrixAt(draw.count++, m)
      }
      draw.instanceMatrix.needsUpdate = true
      if (draw.instanceColor) draw.instanceColor.needsUpdate = true
    }
  }
}
