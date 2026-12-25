import type { Patch } from './curbClutter.ts'
import type { Frame } from './urbanKit.ts'
import type { walkingLane } from './urbanStride.ts'

type Walker = { lane: ReturnType<typeof walkingLane>; height: number }
type Pavement = (x: number, z: number) => boolean

// Keep shoulders clear before the lead shoe reaches a corner. Ease back
// onto the old line symmetrically, even when returning down the same street.
const straight = 1.38,
  approach = 2.35
const ramp = (along: number) =>
  Math.max(0, Math.min(1, (straight + approach - Math.abs(along)) / approach))
const smooth = (t: number) => t * t * (3 - 2 * t)

export function curbPassing(areas: readonly Patch[], concrete: Pavement) {
  // Service pads have a 34 m exclusion radius. No 8 m cell, even padded
  // for the approach and both shoe samples, can contain two of them.
  const bins = new Map<number, Patch>()
  for (const q of areas)
    if (q.source === 'service') {
      for (let i = Math.floor((q.x - 5) / 8); i <= Math.floor((q.x + 5) / 8); i++)
        for (let j = Math.floor((q.z - 5) / 8); j <= Math.floor((q.z + 5) / 8); j++)
          bins.set(i * 65536 + j, q)
    }
  return (p: Frame, y: number, walker: Walker) => {
    const q = bins.get(Math.floor(p.x / 8) * 65536 + Math.floor(p.z / 8))
    if (!q || Math.abs(y - q.y) > 0.7 || (p.x - q.x) ** 2 + (p.z - q.z) ** 2 > 25) return
    const { x, z, dx, dz } = q
    const across = (f: Frame) => (f.z - z) * dx - (f.x - x) * dz
    const along = (f: Frame) => (f.x - x) * dx + (f.z - z) * dz
    const side = across(p)
    if (side < -0.15 || side > 2.2) return

    // Deform the lane itself. A planted shoe keeps querying the same
    // position along that lane throughout its stance, independent of time.
    const lane = {
      span: walker.lane.span,
      frame(s: number, sign: number, turn: number) {
        const f = walker.lane.frame(s, sign, turn)
        const gap = 0.9 - across(f)
        const u = along(f),
          t = ramp(u)
        if (gap <= 0 || !t) return f
        const shift = Math.min(0.55, gap + Math.min(0.06, 0.4 * gap))
        const d = shift * smooth(t)
        const px = f.x - dz * d,
          pz = f.z + dx * d
        if (!concrete(px, pz) || !concrete(px - 0.17 * dz, pz + 0.17 * dx)) return f
        const slope =
          ((-Math.sign(u) * shift * 6 * t * (1 - t)) / approach) * (f.dx * dx + f.dz * dz)
        const tx = f.dx - slope * dz,
          tz = f.dz + slope * dx
        const length = Math.hypot(tx, tz)
        return { x: px, z: pz, dx: tx / length, dz: tz / length }
      },
    }
    // A passing visitor may still yield to the pilot, but the camera
    // sidestep cannot lead them back through a dumpster.
    function limit(frame: Frame, offset: number) {
      const travel = offset * (frame.dx * dx + frame.dz * dz)
      const room = Math.max(0, across(frame) - 0.9)
      if (room < -travel) offset *= 1 - smooth(ramp(along(frame))) * (1 + room / travel)
      if (!offset || concrete(frame.x - frame.dz * offset, frame.z + frame.dx * offset))
        return offset
      return 0
    }
    return { lane, height: walker.height, limit }
  }
}
