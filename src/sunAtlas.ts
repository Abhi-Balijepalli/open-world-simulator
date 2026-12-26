import { Vector3 } from 'three'

// Keep the light-space texel grid fixed to the city as the cached shadow
// camera moves. Re-centering in world X/Z alone leaves a fractional-texel
// jump at each boundary, especially visible on rails and thin roof lines.
export function snapSunTarget(center: Vector3, sun: Vector3, texel: number) {
  const right = new Vector3(sun.z, 0, -sun.x).normalize()
  const up = new Vector3().crossVectors(sun, right)
  for (const axis of [right, up]) {
    const projected = center.dot(axis)
    center.addScaledVector(axis, Math.round(projected / texel) * texel - projected)
  }
}
