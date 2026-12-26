import * as T from 'three'

export type CarBody = 'coupe' | 'sedan' | 'utility' | 'pickup'

// Convex parts in chassis space. The hood is much lower than the windshield.
// Separate those silhouettes so the camera can look across a parked car.
type Plane = [number, number, number, number]
const padding = 0.24
function hull(...planes: Plane[]) {
  // Expand by the same distance along each face normal, including the slopes.
  for (const p of planes) {
    const length = Math.hypot(p[0], p[1], p[2])
    for (let i = 0; i < 4; i++) p[i] /= length
  }
  return planes
}
function body(width: number, belt: number) {
  return hull(
    [0, -1, 0, 0],
    [0, 1, -0.08, belt],
    [0, 0, -1, 2.33],
    [0, 0, 1, 2.28],
    [1, 0, 0, width],
    [-1, 0, 0, width],
    [1, 0, -0.5, 1.96],
    [-1, 0, -0.5, 1.96],
    [1, 0, 0.5, 1.98],
    [-1, 0, 0.5, 1.98],
  )
}
function cabin(roof: number, front: Plane, rear: Plane) {
  return hull(
    front,
    rear,
    [0, 1, 0, roof],
    [0, -1, 0, -0.75],
    [1, 0.28, 0, 1.23],
    [-1, 0.28, 0, 1.23],
  )
}
function mirrors(y: number) {
  return hull(
    [1, 0, 0, 1.14],
    [-1, 0, 0, 1.14],
    [0, 1, 0, y + 0.08],
    [0, -1, 0, 0.08 - y],
    [0, 0, -1, 0.92],
    [0, 0, 1, -0.51],
  )
}
// Dimensions measured on the actual near-detail meshes, in metres.
// The front faces local -Z. Each inclined plane uses nx*x+ny*y+nz*z <= d.
const profiles = {
  coupe: [body(1.01, 0.94), cabin(1.334, [0, 1, -0.56, 1.49], [0, 1, 0.46, 1.76]), mirrors(0.91)],
  sedan: [body(0.97, 0.954), cabin(1.471, [0, 1, -0.62, 1.66], [0, 1, 0.36, 1.74]), mirrors(0.954)],
  utility: [body(0.97, 1.073), cabin(1.771, [0, 1, -1, 2.36], [0, 1, 1.04, 3.36]), mirrors(1.065)],
  pickup: [
    body(0.97, 1.073),
    cabin(1.847, [0, 1, -1, 2.36], [0, 0, 1, 0.52]),
    mirrors(1.065),
    // A low load allows the chase camera to look over the open bed.
    hull(
      [1, 0, 0, 0.815],
      [-1, 0, 0, 0.815],
      [0, 1, 0, 1.45],
      [0, -1, 0, -0.86],
      [0, 0, -1, -0.52],
      [0, 0, 1, 2],
    ),
  ],
}

function entry(origin: T.Vector3, delta: T.Vector3, planes: Plane[], margin: number) {
  let first = -Infinity,
    last = 1
  for (const [x, y, z, d] of planes) {
    const gap = d + margin - (x * origin.x + y * origin.y + z * origin.z)
    const speed = x * delta.x + y * delta.y + z * delta.z
    if (Math.abs(speed) < 1e-10) {
      if (gap < 0) return Infinity
    } else if (speed < 0) first = Math.max(first, gap / speed)
    else last = Math.min(last, gap / speed)
    if (last < first || last < 0) return Infinity
  }
  return first
}

const localOrigin = new T.Vector3()
const localDelta = new T.Vector3()
const inversePose = new T.Matrix4()

// A shot uses the visible body without the camera's protective padding.
export function vehicleDistance(ray: T.Ray, pose: T.Matrix4, kind: CarBody, limit: number) {
  inversePose.copy(pose).invert()
  localOrigin.copy(ray.origin).applyMatrix4(inversePose)
  ray.at(limit, localDelta).applyMatrix4(inversePose).sub(localOrigin)
  let first = Infinity
  for (const part of profiles[kind])
    first = Math.min(first, entry(localOrigin, localDelta, part, 0))
  return Math.max(0, first) * limit
}

export function cameraSweep() {
  const inverse = new T.Matrix4(),
    local = new T.Vector3(),
    delta = new T.Vector3()
  const bounds = new T.Box3()
  let distance = Infinity,
    length = 0
  const from = new T.Vector3(),
    to = new T.Vector3()
  return {
    begin(eye: T.Vector3, desired: T.Vector3) {
      from.copy(eye)
      to.copy(desired)
      distance = Infinity
      length = from.distanceTo(to)
      // 3.8 m encloses a padded vehicle even on a steep grade.
      bounds.min.copy(from).min(to).addScalar(-3.8)
      bounds.max.copy(from).max(to).addScalar(3.8)
    },
    near(x: number, z: number) {
      return x >= bounds.min.x && x <= bounds.max.x && z >= bounds.min.z && z <= bounds.max.z
    },
    check(pose: T.Matrix4, kind: CarBody) {
      const y = pose.elements[13]
      if (!length || y < bounds.min.y || y > bounds.max.y) return
      inverse.copy(pose).invert()
      local.copy(from).applyMatrix4(inverse)
      delta.copy(to).applyMatrix4(inverse).sub(local)
      let hit = Infinity
      for (const planes of profiles[kind]) hit = Math.min(hit, entry(local, delta, planes, padding))
      if (hit < 0) {
        // If only the padding overlaps the pivot, still block a move inward.
        // If a car already covers the pilot, allow the camera to get out.
        let core = Infinity
        for (const planes of profiles[kind]) core = Math.min(core, entry(local, delta, planes, 0))
        if (core >= 0 && core <= 1) distance = 0
      } else if (hit <= 1) distance = Math.min(distance, hit * length)
    },
    get distance() {
      return distance
    },
  }
}
