import * as T from 'three'
import { skyUniforms } from './climate'

// Keep the same geometry, world state, instance batches and collision data
// in both renderers. ShaderMaterial programs require a native equivalent.
export function nativeScene(scene: T.Scene) {
  const background = new T.Color(0x708093)
  scene.background = background
  const water = new T.MeshStandardMaterial({
    color: 0x1c4058,
    roughness: 0.27,
    metalness: 0.55,
    side: T.DoubleSide,
  })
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
  const dust = new T.MeshBasicMaterial({
    color: 0x948780,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  })
  const prepare = (obj: T.Object3D) => {
    if (!(obj instanceof T.Mesh || obj instanceof T.Points)) return
    const m = obj.material
    if (!(m instanceof T.ShaderMaterial)) return
    if (m.uniforms.crossings) {
      if (m.depthWrite) obj.material = water
      else obj.visible = false
    } else if (obj instanceof T.Points) obj.material = points
    else if (m.uniforms.mask) obj.material = dust
    else obj.material = glow
  }
  scene.traverse(prepare)
  return () => {
    if (skyUniforms.skyMap.value) scene.background = skyUniforms.skyMap.value
    scene.backgroundRotation.copy(scene.environmentRotation)
    scene.backgroundIntensity = 0.53
  }
}
