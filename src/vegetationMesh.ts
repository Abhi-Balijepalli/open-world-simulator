import * as T from 'three'
import { random } from './world'

const up = new T.Vector3(0, 1, 0)
const polar = (angle: number, r: number, y: number) =>
  new T.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r)

// One indexed geometry per species/detail pair. Leaves follow the normals of
// the whole crown, so a spray reads as one volume rather than a set of planes.
class Tree {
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
    for (const y of [0, 1])
      for (const x of [0, 1]) {
        const p = origin
          .clone()
          .addScaledVector(right, x - 0.5)
          .addScaledVector(along, y)
        const normal = new T.Vector3(p.x * 2, p.y * 0.85 + 0.15, p.z * 2).normalize()
        this.point(p, normal, cell, x, y, light * (y ? 0.92 : 0.53))
      }
    this.faces.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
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
  const junction = polar(0.52, 0.011, 0.275)
  if (lod === 0) {
    tree.branch(origin, polar(0, 0, 0.57), 0.016, 0.006, 3)
    const w = fir ? 0.43 : 0.75
    for (let i = 0; i < 3; i++)
      tree.spray(
        polar(0, 0, fir ? 0.15 : 0.25),
        (i * Math.PI) / 3,
        0,
        w,
        fir ? 0.93 : 0.8,
        fir ? 4 : 3,
        1.24,
      )
    for (let i = 0; i < 2; i++)
      tree.spray(
        polar(0.67, w * -0.45, 0.55 + i * 0.14),
        0.67,
        1.5,
        w * (1 - i * 0.27),
        w * 0.86,
        3,
        1.25,
      )
    return tree.finish()
  }
  tree.branch(origin, junction, 0.018, 0.013, lod === 2 ? 10 : 5)
  tree.branch(junction, polar(1, 0.005, fir ? 0.98 : 0.85), 0.014, 0.003, lod === 2 ? 8 : 4)
  if (lod === 2) {
    for (let i = 0; i < 6; i++) {
      // Sink the root flares into sloped soil.
      tree.branch(polar(0, 0, 0.072), polar(i * 1.047, 0.048, -0.031), 0.011, 0.012, 4)
    }
  }
  if (fir) {
    const count = lod === 2 ? 112 : 44
    for (let i = 0; i < count; i++) {
      const t = i / count
      const angle = i * 2.39996 + (rnd() - 0.5) * 0.48
      const attach = polar(0, 0, 0.24 + t * 0.75)
      const reach = ((1 - t) ** 0.65 * 0.21 + 0.025) * (0.82 + rnd() * 0.37)
      const pitch = 1.87 - 0.81 * t + (rnd() - 0.5) * 0.31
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
    const limbs = lod === 2 ? 15 : 11
    for (let j = 0; j < limbs; j++) {
      const t = j / limbs
      const a = j * 2.39996 + rnd() * 0.31
      const r = 0.17 + Math.sin(t * 3.4 + 0.27) * 0.06 - 0.135 * t * t
      const parent = polar(0, 0, 0.26 + t * 0.36)
      const elbow = polar(a + 0.15, r * 0.56, 0.365 + t * 0.4)
      const limb = polar(a, r, 0.45 + t * 0.395 + rnd() * 0.045)
      if (lod === 2) {
        tree.branch(parent, elbow, 0.008, 0.005, 5)
        tree.branch(elbow, limb, 0.005, 0.0025, 4)
      } else tree.branch(parent, limb, 0.007, 0.002, 3)
      const bunches = lod === 2 ? 4 : 1
      for (let k = 0; k < bunches; k++) {
        const da = a + (k - 1) * 1.4
        const base = limb.clone().add(polar(da, 0.06 * rnd(), -0.065 * rnd()))
        const angle = a + rnd() * 2.41 - 1.22
        const pitch = 0.52 + 1.14 * rnd() - t * 0.48
        const span = (0.85 + 0.3 * rnd()) * (lod === 2 ? 0.255 : 0.425)
        if (lod === 2)
          tree.branch(
            limb,
            base.clone().add(polar(angle, span * 0.34, span * 0.21)),
            0.0029,
            0.0015,
            3,
          )
        for (let n = 0; n < (lod === 2 ? 4 : 3); n++) {
          tree.spray(
            base,
            angle + n * 1.78,
            pitch + n * 0.4 - 0.72,
            span,
            span * (0.84 + rnd() * 0.24),
            lod === 2 ? 0 : 3,
            (1.04 + 0.53 * t) * (0.83 + rnd() * 0.45),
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
  return tree.finish()
}
