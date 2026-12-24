type Position = { x: number; y: number; z: number }
type Pose = { x: number; z: number; dx: number; dz: number }

// Keep the chase sightline open between the pilot and the actual camera.
// A helmet view collapses the segment to one point.
export function passingOffset(
  p: Pose,
  pavement: number,
  pilot: Position,
  camera: Position,
  previous: number,
  dt: number,
) {
  const dx = camera.x - pilot.x,
    dz = camera.z - pilot.z
  const x = p.x - pilot.x,
    z = p.z - pilot.z
  const t = Math.min(1, Math.max(0, (x * dx + z * dz) / (dx * dx + dz * dz || 1)))
  const height = pilot.y + (camera.y - pilot.y) * t - pavement
  const rx = x - t * dx,
    rz = z - t * dz
  const radius = rx * rx + rz * rz
  let target = 0
  if (height >= -0.2 && height < 2.25 && radius < 3.5 ** 2) {
    const across = rz * p.dx - rx * p.dz
    const side = Math.sign(Math.abs(across) < 0.08 && previous ? previous : across) || 1
    const weight = Math.min(1, (3.5 - Math.sqrt(radius)) / 2.35)
    target = side * Math.max(0, 0.86 - side * across) * weight * weight * (3 - 2 * weight)
  }
  // A sudden change in view must not snap a person across the paving.
  const step = Math.max(0, Math.min(dt, 0.1)) * 1.95
  return previous + Math.min(step, Math.max(-step, target - previous))
}
