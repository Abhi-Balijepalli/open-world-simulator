import { nativeLights } from './nativeLights'
import { nativeFacades } from './nativeFacades'
import { nativeNeedle } from './nativeNeedle'
import { MeshBasicNodeMaterial } from 'three/webgpu'
import { texture, uv, attribute, vec3 } from 'three/tsl'
import { nativeStreetKit } from './nativeStreetKit'
import * as T from 'three'
import { nativeTerrain } from './nativeTerrain'
import { nativePavement } from './nativePavement'
import { nativeSky } from './nativeSky'

// Keep the same geometry, world state, instance batches and collision data
// in both renderers. ShaderMaterial programs require a native equivalent.
export function nativeScene(scene: T.Scene) {
  const sky = nativeSky(scene)
  const lamps = nativeLights(scene)
  nativeFacades(scene)
  const glow = new T.MeshBasicMaterial({
    color: 0x9dcaff,
    transparent: true,
    opacity: 0.41,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
  const points = new T.PointsMaterial({
    size: 0.14,
    color: 0xffc387,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  })
  let kit: T.Material | undefined
  const terrain = new Map<T.Material, T.Material>()
  const prepare = (obj: T.Object3D) => {
    if (!(obj instanceof T.Mesh || obj instanceof T.Points)) return
    if (obj instanceof T.Mesh) nativeNeedle(obj)
    const m = obj.material
    if (m instanceof T.MeshStandardMaterial && m.userData.streetKit) {
      obj.material = kit ??= nativeStreetKit(
        m.userData.streetKit,
        m.userData.pools,
        m.userData.fronts,
      )
      return
    }
    if (m instanceof T.MeshLambertMaterial && m.userData.terrainSurface) {
      if (!terrain.has(m)) terrain.set(m, nativeTerrain(m))
      obj.material = terrain.get(m)!
      return
    }
    if (m instanceof T.MeshStandardMaterial && m.userData.pavingField) {
      obj.material = nativePavement(m)
      return
    }
    if (!(m instanceof T.ShaderMaterial)) return
    if (m.uniforms.crossings) return
    if (obj instanceof T.Points) obj.material = points
    else if (m.uniforms.mask) {
      const mist = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
      mist.colorNode = vec3(uv().y.mul(0.4).add(0.75))
      mist.opacityNode = texture(m.uniforms.mask.value).r.mul(attribute('fade', 'float'))
      obj.material = mist
    } else obj.material = glow
  }
  scene.traverse(prepare)
  return () => {
    lamps()
    sky()
  }
}
