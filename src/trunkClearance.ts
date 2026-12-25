import { Vector3, type BufferGeometry } from 'three'
import { patches } from './curbClutter.ts'
import { blocks } from './curbFixtures.ts'

type Stem = { x: number; y: number; z: number; width: number; height: number }

export const trunkRadius = (width: number) => width * 0.028

// The mapped roof outline doesn't include every projecting shop sign,
// display and canopy. Check inferred stems against those triangles once,
// before building any of the near, aerial, grate or camera batches.
export function clearFronts<S extends Stem>(stems: S[], districts: BufferGeometry[]) {
  const buckets = patches<S>(6)
  const overlaps = new Set<S>()
  let margin = 0
  for (const tree of stems) {
    buckets.add(tree)
    margin = Math.max(margin, trunkRadius(tree.width))
  }
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  const triangle = { ring: [a, b, c] }
  const center = new Vector3()
  function check(tree: S) {
    if (
      overlaps.has(tree) ||
      tree.y > Math.max(a.y, b.y, c.y) ||
      tree.y + tree.height < Math.min(a.y, b.y, c.y)
    )
      return
    if (blocks(tree, triangle, trunkRadius(tree.width))) overlaps.add(tree)
  }
  for (const g of districts) {
    const pos = g.getAttribute('position')
    const index = g.index!.array
    for (const group of g.groups) {
      if (group.materialIndex !== 7) continue
      for (let i = group.start; i < group.start + group.count; i += 3) {
        a.fromBufferAttribute(pos, index[i])
        b.fromBufferAttribute(pos, index[i + 1])
        c.fromBufferAttribute(pos, index[i + 2])
        center
          .copy(a)
          .add(b)
          .add(c)
          .multiplyScalar(1 / 3)
        const radius = Math.sqrt(
          Math.max(
            center.distanceToSquared(a),
            center.distanceToSquared(b),
            center.distanceToSquared(c),
          ),
        )
        buckets.nearby(center, radius + margin, check)
      }
    }
  }
  return stems.filter((tree) => !overlaps.has(tree))
}

// Share the grove's actual filtered positions. Only the trunk is opaque
// enough to retract the camera. Brushing through leaves keeps the long shot.
export function trunkClearance(stems: readonly Stem[]) {
  const trunks = patches<Stem>(16)
  const pad = 0.24
  let top = -Infinity
  let margin = 0
  for (const tree of stems) {
    trunks.add(tree)
    top = Math.max(top, tree.y + tree.height)
    margin = Math.max(margin, trunkRadius(tree.width) + pad)
  }
  return (eye: Vector3, end: Vector3) => {
    if (Math.min(eye.y, end.y) > top + pad) return Infinity
    const dx = end.x - eye.x,
      dz = end.z - eye.z,
      dy = end.y - eye.y
    const planar = dx * dx + dz * dz
    const length = Math.sqrt(planar + dy * dy)
    let nearest = Infinity
    trunks.nearby(eye, length + margin, (tree) => {
      const low = tree.y - pad,
        high = tree.y + tree.height * 0.81 + pad
      if (Math.max(eye.y, end.y) < low || Math.min(eye.y, end.y) > high) return
      // Clip the segment to the height interval, then to the trunk cylinder.
      let enter = 0,
        exit = 1
      if (dy) {
        enter = Math.max(0, ((dy > 0 ? low : high) - eye.y) / dy)
        exit = Math.min(1, ((dy > 0 ? high : low) - eye.y) / dy)
      }
      const x = eye.x - tree.x,
        z = eye.z - tree.z
      const radius = trunkRadius(tree.width) + pad
      const outside = x * x + z * z - radius * radius
      const along = x * dx + z * dz
      // The player can spawn against a tree. Always let the boom move out.
      if (!enter && outside <= 0 && along >= 0) return
      if (planar > 1e-10) {
        const d = along * along - planar * outside
        if (d < 0) return
        const root = Math.sqrt(d)
        enter = Math.max(enter, (-along - root) / planar)
        exit = Math.min(exit, (-along + root) / planar)
      } else if (outside > 0) return
      if (enter <= exit) nearest = Math.min(nearest, enter * length)
    })
    return nearest
  }
}
