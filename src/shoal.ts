import * as T from 'three'
import { bedHeight } from './bathymetry.ts'
import { land, random, type Player } from './world.ts'

const tau = 2 * Math.PI
const { clamp, smoothstep } = T.MathUtils

// Pacific herring, head along +Z, length one before per-fish scaling.
// Morphology reference: https://www.eopugetsound.org/species/clupea-pallasii
function herring() {
  const xyz: number[] = [],
    rgb: number[] = [],
    faces: number[] = []
  const ink = new T.Color()
  function vertex(x: number, y: number, z: number, color: number) {
    xyz.push(x, y, z)
    ink.setHex(color).toArray(rgb, rgb.length)
    return xyz.length / 3 - 1
  }
  // Compressed spindle, narrow tail stock, a sharp change from the dark
  // back to the reflective scales below it, and a curved gill cover.
  const stations = [
    [-0.37, 0.009, 0.015, 0.008],
    [-0.31, 0.013, 0.023, 0.008],
    [-0.21, 0.021, 0.044, 0.006],
    [-0.08, 0.034, 0.071, 0.002],
    [0.06, 0.041, 0.086, 0],
    [0.18, 0.042, 0.087, 0],
    [0.255, 0.04, 0.079, 0.003],
    [0.29, 0.038, 0.075, 0.004],
    [0.365, 0.032, 0.059, 0.009],
    [0.43, 0.024, 0.039, 0.014],
    [0.49, 0.008, 0.012, 0.014],
    [0.5, 0.001, 0.002, 0.014],
  ]
  const sides = 12
  for (const [j, [z, w, h, cy]] of stations.entries()) {
    for (let i = 0; i < sides; i++) {
      const dy = Math.sin((tau * i) / sides)
      const c =
        dy > 0.77
          ? 0x173841
          : dy > 0.4
            ? 0x428290
            : dy > -0.2
              ? 0xc5e7e9
              : dy > -0.65
                ? 0xf4fff9
                : 0xadcac4
      const n = vertex(
        w * Math.cos((tau * i) / sides),
        cy + h * dy,
        z + (j === 7 ? 0.025 * dy * dy : 0),
        j === 7 && Math.abs(dy) < 0.8 ? 0x92b9bc : c,
      )
      const next = i + 1 === sides ? n + 1 - sides : n + 1
      if (j) faces.push(n - sides, next - sides, n, next - sides, next, n)
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    const nose = (stations.length - 1) * sides
    faces.push(0, i + 1, i, nose, nose + i, nose + i + 1)
  }
  // Stepped fin rays, with the upper and lower tail lobes meeting at
  // a deep V. The paired pectorals tilt out of the plane of the body.
  function fin(points: number[][]) {
    const ids = points.map(([x, y, z, c]) => vertex(x, y, z, c))
    for (let i = 2; i < ids.length; i++) faces.push(ids[0], ids[i - 1], ids[i])
  }
  fin([
    [0, 0.061, 0.087, 0x22424d],
    [0, 0.145, -0.009, 0x547f87],
    [0, 0.109, -0.066, 0x69919b],
    [0, 0.058, -0.09, 0x254d5b],
  ])
  fin([
    [0, -0.04, -0.24, 0x7ea6aa],
    [0, -0.082, -0.176, 0x799ba1],
    [0, -0.05, -0.128, 0xadc5c6],
  ])
  for (const s of [-1, 1]) {
    fin([
      [0, 0.008, -0.32, 0x7599a1],
      [0, 0.008 + s * 0.031, -0.364, 0x345962],
      [0, 0.008 + s * 0.098, -0.5, 0x1b4249],
      [0, 0.008 + s * 0.044, -0.474, 0x7296a1],
      [0, 0.008, -0.409, 0x416575],
    ])
    fin([
      [s * 0.033, -0.022, 0.25, 0x547c84],
      [s * 0.082, -0.061, 0.105, 0x47707d],
      [s * 0.055, -0.057, 0.2, 0xa4c6cc],
    ])
    fin([
      [s * 0.009, -0.079, 0.052, 0x8fb9bd],
      [s * 0.031, -0.108, -0.028, 0x6b9ca1],
      [s * 0.016, -0.069, -0.019, 0xc1dadb],
    ])
    // Iris, pupil and pinprick catchlight, tilted along the taper of the head.
    function eye(r: number, dx: number, y: number, z: number, color: number) {
      const point = (y: number, z: number) => vertex(s * (dx - 0.12 * (z - 0.39)), y, z, color)
      const center = point(y, z)
      for (let j = 0; j < 10; j++) {
        point(y + r * Math.cos((tau * j) / 10), z + r * Math.sin((tau * j) / 10))
        const a = center + j + 1,
          b = center + 1 + ((j + 1) % 10)
        faces.push(center, s > 0 ? a : b, s > 0 ? b : a)
      }
    }
    eye(0.025, 0.031, 0.024, 0.39, 0xe4d69c)
    eye(0.017, 0.032, 0.024, 0.39, 0x03151a)
    eye(0.005, 0.033, 0.03, 0.396, 0xf6ffff)
    fin([
      [s * 0.025, 0.006, 0.43, 0x163642],
      [s * 0.0085, 0.017, 0.49, 0x163642],
      [s * 0.0085, 0.01, 0.49, 0x163642],
    ])
  }
  const g = new T.BufferGeometry()
  const pos = new T.Float32BufferAttribute(xyz, 3)
  g.setAttribute('position', pos)
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  // Two relative morphs form a traveling wave. The local slope turns the
  // cross section as the tail bends. Leave the skull and eyes rigid.
  const normal = g.getAttribute('normal')
  g.morphTargetsRelative = true
  g.morphAttributes.position = []
  g.morphAttributes.normal = []
  for (const phase of [0, Math.PI / 2]) {
    const bent = pos.clone()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        z = pos.getZ(i)
      const u = Math.max(0, (0.18 - z) / 0.68)
      const a = phase - 4.2 * u
      const slope = (0.095 * u * (2 * Math.sin(a) - 4.2 * u * Math.cos(a))) / 0.68
      bent.setX(i, x + 0.095 * u * u * Math.sin(a))
      bent.setZ(i, z + x * slope)
    }
    const shape = new T.BufferGeometry()
    shape.setIndex(g.index)
    shape.setAttribute('position', bent)
    shape.computeVertexNormals()
    const n = shape.getAttribute('normal') as T.BufferAttribute
    for (let i = 0; i < bent.array.length; i++) {
      bent.array[i] -= pos.array[i]
      n.array[i] -= normal.array[i]
    }
    g.morphAttributes.position.push(bent)
    g.morphAttributes.normal.push(n)
  }
  return g
}

function school(x: number, y: number, z: number, seed: number) {
  const rand = random(seed)
  const slots: T.Vector3[] = []
  for (let tries = 0; tries < 1200 && slots.length < 52; tries++) {
    const u = 2 * rand() - 1,
      v = 2 * rand() - 1,
      w = 2 * rand() - 1
    if (u * u + v * v + w * w > 1) continue
    const slot = new T.Vector3(u * 0.75, v * 0.59, w * 1.85)
    if (slots.every((p) => p.distanceToSquared(slot) > 0.27 ** 2)) slots.push(slot)
  }
  return {
    center: new T.Vector3(x, y, z),
    phase: rand() * tau,
    rate: (rand() > 0.5 ? 1 : -1) * (0.205 + 0.07 * rand()),
    fish: slots.map((slot) => ({
      slot,
      seed: tau * rand(),
      length: 0.175 + 0.079 * rand(),
      beat: 0,
      last: -Infinity,
      escape: new T.Vector3(),
      heading: new T.Quaternion(),
    })),
  }
}

export function shoal(parent: T.Group) {
  // Paths in Seattle grid coordinates. They keep swimming when you turn
  // away, and a second school crosses beneath the first on a deeper dive.
  const schools = [
    school(-1195.4, -2.85, 158.1, 174),
    school(-1193.2, -8.6, 162.5, 295),
    school(-1325.4, -2.85, 842.4, 461),
    school(-1323.1, -8.6, 838.5, 672),
  ]
  const shape = herring()
  const finish = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.26,
    metalness: 0.23,
    side: T.DoubleSide,
  })
  const sample = new T.Mesh(shape, finish)
  const mesh = new T.InstancedMesh(shape, finish, 104)
  const tint = new T.Color()
  mesh.name = 'Pacific herring'
  mesh.frustumCulled = mesh.visible = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0, tint)
  mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
  mesh.setMorphAt(0, sample)
  parent.add(mesh)
  const point = new T.Vector3(),
    course = new T.Vector3(),
    change = new T.Vector3(),
    away = new T.Vector3(),
    travel = new T.Vector3(),
    eye = new T.Vector3(),
    side = new T.Vector3()
  const body = new T.Object3D()
  return (t: number, camera: T.Camera, p: Player, quality: number) => {
    let count = 0
    travel.set(p.vx, p.vy, p.vz)
    const speed = travel.length()
    const range = 1.35 + Math.min(2.45, speed * 0.12)
    const limit = [24, 36, 46, 52][quality] ?? 46
    for (const group of schools) {
      if (group.center.distanceToSquared(camera.position) > 45 ** 2) continue
      for (let i = 0; i < Math.min(limit, group.fish.length); i++) {
        const f = group.fish[i]
        const gap = t - f.last,
          reset = gap > 0.3 || gap < 0
        const dt = reset ? 0 : gap
        f.last = t
        const { seed, slot, escape, heading } = f
        const a = group.phase + t * group.rate + slot.z * 0.5
        const r = 2 + slot.x
        const c = Math.cos(a),
          s = Math.sin(a)
        const bob = 1.85 * t + seed
        point
          .set(r * c, slot.y + 0.25 * Math.sin(2 * a) + 0.049 * Math.sin(bob), r * s)
          .add(group.center)
        course.set(
          -r * s * group.rate,
          0.5 * group.rate * Math.cos(2 * a) + 0.09 * Math.cos(bob),
          r * c * group.rate,
        )
        // Closest approach along the pilot's path. Fish peel to either
        // side before the suit arrives, then ease back into their slots.
        away.set(point.x - p.x, point.y - p.y, point.z - p.z)
        away.addScaledVector(
          travel,
          -clamp(away.dot(travel) / Math.max(0.01, speed * speed), 0, 0.24),
        )
        const alert = 1 - smoothstep(away.length(), 0, range)
        if (away.lengthSq() < 1e-6) away.set(Math.sin(seed), 0, Math.cos(seed))
        away.y *= 0.7
        away.normalize().multiplyScalar(alert * range)
        if (reset) escape.set(0, 0, 0)
        if (dt) {
          change
            .subVectors(away, escape)
            .multiplyScalar(1 - Math.exp(-dt * (alert > 0.05 ? 5.8 : 1.15)))
          change.clampLength(0, dt * 2.7)
          escape.add(change)
          course.addScaledVector(change, 1 / dt)
        }
        point.add(escape)
        if (land(point.x, point.z)) continue
        const floor = bedHeight(point.x, point.z) + 0.48
        if (floor > -0.55) continue
        point.y = clamp(point.y, floor, -0.55)
        const turn = Math.atan2(course.x, course.z)
        const pitch = clamp(-Math.atan2(course.y, Math.hypot(course.x, course.z)), -0.64, 0.64)
        body.rotation.set(pitch, turn, 0.19 * Math.sin(bob) + 0.15 * Math.sin(3 * a), 'YXZ')
        if (reset) heading.copy(body.quaternion)
        else heading.slerp(body.quaternion, 1 - Math.exp(-dt * (9 + 13 * alert)))
        body.position.copy(point)
        body.quaternion.copy(heading)
        body.scale.setScalar(f.length)
        body.updateMatrix()
        mesh.setMatrixAt(count, body.matrix)
        // Short reflected flashes as individual flanks tip under the surface.
        eye.subVectors(camera.position, point).normalize()
        eye.y += 0.47
        side.set(1, 0, 0).applyQuaternion(heading)
        const flash = Math.abs(side.dot(eye.normalize())) ** 36
        const light = 0.88 + 0.13 * Math.sin(seed) + 1.75 * flash
        mesh.setColorAt(count, tint.setRGB(light * 0.89, light, light * 1.03))
        if (reset) f.beat = seed
        f.beat += dt * alert * 22
        const phase = t * (16 + Math.cos(seed) * 2) + f.beat
        const stroke = 0.71 + 0.34 * alert
        sample.morphTargetInfluences![0] = stroke * Math.cos(phase)
        sample.morphTargetInfluences![1] = stroke * Math.sin(phase)
        mesh.setMorphAt(count++, sample)
      }
    }
    mesh.visible = count > 1
    mesh.count = count
    if (!mesh.visible) return
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
    mesh.morphTexture!.needsUpdate = true
  }
}
