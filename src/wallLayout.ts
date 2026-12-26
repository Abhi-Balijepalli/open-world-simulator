// All four facade painters cover a 16 m repeat. Fit complete rows to the
// surveyed eave and keep the UV origin on a jamb rather than through glass.
export const bayCounts = [10, 4, 8, 6]

// One word per eligible wall. The upper bits index its four vertices
// in the original district, the lowest two identify the atlas.
export const wallRun = { stride: 32, shops: 4, residential: 8, projecting: 16 }
export function floorPitch(style: number) {
  return style === 1 ? 3.2 : 4
}
export function wallWidth(metres: number, bay: number) {
  return metres < bay * 0.37 ? bay * 0.035 : Math.max(1, Math.round(metres / bay)) * bay
}

// Surveyed building parts can repeat an identical outward wall (e.g.
// tower + podium). Preserve both for damage and give later render surfaces
// a shallow setback. An opposite-facing party wall is a different surface.
type Plane = { ax: number; az: number; bx: number; bz: number; count: number; next?: Plane }
export class WallPlanes {
  private starts = new Map<number, Plane>()
  register(ax: number, az: number, bx: number, bz: number) {
    ax = Math.round(ax * 1000)
    az = Math.round(az * 1000)
    bx = Math.round(bx * 1000)
    bz = Math.round(bz * 1000)
    // Index by the first corner. Always verify all four coordinates so
    // imported extents and separate walls at a shared corner stay distinct.
    const key = Math.imul(ax, 65537) ^ az
    const first = this.starts.get(key)
    for (let plane = first; plane; plane = plane.next) {
      if (plane.ax === ax && plane.az === az && plane.bx === bx && plane.bz === bz)
        return Math.min(plane.count++ * 0.009, 0.072)
    }
    this.starts.set(key, { ax, az, bx, bz, count: 1, next: first })
    return 0
  }
}
