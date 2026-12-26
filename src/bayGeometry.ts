import * as T from 'three'
import { apertures } from './windowRooms.ts'
import { bayCounts } from './wallLayout.ts'

type Tint = readonly [number, number, number]
const steel: Tint = [0.17, 0.2, 0.22]
const dark: Tint = [0.046, 0.051, 0.057]
const alloy: Tint = [0.43, 0.46, 0.48]
const stone: Tint = [0.6, 0.54, 0.45]
const paint: Tint = [0.62, 0.61, 0.55]

// Coordinates in the unscaled facade atlas, +Z towards the street.
// The district trim material uses flat shading. Corners can be shared
// along a folded profile without rounding away the highlights on the lip.
function profile() {
  const positions: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  function corner(x: number, y: number, z: number, tint: Tint, value: number) {
    positions.push(x, y, z)
    colors.push(tint[0] * value, tint[1] * value, tint[2] * value)
  }
  function rim(l: number, r: number, b: number, t: number, d: number, tint: Tint, light: number) {
    const i = positions.length / 3
    corner(l, b, d, tint, light * 0.8)
    corner(r, b, d, tint, light * 0.8)
    corner(r, t, d, tint, light)
    corner(l, t, d, tint, light)
    return i
  }
  function link(i: number, j: number) {
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4
      faces.push(i + k, i + n, j + n, i + k, j + n, j + k)
    }
  }
  // A return at the rear, a bevelled outer edge, a flat face and an
  // inward sloping jamb. The room shader remains on the glass at z=0.
  function reveal(l: number, r: number, b: number, t: number, w: number, d: number, c: Tint) {
    const bevel = Math.min(w * 0.18, 0.026)
    const a = rim(l - w, r + w, b - w, t + w, -0.006, c, 0.29)
    const m = w - bevel
    link(a, rim(l - m, r + m, b - m, t + m, d, c, 1))
    link(a + 4, rim(l - bevel, r + bevel, b - bevel, t + bevel, d, c, 0.92))
    link(a + 8, rim(l + 0.018, r - 0.018, b + 0.018, t - 0.018, 0.001, c, 0.18))
  }
  // The open back always meets the wall. Sills shed water over a
  // chamfered drip edge and have a darker narrow underside.
  function ledge(
    l: number,
    r: number,
    b: number,
    t: number,
    d: number,
    c: Tint,
    lip = 0,
    back = -0.005,
  ) {
    const a = rim(l, r, b, t, back, c, 0.39)
    if (back > 0) faces.push(a, a + 2, a + 1, a, a + 3, a + 2)
    let j = rim(l, r, b, t, d - lip, c, 1)
    link(a, j)
    if (lip) {
      const k = rim(l + lip, r - lip, b + lip, t - lip, d, c, 0.84)
      link(j, k)
      j = k
    }
    faces.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  function finish() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setIndex(faces)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
  return { reveal, ledge, finish }
}

// Each pattern is shared by every matching bay in view. The office
// painter alternates its wide and narrow uprights, including around repeats.
export function windowBay(style: number, wide = false) {
  const { reveal, ledge, finish } = profile()
  const span = 16 / bayCounts[style]
  const [inset, b, , height] = apertures[style]
  const l = style === 2 && wide ? 0.21 : inset
  const r = span - l,
    t = b + height
  if (style === 0) {
    // Captured curtain wall with a continuous cover cap and transom.
    ledge(0.002, 0.064, 0.002, 3.998, 0.114, alloy)
    ledge(l, r, b - 0.077, b + 0.008, 0.102, steel)
    ledge(l, r, t - 0.01, t + 0.061, 0.08, steel)
    ledge(l, r, 1.31, 1.35, 0.04, dark)
  } else if (style === 1) {
    reveal(l, r, b, t, 0.125, 0.13, paint)
    ledge(0.376, span - 0.376, 0.56, 0.681, 0.235, paint, 0.017)
    ledge(0.408, span - 0.408, 2.813, 2.88, 0.182, alloy)
    for (const x of [1.51, 2.43]) ledge(x, x + 0.069, b, t, 0.075, steel)
    ledge(l, 1.51, 1.3, 1.353, 0.046, steel)
  } else if (style === 2) {
    reveal(l, r, b, t, wide ? 0.2 : 0.105, 0.188, stone)
    ledge(l, r, 2.854, 2.91, 0.041, steel)
    ledge(0.009, span - 0.009, 0.693, 0.807, 0.233, stone, 0.02)
  } else {
    // Painted sash, individual transoms, cast stone lintel and sill.
    reveal(l, r, b, t, 0.124, 0.148, dark)
    ledge(l - 0.206, r + 0.206, 3.302, 3.543, 0.2, stone, 0.021)
    ledge(l - 0.2, r + 0.2, 0.816, 0.976, 0.271, stone, 0.026)
    ledge(span * 0.5 - 0.039, span * 0.5 + 0.039, b, t, 0.064, dark)
    ledge(l, r, 2.461, 2.525, 0.055, dark)
    ledge(l, r, 2.024, 2.07, 0.05, dark)
  }
  return finish()
}

// A continuous folded pilaster with a narrow recessed centre flute.
// Scale to a whole stack rather than generating a box per storey.
export function pilaster() {
  const { ledge, finish } = profile()
  ledge(-0.5, 0.5, 0, 1, 0.68, steel)
  ledge(-0.48, -0.29, 0, 1, 1, alloy)
  ledge(0.29, 0.48, 0, 1, 1, alloy)
  return finish()
}

// Scale along a whole wall. The projecting leading edge and recessed
// dark underside remain legible several blocks away.
export function beltCourse() {
  const { ledge, finish } = profile()
  ledge(0, 1, 0.02, 0.48, 0.7, dark)
  ledge(0, 1, 0.43, 0.85, 0.88, stone)
  ledge(0, 1, 0.82, 1, 1, paint)
  return finish()
}

// A shallow guard outside a residential window. Fold the handrail and
// the two side returns back to the wall, keeping the spaces open.
export function windowGuard() {
  const { ledge, finish } = profile()
  ledge(-0.5, 0.5, -0.1, 0.04, 1, stone)
  ledge(-0.48, -0.454, 0.04, 1.04, 0.92, steel)
  ledge(0.454, 0.48, 0.04, 1.04, 0.92, steel)
  for (const y of [0.21, 0.41, 0.61, 0.81, 1])
    ledge(-0.465, 0.465, y, y + (y === 1 ? 0.066 : 0.031), 0.93, steel, 0, 0.83)
  ledge(-0.012, 0.012, 0.04, 1, 0.89, dark, 0, 0.8)
  return finish()
}
