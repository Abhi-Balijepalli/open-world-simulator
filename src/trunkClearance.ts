import type { Vector3 } from 'three'
import { patches } from './curbClutter.ts'

type Stem = { x: number; y: number; z: number; width: number; height: number }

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
    margin = Math.max(margin, tree.width * 0.028 + pad)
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
      const radius = tree.width * 0.028 + pad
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
