import * as T from 'three'

// Keep off-camera shadow casters in the near and middle ranges. Far
// instances cast no shadows and can be culled before uploading their matrices.
export class CanopyView {
  private eye = new T.Vector3(Infinity, Infinity, Infinity)
  private angle = new T.Quaternion()
  private projection = new T.Matrix4()
  private frustum = new T.Frustum()
  private clip = new T.Matrix4()
  private crown = new T.Sphere()
  private quality = -1

  update(camera: T.Camera, quality: number) {
    if (
      this.quality === quality &&
      camera.position.distanceToSquared(this.eye) < 49 &&
      Math.abs(camera.quaternion.dot(this.angle)) > Math.cos(Math.PI / 60) &&
      this.projection.equals(camera.projectionMatrix)
    )
      return false
    this.eye.copy(camera.position)
    this.angle.copy(camera.quaternion)
    this.projection.copy(camera.projectionMatrix)
    this.quality = quality
    this.frustum.setFromProjectionMatrix(
      this.clip.multiplyMatrices(this.projection, camera.matrixWorldInverse),
    )
    return true
  }

  visible(x: number, y: number, z: number, size: number, distance: number) {
    this.crown.center.set(x, y, z)
    // Pad by the maximum translation (7 m) and rotation (6 degrees) that
    // can occur before the next update, plus a full crown including gusts.
    this.crown.radius = size + 7 + distance * 0.11
    return this.frustum.intersectsSphere(this.crown)
  }
}
