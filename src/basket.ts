import * as T from 'three'
import type { StreetKit } from './urbanKit.ts'

const enamel = 0x31846b
const recess = 0x184836
const steel = 0x99aaa7
const ink = 0xf3efe1
const liner = 0x131a1c

// Enamel relief in millimetres. Keep the falling paper separated from the
// outstretched hand and the open wire basket at pedestrian viewing distance.
function disposalMark() {
  const polygon = (...points: [number, number][]) =>
    new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
  const head = new T.Shape()
  head.absarc(-26, 54, 12, 0, Math.PI * 2, false)
  return new T.ShapeGeometry(
    [
      head,
      polygon(
        [-48, 30],
        [-33, 38],
        [-13, 36],
        [8, 21],
        [39, 27],
        [41, 18],
        [5, 9],
        [-11, 17],
        [-19, -3],
        [-3, -30],
        [-3, -65],
        [-16, -65],
        [-17, -34],
        [-33, -13],
        [-53, -57],
        [-65, -51],
        [-42, -4],
        [-32, 24],
        [-42, 19],
        [-56, 1],
        [-64, 7],
      ),
      polygon([37, 9], [47, 5], [43, -4], [33, 0]),
      polygon(
        [12, -10],
        [72, -10],
        [72, -17],
        [69, -17],
        [61, -62],
        [23, -62],
        [15, -17],
        [12, -17],
      ),
    ],
    5,
  )
}

/** Local origin on the pavement. The rolled lip is 1.05 m high and the
 * liner leaves a clear 0.46 m diameter down to its floor at 0.13 m. */
export function basket(g: StreetKit) {
  function turn(color: number, roughness: number, ...section: [number, number][]) {
    const lathe = new T.LatheGeometry(
      section.map(([r, y]) => new T.Vector2(r, y)),
      24,
    )
    g.add(lathe, color, 0, 0, 0, 1, 1, 1, roughness)
  }
  // Four isolating pads under a pressed base. Only the bottom is capped.
  for (const x of [-0.155, 0.155])
    for (const z of [-0.155, 0.155]) g.box(liner, x, 0.033, z, 0.074, 0.066, 0.074, 0.82)
  g.pole(0x0b1013, 0, 0.094, 0, 0.526, 0.072)
  turn(
    recess,
    0.55,
    [0.252, 0.059],
    [0.276, 0.059],
    [0.29, 0.073],
    [0.29, 0.119],
    [0.281, 0.132],
    [0.255, 0.132],
  )
  turn(liner, 0.69, [0.259, 0.099], [0.266, 0.821])
  // Fluted steel strips stand proud of a dark, removable inner tub.
  const rib = new T.CylinderGeometry(1, 0.76, 1, 6, 1, true, Math.PI / 6)
  for (let k = 0; k < 24; k++) {
    const angle = (k * Math.PI) / 12
    g.add(
      rib,
      k % 3 ? enamel : 0x225545,
      0.274 * Math.sin(angle),
      0.472,
      0.274 * Math.cos(angle),
      0.03,
      0.71,
      0.018,
      0.38,
      0,
      0,
      angle,
    )
  }
  turn(recess, 0.48, [0.265, 0.809], [0.296, 0.814], [0.304, 0.824], [0.304, 0.865], [0.284, 0.874])
  turn(
    enamel,
    0.3,
    [0.277, 0.865],
    [0.294, 0.941],
    [0.325, 0.96],
    [0.334, 0.978],
    [0.334, 1.033],
    [0.321, 1.05],
    [0.304, 1.05],
    [0.248, 1.026],
    [0.239, 1.013],
    [0.239, 0.986],
  )
  // Continue the profile down the inside with inward-facing normals. A
  // folded liner sits just inside the lip, never spanning the opening.
  turn(
    0x252c2d,
    0.46,
    [0.239, 0.986],
    [0.249, 0.962],
    [0.237, 0.938],
    [0.248, 0.913],
    [0.244, 0.13],
  )
  // Recessed service catch and locking cylinder along the curb.
  for (const s of [-1, 1]) {
    g.box(recess, 0, 0.91, 0.287 * s, 0.09, 0.067, 0.021, 0.49)
    g.pole(steel, 0, 0.91, 0.3 * s, 0.04, 0.013, 'z')
    g.box(liner, 0, 0.91, 0.308 * s, 0.006, 0.021, 0.004)
  }
  // Local ±X faces the sidewalk and street. Both plates sit on the ribs.
  const badge = new T.CylinderGeometry(0.115, 0.115, 0.03, 24)
  const field = new T.CircleGeometry(0.106, 24)
  const rivet = new T.CircleGeometry(0.006, 6)
  const mark = disposalMark()
  for (const s of [-1, 1]) {
    const yaw = (s * Math.PI) / 2
    g.add(badge, steel, 0.296 * s, 0.624, 0, 1, 1, 1, 0.31, 0, 0, 0, Math.PI / 2)
    g.add(field, 0x103f34, 0.313 * s, 0.624, 0, 1, 1, 1, 0.52, 0, 0, yaw)
    g.add(mark, ink, 0.315 * s, 0.624, 0, 0.001, 0.001, 0.001, 0.5, 0, 0, yaw)
    for (const z of [-0.011, 0.001, 0.013])
      g.box(0x103f34, 0.316 * s, 0.586, (z - 0.042) * s, 0.002, 0.03, 0.005)
    for (const y of [0.535, 0.713]) g.add(rivet, steel, 0.315 * s, y, 0, 1, 1, 1, 0.28, 0, 0, yaw)
  }
}
