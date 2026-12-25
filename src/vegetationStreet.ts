import * as T from 'three'
import { clamp, random } from './world.ts'
import { Tree } from './vegetationMesh.ts'

const radial = (a: number, r: number, height: number) =>
  new T.Vector3(Math.cos(a) * r, height, Math.sin(a) * r)

// The same normalized meter frame as the three aerial LODs. Split the timber
// from the crown so that autumn and fir tints can't dye the bark on WebGPU.
export function streetTree(fir: boolean, variant: number) {
  const wood = new Tree(),
    leaves = new Tree()
  const rnd = random(345235 + variant * 92731 + (fir ? 561 : 0))
  const jitter = () => rnd() * 2 - 1
  // Sweep a tapered tube along the growing limb. Transport the previous
  // ring's radial frame through each bend to avoid longitudinal UV twists.
  function sweep(path: T.Vector3[], radii: number[], sides: number, stem = false) {
    // Keep each fork exactly on its parent, inserting one intermediate ring
    // to round out the long maple elbows visible against the sky.
    if (!stem && sides >= 5) {
      path = new T.CatmullRomCurve3(path).getPoints(2 * (path.length - 1))
      radii = radii.flatMap((r, i) => (i ? [(radii[i - 1] + r) * 0.5, r] : [r]))
    }
    const radialAxis = new T.Vector3(1, 0, 0)
    const tangent = new T.Vector3(0, 1, 0)
    const q = new T.Quaternion()
    const u = rnd()
    let v = rnd()
    for (let i = 0; i < path.length; i++) {
      const p = path[i],
        from = Math.max(i - 1, 0),
        to = Math.min(i + 1, path.length - 1)
      const dir = path[to].clone().sub(path[from])
      const slope = (radii[from] - radii[to]) / dir.length()
      dir.normalize()
      radialAxis.applyQuaternion(q.setFromUnitVectors(tangent, dir))
      tangent.copy(dir)
      const cross = radialAxis.clone().cross(tangent)
      if (i > 0) v += p.distanceTo(path[i - 1]) * 5
      const foot = stem ? clamp(1 - p.y / 0.066, 0, 1) : 0
      for (let k = 0; k <= sides; k++) {
        const t = k / sides,
          a = t * Math.PI * 2
        const n = radialAxis.clone().multiplyScalar(Math.cos(a)).addScaledVector(cross, Math.sin(a))
        // Tall scallops continue out into the soil as buttresses, softening
        // into narrow flutes above the root collar.
        const wave = 5 * a + u * 3 + p.y * 14
        const crest = Math.max(0, Math.cos(wave) + 0.22 * Math.sin(a * 3))
        const radius =
          radii[i] * (1 + 0.053 * Math.sin(a * 3 + v * 2) + crest * (0.06 + 0.47 * foot))
        const index = wood.xyz.length / 3
        wood.xyz.push(p.x + radius * n.x, p.y + radius * n.y, p.z + radius * n.z)
        if (stem && crest > 0) {
          const groove = Math.sin(wave) * (0.12 + foot * 0.54)
          n.addScaledVector(cross, groove * Math.cos(a)).addScaledVector(
            radialAxis,
            -groove * Math.sin(a),
          )
        }
        n.addScaledVector(tangent, slope).normalize()
        wood.normals.push(n.x, n.y, n.z)
        wood.uv.push(u + t, v)
        const shaded = clamp((p.y - 0.19) * 5, 0, 1) * (1 - clamp(Math.hypot(p.x, p.z) * 2.5, 0, 1))
        const light = (0.92 + 0.14 * crest) * (1 - foot * 0.52) * (1 - shaded * 0.46)
        wood.rgb.push(
          light * (1 - 0.26 * foot),
          light,
          light * (fir ? 0.85 : 1) * (1 - 0.18 * foot),
        )
        if (i > 0 && k < sides) {
          const b = index - sides - 1
          wood.faces.push(b, index, b + 1, index, index + 1, b + 1)
        }
      }
    }
  }

  const lean = rnd() * 6.28
  const stem = (y: number) =>
    radial(lean + 0.54 * Math.sin(14 * y), Math.max(y, 0) * (fir ? 0.013 : 0.034), y)
  const trunk = [
    -0.057, 0.001, 0.011, 0.026, 0.061, 0.115, 0.184, 0.234, 0.285, 0.344, 0.414, 0.484, 0.557,
    0.641, 0.736, 0.843, 0.955, 1,
  ]
  const radius = [
    0.03, 0.025, 0.023, 0.02, 0.0175, 0.016, 0.015, 0.014, 0.013, 0.012, 0.011, 0.009, 0.007,
    0.0055, 0.004, 0.003, 0.0012, 0.0002,
  ]
  if (!fir) {
    trunk.length = 15
    radius.length = 15
  }
  sweep(trunk.map(stem), radius, 18, true)
  if (fir) {
    // Uneven whorls. Lower limbs droop under their weight then turn back
    // toward the light at the tip. Fanned lateral shoots overlap in depth.
    for (let i = 0; i < 72; i++) {
      const t = i / 72
      const y = 0.296 + 0.662 * t + 0.013 * jitter()
      const a = i * 2.39996 + jitter() * 0.27
      const r = (0.222 * (1 - t) ** 0.69 + 0.02) * (0.92 + 0.17 * jitter())
      const drop = r * (0.29 - 0.68 * t + 0.11 * jitter())
      const origin = stem(y)
      const knee = origin.clone().add(radial(a + 0.12 * jitter(), r * 0.46, -drop * 0.52))
      const tail = origin.clone().add(radial(a, r * 0.87, -drop))
      const tip = origin.clone().add(radial(a + 0.05 * jitter(), r, -drop + r * 0.065))
      const gauge = 0.0038 - 0.0028 * t
      sweep([origin, knee, tail, tip], [gauge, gauge * 0.61, gauge * 0.3, 0.0004], 4)
      const light = 1.2 + 0.66 * t + 0.21 * jitter()
      leaves.spray(origin, a, Math.PI * 0.5 + Math.atan(drop / r), r * 0.88, r * 1.16, 1, light)
      for (const side of [-1, 1]) {
        const offshoot = knee.clone().add(radial(a + side * 0.72, r * 0.37, -drop * 0.48))
        sweep([knee, offshoot], [gauge * 0.54, 0.0004], 3)
        leaves.spray(
          offshoot,
          a + side * 1.02,
          1.98 - 0.51 * t,
          r * 0.41,
          r * 0.33,
          1,
          light * 0.96,
        )
        leaves.spray(
          knee,
          a + side * 0.76,
          1.7 - t * 0.61 + 0.39 * jitter(),
          r * 0.59,
          r * 0.64,
          1,
          light,
        )
        leaves.spray(
          tail,
          a + side * 0.44,
          1.35 - 0.4 * t + 0.38 * jitter(),
          r * 0.51,
          r * 0.47,
          1,
          light * 1.15,
        )
      }
    }
  } else {
    // Each scaffold branch carries four forks, each fork three clusters
    // of smaller twigs. Keep their shared joints exact as the crown spreads.
    for (let i = 0; i < 8; i++) {
      const t = i / 7,
        a = i * 2.39996 + jitter() * 0.34
      const p = stem(trunk[i + 7])
      const reach = (0.212 + 0.062 * Math.sin(t * 3.9) - 0.085 * t * t) * (1 + 0.14 * jitter())
      const ka = a + 0.33 * jitter()
      const shoulder = p.clone().add(radial(ka, 0.042, 0.047))
      const elbow = radial(ka, reach * 0.58, p.y + 0.084 + 0.027 * jitter())
      const tip = radial(a, reach, 0.423 + 0.367 * t + 0.04 * jitter())
      const bend = elbow
        .clone()
        .lerp(tip, 0.6)
        .add(radial(a + 1.57, 0.022 * jitter(), -0.026))
      const gauge = 0.0097 - 0.005 * t
      sweep(
        [p, shoulder, elbow, bend, tip],
        [gauge, gauge * 0.86, gauge * 0.67, gauge * 0.47, gauge * 0.28],
        8,
      )
      for (let j = 0; j < 4; j++) {
        const fork = [elbow, bend, tip, tip][j]
        const dir = a + (j % 2 ? -1 : 1) * (0.54 + rnd() * 0.84)
        const end = fork.clone().add(radial(dir, 0.062 + 0.057 * rnd(), 0.024 + 0.056 * rnd()))
        const knuckle = fork
          .clone()
          .lerp(end, 0.45)
          .add(radial(dir + 1.57, 0.015 * jitter(), -0.014))
        const width = 0.0039 - j * 0.00048
        sweep([fork, knuckle, end], [width, width * 0.72, width * 0.38], 5)
        const brightness = (0.96 + 0.52 * t) * (1 + 0.23 * jitter())
        for (let k = 0; k < 3; k++) {
          const start = k === 0 ? knuckle : end
          const heading = dir + 2.09 * k + 0.58 * jitter()
          const bud = start
            .clone()
            .add(radial(heading, 0.032 + 0.046 * rnd(), 0.013 + 0.031 * jitter()))
          sweep([start, bud], [0.0019, 0.00056], 3)
          for (let m = 0; m < 5; m++) {
            const angle = heading + m * 2.4 + 0.42 * jitter()
            const pitch = 1.32 - 0.79 * t + 0.92 * jitter()
            const length = (0.167 + 0.046 * jitter()) * (1 - 0.16 * t)
            leaves.spray(
              bud,
              angle,
              pitch,
              length * (1 + 0.24 * jitter()),
              length,
              0,
              brightness * (1 + 0.26 * jitter()),
            )
          }
        }
      }
    }
  }
  return { wood: wood.finish(), crown: leaves.finish() }
}
