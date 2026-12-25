import * as T from 'three'
import { offset, patches, type Patch } from './curbClutter.ts'
import { collisionGrid } from './structure.ts'
import { clamp, sole, type Player, type Point } from './world.ts'

// Half extents include the lifting sleeves, hinge pin and front grips.
const width = 0.967,
  depth = 0.571,
  height = 1.34
const cameraPad = 0.22,
  radius = 0.32
const box = new T.Box3(
  new T.Vector3(-width - cameraPad, -cameraPad, -depth - cameraPad),
  new T.Vector3(width + cameraPad, height + cameraPad, depth + cameraPad),
)

function slide(p: Player, nx: number, nz: number, correction: number) {
  p.x += nx * correction
  p.z += nz * correction
  const inward = Math.min(0, p.vx * nx + p.vz * nz)
  p.vx -= inward * nx
  p.vz -= inward * nz
  p.speed = Math.hypot(p.vx, p.vy, p.vz)
}

export function curbContact(areas: readonly Patch[]) {
  const service = areas.filter((q) => q.source === 'service')
  const index = patches<Patch>(16)
  let lowest = Infinity,
    highest = -Infinity
  // Reuse the same swept circle as the building walls, including the
  // rounded paths taken around corners during a fast diagonal approach.
  const sweep = collisionGrid(
    service.map((q) => {
      index.add(q)
      lowest = Math.min(lowest, q.y)
      highest = Math.max(highest, q.y + height)
      return {
        x: q.x,
        z: q.z,
        base: q.y,
        foundationBottom: q.y,
        h: height,
        hp: 1,
        // World-axis bounding box for the oriented outline.
        w: 2 * (Math.abs(q.dx) * width + Math.abs(q.dz) * depth),
        d: 2 * (Math.abs(q.dx) * depth + Math.abs(q.dz) * width),
        ring: [
          offset(q, -width, -depth),
          offset(q, width, -depth),
          offset(q, width, depth),
          offset(q, -width, depth),
        ],
      }
    }),
  )

  function avoid(x: number, z: number) {
    let blocked = false
    index.nearby({ x, z }, 1.5, (q) => {
      const a = x - q.x,
        b = z - q.z
      if (
        Math.abs(a * q.dx + b * q.dz) <= width + 0.15 &&
        Math.abs(b * q.dx - a * q.dz) <= depth + 0.15
      )
        blocked = true
    })
    return blocked
  }

  const ray = new T.Ray(),
    target = new T.Vector3()
  function cameraDistance(eye: T.Vector3, desired: T.Vector3) {
    if (
      Math.min(eye.y, desired.y) > highest + cameraPad ||
      Math.max(eye.y, desired.y) < lowest - cameraPad
    )
      return Infinity
    const len = eye.distanceTo(desired)
    if (!len) return Infinity
    const dx = desired.x - eye.x,
      dz = desired.z - eye.z
    let nearest = Infinity
    function check(q: Patch) {
      const x = eye.x - q.x,
        z = eye.z - q.z
      ray.origin.set(x * q.dx + z * q.dz, eye.y - q.y, z * q.dx - x * q.dz)
      if (box.containsPoint(ray.origin)) {
        nearest = 0
        return
      }
      ray.direction
        .set(dx * q.dx + dz * q.dz, desired.y - eye.y, dz * q.dx - dx * q.dz)
        .divideScalar(len)
      if (ray.intersectBox(box, target)) {
        const d = target.distanceTo(ray.origin)
        if (d <= len) nearest = Math.min(nearest, d)
      }
    }
    // Follow cameras usually travel only a few metres. A long scenic
    // sweep should not enumerate an empty grid across the entire city.
    if (len > 64) for (const q of service) check(q)
    else index.nearby(eye, len + 1.5, check)
    return nearest
  }

  function walk(p: Player, previous?: Point) {
    if (!p.grounded || p.y - sole > highest || p.y + sole < lowest) return
    if (previous && (p.x !== previous.x || p.z !== previous.z)) {
      // The terrain solver owns elevation. Keep this contact horizontal.
      const start = { x: previous.x, y: p.y, z: previous.z }
      const { index, t, nx, nz } = sweep(start, p, radius)
      if (index >= 0) {
        const into = (p.x - start.x) * nx + (p.z - start.z) * nz
        slide(p, nx, nz, -Math.min(0, into) * (1 - t))
      }
    }
    // Also handle a landing, spawn or already-overlapping step. On a
    // corner the separating normal points away from the nearest point.
    index.nearby(p, 1.5, (q) => {
      if (p.y - sole >= q.y + height || p.y + sole <= q.y) return
      const a = p.x - q.x,
        b = p.z - q.z
      const x = a * q.dx + b * q.dz,
        z = b * q.dx - a * q.dz
      const u = x - clamp(x, -width, width),
        v = z - clamp(z, -depth, depth)
      const d = Math.hypot(u, v)
      if (d > radius + 1e-9) return
      if (d > 1e-9)
        slide(p, (u * q.dx - v * q.dz) / d, (u * q.dz + v * q.dx) / d, Math.max(0, radius - d))
      else if (width - Math.abs(x) < depth - Math.abs(z)) {
        const sign = x < 0 ? -1 : 1
        slide(p, sign * q.dx, sign * q.dz, width + radius - Math.abs(x))
      } else {
        const sign = z < 0 ? -1 : 1
        slide(p, -sign * q.dz, sign * q.dx, depth + radius - Math.abs(z))
      }
    })
  }
  return { cameraDistance, walk, avoid }
}
