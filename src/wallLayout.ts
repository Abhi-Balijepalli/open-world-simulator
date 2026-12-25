// All four facade painters cover a 16 m repeat. Fit complete rows to the
// surveyed eave and keep the UV origin on a jamb rather than through glass.
export const bayCounts = [10, 4, 8, 6]
export function floorPitch(style: number) {
  return style === 1 ? 3.2 : 4
}
export function wallWidth(metres: number, bay: number) {
  return metres < bay * 0.37 ? bay * 0.035 : Math.max(1, Math.round(metres / bay)) * bay
}

// Surveyed building parts can repeat an identical outward wall (e.g.
// tower + podium). Preserve both for damage and give later render surfaces
// a shallow setback. An opposite-facing party wall is a different surface.
export class WallPlanes {
  private counts = new Map<string, number>()
  register(ax: number, az: number, bx: number, bz: number) {
    const key = [ax, az, bx, bz].map((n) => Math.round(n * 1000)).join('/')
    const count = this.counts.get(key) ?? 0
    this.counts.set(key, count + 1)
    return Math.min(count * 0.009, 0.072)
  }
}
