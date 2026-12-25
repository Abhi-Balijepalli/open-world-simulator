import type { Camera, Vector3 } from 'three'

// One screen position for the HUD and all weapon rays. Keep it clear of
// the helmet in chase view without steering the pilot or moving the camera.
export function reticleTop(camera: Camera, helmet: boolean) {
  const top = helmet ? 0.5 : 0.39
  camera.userData.reticleY = 1 - 2 * top
  return top * 100 + '%'
}

export function aimDirection(camera: Camera, out: Vector3) {
  const y = camera.userData.reticleY
  if (!y) return camera.getWorldDirection(out)
  // Unproject through the current lens so zoom, boost FOV and bank all
  // keep the hit point on the dot. No layout reads in the firing path.
  camera.updateWorldMatrix(true, false)
  return out
    .set(0, y, 0.5)
    .applyMatrix4(camera.projectionMatrixInverse)
    .transformDirection(camera.matrixWorld)
}
