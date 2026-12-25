import * as T from 'three'
import { clamp, random } from './world.ts'

const up = new T.Vector3(0, 1, 0)
const polar = (angle: number, r: number, y: number) =>
  new T.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r)

const firs = [0x536d59, 0x587862, 0x597453, 0x58755e]
const maples = [0x88945b, 0x93a061, 0x7b8750, 0x6d8159, 0x9ca15c, 0x6b7e55, 0x788d61]
const turning = [0xae8436, 0xba8036, 0xa8592f, 0xc69148]

// The orthophoto supplies brightness, not species or season. Small stands turn
// together, with individual golden and copper crowns among the green maples.
export function crownTint(fir: boolean, x: number, z: number, light: number, seed: number) {
  const stand = Math.sin(x * 0.039 + z * 0.017) * Math.sin(z * 0.051 - x * 0.011)
  const autumn = 0.165 + stand * 0.23 + clamp((light - 85) * 0.002, -0.05, 0.06)
  const palette = fir ? firs : seed < autumn ? turning : maples
  const tint = palette[Math.floor(seed * 71) % palette.length]
  return new T.Color(tint).multiplyScalar(clamp(light / 86, 0.8, 1.18))
}

// One indexed geometry per species/detail pair. Leaves follow the normals of
// the whole crown, so a spray reads as one volume rather than a set of planes.
export class Tree {
  xyz: number[] = []
  uv: number[] = []
  rgb: number[] = []
  normals: number[] = []
  faces: number[] = []
  private point(p: T.Vector3, n: T.Vector3, cell: number, u: number, v: number, tint: number) {
    this.xyz.push(p.x, p.y, p.z)
    this.normals.push(n.x, n.y, n.z)
    this.rgb.push(tint, tint, tint)
    this.uv.push(
      ((cell % 3) + 0.014 + u * 0.972) / 3,
      1 - (Math.floor(cell / 3) + 0.986 - v * 0.972) / 2,
    )
  }
  branch(a: T.Vector3, b: T.Vector3, r: number, end: number, sides = 5) {
    const transform = new T.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize())
    const start = this.xyz.length / 3
    for (let j = 0; j <= sides; j++) {
      const n = polar((j / sides) * Math.PI * 2, 1, 0).applyQuaternion(transform)
      const from = a.clone().addScaledVector(n, r)
      const to = b.clone().addScaledVector(n, end)
      this.point(from, n, 2, j / sides, 0, a.y < 0 ? 0.46 : 0.93)
      this.point(to, n, 2, j / sides, 1, 1)
      const i = start + 2 * j
      if (j < sides) this.faces.push(i, i + 1, i + 2, i + 1, i + 3, i + 2)
    }
  }
  // Bottom edge centered at origin. Pitch tilts the growing tip outward.
  spray(
    origin: T.Vector3,
    angle: number,
    pitch: number,
    w: number,
    h: number,
    cell: number,
    light: number,
  ) {
    const i = this.xyz.length / 3
    const right = polar(angle + Math.PI * 0.5, w, 0)
    const along = polar(angle, h * Math.sin(pitch), h * Math.cos(pitch))
    const curve = cell < 2 || cell === 5 || (cell === 3 && w < 0.6)
    const arc = polar(angle, -Math.cos(pitch), Math.sin(pitch))
    const leaf = (x: number, y: number, bulge: number) => {
      const p = origin
        .clone()
        .addScaledVector(right, x - 0.5)
        .addScaledVector(along, y)
        .addScaledVector(arc, bulge)
      // Crown normals wrap under the lower canopy and face up at its apex.
      // Relative depth occludes lower interior leaves, leaving the tips bright.
      const normal = new T.Vector3(p.x * 2, (p.y - 0.44) * 1.32, p.z * 2)
      const exposure = clamp(normal.length(), 0, 1)
      normal
        .normalize()
        .addScaledVector(arc, bulge ? 0.32 : -0.065)
        .normalize()
      this.point(p, normal, cell, x, y, light * (0.49 + 0.55 * y) * (0.66 + 0.59 * exposure))
    }
    // Arch the cluster along its stem and turn its edges down. A folded
    // silhouette also breaks up the straight edges when viewed side-on.
    const fold = curve ? Math.sin(angle * 6.3) * h * 0.12 : 0
    leaf(0, 0, fold)
    leaf(1, 0, -fold)
    leaf(0, 1, -fold)
    leaf(1, 1, fold)
    if (curve) {
      leaf(0.5, 0.5, h * 0.24)
      this.faces.push(i, i + 1, i + 4, i + 1, i + 3, i + 4, i + 3, i + 2, i + 4, i + 2, i, i + 4)
    } else this.faces.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  }
  finish() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setIndex(this.faces)
    return geo
  }
}

export function treeModel(fir: boolean, lod: number) {
  const rnd = random(fir ? 762 : 493)
  const tree = new Tree()
  const origin = polar(0, 0, -0.065)
  const junction = polar(0.52, 0.009, 0.22)
  if (lod === 0) {
    tree.branch(origin, polar(0, 0, 0.57), 0.016, 0.006, 3)
    if (fir) {
      for (let i = 0; i < 3; i++)
        tree.spray(polar(0, 0, 0.13), (i * Math.PI) / 3, 0.065, 0.5, 0.93, 4, 1.24)
      for (let i = 0; i < 3; i++)
        tree.spray(
          polar(i * 2.4, -0.23 + i * 0.05, 0.34 + i * 0.2),
          i * 2.4,
          1.42,
          0.49 - i * 0.1,
          0.49 - i * 0.1,
          3,
          1.11,
        )
    } else {
      // Overlapping inclined lobes have a full silhouette from overhead as
      // well as from the street, without camera-facing planes or a flat lid.
      for (let i = 0; i < 6; i++) {
        const a = i * 2.39996
        const top = i >= 4
        tree.spray(
          polar(a, top ? -0.09 : 0.012, (top ? 0.48 : 0.24) + rnd() * 0.093),
          a,
          top ? 0.86 : 0.71,
          0.49 + rnd() * 0.105,
          top ? 0.596 : 0.56,
          3,
          (top ? 1.14 : 0.91) + rnd() * 0.25,
        )
      }
      tree.spray(polar(1.2, -0.23, 0.72), 1.2, 1.16, 0.46, 0.52, 3, 1.35)
    }
    return tree.finish()
  }
  tree.branch(origin, junction, 0.02, 0.014, lod === 2 ? 10 : 5)
  tree.branch(junction, polar(1, 0.005, fir ? 0.98 : 0.85), 0.014, 0.003, lod === 2 ? 8 : 4)
  if (lod === 2) {
    for (let i = 0; i < 6; i++) {
      // Sink the root flares into sloped soil.
      tree.branch(polar(0.52, 0.003, 0.044), polar(i * 1.047, 0.042, -0.016), 0.012, 0.007, 4)
    }
  }
  if (fir) {
    const count = lod === 2 ? 94 : 52
    for (let i = 0; i < count; i++) {
      const t = i / count
      const angle = i * 2.39996 + (rnd() - 0.5) * 0.48
      const attach = polar(0, 0, 0.24 + t * 0.75)
      const reach = ((1 - t) ** 0.65 * 0.21 + 0.025) * (0.82 + rnd() * 0.37)
      const pitch = 1.93 - 0.95 * t + (rnd() - 0.5) * 0.54
      const width = reach * (lod === 2 ? 1.1 : 1.68)
      if (lod === 2) {
        const tip = attach
          .clone()
          .add(polar(angle, reach * 0.72 * Math.sin(pitch), reach * 0.72 * Math.cos(pitch)))
        tree.branch(attach, tip, 0.004, 0.0017, 3)
        tree.spray(attach, angle + 0.05, pitch - 0.7, width * 0.82, reach, 1, 0.93 + t * 0.55)
      }
      tree.spray(attach, angle, pitch, width, reach * 1.22, 1, 1.16 + t * 0.42)
    }
  } else {
    const limbs = lod === 2 ? 19 : 15
    for (let j = 0; j < limbs; j++) {
      const t = j / limbs
      const a = j * 2.39996 + rnd() * 0.31
      const r = (0.17 + Math.sin(t * 3.4 + 0.27) * 0.08 - 0.135 * t * t) * (0.69 + 0.54 * rnd())
      const parent = polar(0.52, 0.007, 0.2 + t * 0.33 + rnd() * 0.084)
      const elbow = polar(
        a + rnd() * 0.56 - 0.28,
        r * (0.33 + rnd() * 0.29),
        0.29 + t * 0.37 + rnd() * 0.075,
      )
      const limb = polar(a, r, 0.37 + t * 0.446 + rnd() * 0.069)
      if (lod === 2) {
        tree.branch(parent, elbow, 0.0075, 0.004, 5)
        tree.branch(elbow, limb, 0.0045, 0.0023, 4)
      } else tree.branch(parent, limb, 0.007, 0.002, 3)
      const bunches = lod === 2 ? 5 : 2
      for (let k = 0; k < bunches; k++) {
        const da = a + (k - 1) * 1.4
        const base = limb.clone().add(polar(da, 0.087 * rnd(), 0.054 * rnd() - 0.042))
        const angle = a + rnd() * 2.41 - 1.22
        const pitch = 0.4 + 1.31 * rnd() - t * 0.42
        const span = (0.77 + 0.43 * rnd()) * (lod === 2 ? 0.193 : 0.29)
        if (lod === 2)
          tree.branch(
            limb,
            base.clone().add(polar(angle, span * 0.14, span * 0.13)),
            0.0029,
            0.0015,
            3,
          )
        for (let n = 0; n < (lod === 2 ? 4 : 2); n++) {
          tree.spray(
            base,
            angle + n * 1.78,
            pitch + n * 0.52 - 0.65,
            span,
            span * (0.84 + rnd() * 0.24),
            lod === 2 ? 0 : 3,
            (0.97 + 0.63 * t) * (0.68 + rnd() * 0.68),
          )
        }
      }
    }
  }
  return tree.finish()
}

export function understory() {
  const tree = new Tree(),
    rnd = random(383)
  for (let i = 0; i < 34; i++) {
    const angle = i * 2.4
    const d = rnd() * 0.95
    const base = polar(angle, d, -0.14)
    tree.spray(base, angle, rnd() * 0.5, 0.46 + rnd() * 0.35, 0.33 + rnd() * 0.47, 5, 1.3)
    if (d < 0.6) tree.spray(base, angle, rnd() * 0.8, 0.82, 0.73 + rnd() * 0.43, 0, 1.24)
  }
  // Smaller grasses fringe the shrub, thinning away from its center.
  for (let j = 0; j < 33; j++) {
    const a = j * 2.3999
    const r = 0.81 + rnd() * 0.59
    tree.spray(polar(a, r, -0.104), a, 0.23 + rnd() * 0.49, 0.48, 0.17 + rnd() * 0.27, 5, 1.52)
  }
  return tree.finish()
}
