import * as T from 'three'
import { dark, Fleet, heading, ivory, steel, StreetKit, type Frame } from './urbanKit'
import { parkingRows, lotEast, stallWidth, type Road } from './urbanNetwork'
import { cos30 } from './elevation'
import { circuits, advance } from './urbanRoutes'
import { random, terrainHeight } from './world'

// Transverse sections from bumper to bumper. Widths are half-widths.
// A separate shoulder line and beltline let the paint catch the sky.
function coachwork(sections: number[][]) {
  const xyz: number[] = [],
    idx: number[] = []
  const n = 12
  for (const [z, bottom, h, w, roof] of sections) {
    const profile = [
      [0.91 * w, bottom],
      [0.97 * w, bottom + 0.026],
      [w, bottom + (h - bottom) * 0.52],
      [0.979 * w, h - 0.069],
      [roof, h - 0.013],
      [0.82 * roof, h],
    ]
    for (const [x, y] of profile) xyz.push(x, y, z)
    for (const [x, y] of profile.reverse()) xyz.push(-x, y, z)
  }
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < n; j++) {
      const a = i * n + j,
        b = i * n + ((j + 1) % n)
      idx.push(a, b, a + n, b, b + n, a + n)
    }
  }
  const last = (sections.length - 1) * n
  for (let i = 1; i < n - 1; i++) idx.push(0, i + 1, i, last, last + i, last + i + 1)
  const g = new T.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((xyz.length / 3) * 2), 2))
  g.computeVertexNormals()
  return g
}
const roundTire = new T.CylinderGeometry(0.335, 0.335, 0.247, 20)
const tire = 0x17191d,
  glass = 0x243344
function automobile(color: number, wagon: boolean, parked: boolean) {
  const c = new StreetKit()
  const h = wagon ? 1.57 : 1.448
  const body = coachwork([
    [-2.24, 0.27, 0.63, 0.73, 0.65],
    [-2.12, 0.22, 0.706, 0.876, 0.76],
    [-1.62, 0.195, 0.82, 0.92, 0.762],
    [-1.09, 0.19, 0.87, 0.929, 0.805],
    [0.8, 0.19, 0.901, 0.931, 0.826],
    [1.4, 0.192, 0.941, 0.947, 0.795],
    [1.98, 0.215, 0.937, 0.919, 0.81],
    [2.14, 0.235, 0.901, 0.863, 0.768],
    [2.21, 0.31, 0.805, 0.803, 0.726],
  ])
  c.add(body, color, 0, 0, 0, 1, 1, 1, 0.245)
  c.add(
    coachwork([
      [-1.17, 0.79, 0.881, 0.777, 0.766],
      [-0.868, 0.789, 1.136, 0.813, 0.73],
      [-0.45, 0.815, h - 0.069, 0.817, 0.674],
      [-0.174, 0.832, h, 0.823, 0.64],
      [0.62, 0.85, h - 0.014, 0.831, 0.655],
      [wagon ? 1.6 : 1.02, 0.87, h - 0.069, 0.822, 0.669],
      [wagon ? 2.005 : 1.74, 0.856, 0.974, 0.81, 0.723],
    ]),
    glass,
    0,
    0,
    0,
    1,
    1,
    1,
    0.116,
  )
  c.add(
    coachwork([
      [-0.465, h - 0.091, h - 0.014, 0.655, 0.591],
      [-0.215, h - 0.045, h + 0.029, 0.698, 0.619],
      [0.74, h - 0.054, h + 0.013, 0.699, 0.625],
      [wagon ? 1.61 : 1.01, h - 0.089, h - 0.009, 0.663, 0.593],
    ]),
    color,
    0,
    0,
    0,
    1,
    1,
    1,
    0.24,
  )
  c.box(tire, 0, 0.483, 2.216, 0.472, 0.241, 0.009)
  c.box(steel, 0, 0.658, 2.215, 0.801, 0.022, 0.015, 0.218)
  c.box(0x7c8589, 0, 0.513, 2.233, 0.235, 0.051, 0.01)
  c.box(tire, 0, 0.428, -2.243, 1.15, 0.203, 0.014)
  for (let j = 0; j < 3; j++) c.box(steel, 0, 0.36 + j * 0.061, -2.255, 1.14, 0.013, 0.018, 0.23)
  c.box(ivory, 0, 0.491, 2.226, 0.338, 0.164, 0.018)
  c.box(ivory, 0, 0.435, -2.27, 0.323, 0.154, 0.014)
  c.box(tire, 0, 0.263, 0, 1.77, 0.132, 3.57)
  for (const side of [-1, 1]) {
    c.box(
      ivory,
      0.593 * side,
      0.606,
      -2.225,
      0.413,
      0.082,
      0.048,
      0.136,
      parked ? 0 : 1,
      0,
      -0.142 * side,
    )
    c.box(
      0xd42a19,
      0.605 * side,
      0.756,
      2.2,
      0.406,
      0.104,
      0.04,
      0.144,
      parked ? 0 : 2,
      0,
      0.11 * side,
    )
    c.box(steel, 0.912 * side, 0.748, 0.883, 0.026, 0.026, 0.176, 0.26)
    c.box(steel, 0.915 * side, 0.739, -0.044, 0.025, 0.029, 0.172, 0.26)
    c.box(tire, 0.929 * side, 0.577, 0.137, 0.008, 0.596, 0.013, 0.59, 0, 0.032)
    c.box(tire, 0.924 * side, 0.354, 0.017, 0.024, 0.038, 2.36)
    c.box(steel, 0.841 * side, 0.882, 0.314, 0.027, 0.025, 2.52, 0.259, 0, -0.029)
    c.box(
      tire,
      0.828 * side,
      (h + 0.866) / 2,
      0.183,
      0.033,
      h - 0.888,
      0.115,
      0.264,
      0,
      -0.093,
      0,
      side * 0.047,
    )
    // A- and C-pillars wrap into the beltline and roof.
    const trim = (front: number, back: number, half: number, depth: number) => {
      const rise = h - 0.95,
        run = back - front
      c.box(
        color,
        half * side,
        0.895 + rise * 0.5,
        (front + back) * 0.5,
        0.073,
        Math.hypot(rise, run),
        depth,
        0.238,
        0,
        Math.atan2(run, rise),
        0,
        side * 0.055,
      )
    }
    trim(-1.042, -0.392, 0.801, 0.082)
    trim(wagon ? 1.944 : 1.68, wagon ? 1.52 : 0.94, 0.807, 0.125)
    if (wagon) c.box(tire, 0.832 * side, 1.18, 1.074, 0.021, 0.584, 0.082, 0.245)
    c.box(tire, 0.515 * side, 0.277, 2.188, 0.549, 0.096, 0.056)
    c.box(steel, 0.559 * side, 0.266, 2.224, 0.224, 0.051, 0.032, 0.203)
    c.box(0x861c1a, 0.791 * side, 0.751, 2.129, 0.193, 0.097, 0.109, 0.175, 0, 0, 0.69 * side)
    c.box(ivory, 0.601 * side, 0.744, 2.221, 0.269, 0.021, 0.01, 0.19)
    c.oval(color, 0.933 * side, 0.964, -0.786, 0.244, 0.133, 0.141, 0.235)
    for (const z of [-1.42, 1.36]) {
      c.add(roundTire, tire, 0.828 * side, 0.334, z, 1, 1, 1, 0.696, 0, 0, 0, Math.PI / 2)
      c.pole(steel, 0.95 * side, 0.334, z, 0.471, 0.013, 'x')
      c.pole(dark, 0.961 * side, 0.334, z, 0.359, 0.012, 'x')
      for (const a of [0, 1.047, 2.094]) {
        c.box(steel, 0.973 * side, 0.334, z, 0.014, 0.385, 0.048, 0.29, 0, a)
      }
    }
  }
  return new Fleet(parked ? 'Curbside parking' : 'District traffic', c, 307)
}

// Tapered cloth profiles keep cuffs, hems and backpack straps distinct
// at pedestrian height without per-person skeletons or texture uploads.
function cloth(rings: number[][]) {
  return new T.LatheGeometry(
    rings.map(([radius, y]) => new T.Vector2(radius, y)),
    12,
  )
}
function commuter(coat: number, skin: number, hair: number, style: number) {
  const body = new StreetKit()
  body.add(
    cloth([
      [0.015, 0.901],
      [0.204, 0.905],
      [0.198, 0.925],
      [0.214, 0.962],
      [0.193, 1.064],
      [0.21, 1.26],
      [0.227, 1.329],
      [0.179, 1.413],
      [0.047, 1.464],
    ]),
    coat,
    0,
    0,
    0,
    1,
    1,
    0.733,
    0.789,
  )
  body.box(dark, 0, 1.199, -0.149, 0.012, 0.48, 0.007, 0.56)
  body.pole(skin, 0, 1.469, 0, 0.109, 0.151)
  body.oval(skin, 0, 1.614, -0.026, 0.184, 0.239, 0.221, 0.71)
  body.oval(skin, 0, 1.574, -0.068, 0.133, 0.147, 0.118, 0.699)
  body.oval(skin, 0, 1.599, -0.133, 0.033, 0.065, 0.041, 0.718)
  body.oval(hair, 0, 1.681, -0.003, 0.203, 0.15, 0.223, 0.829)
  body.oval(hair, 0, 1.63, 0.052, 0.176, 0.177, 0.104, 0.826)
  if (style === 0) {
    body.oval(coat, 0, 1.694, -0.014, 0.221, 0.153, 0.237, 0.746)
    body.oval(coat, 0, 1.663, -0.122, 0.195, 0.019, 0.158, 0.761)
  } else if (style === 1) body.oval(hair, 0, 1.59, 0.089, 0.133, 0.252, 0.115, 0.8)
  else if (style === 2) body.oval(hair, 0, 1.711, 0.039, 0.241, 0.173, 0.232, 0.88)
  body.box(tire, 0, 1.619, -0.138, 0.041, 0.01, 0.013)
  for (const d of [-1, 1]) {
    body.oval(skin, d * 0.087, 1.592, -0.013, 0.035, 0.064, 0.048, 0.719)
    body.oval(glass, d * 0.042, 1.611, -0.131, 0.078, 0.049, 0.024, 0.21)
    body.box(tire, d * 0.079, 1.616, -0.076, 0.012, 0.013, 0.116)
    body.oval(dark, d * 0.128, 1.27, -0.059, 0.048, 0.337, 0.211)
  }
  body.oval(coat, 0, 1.42, 0.066, 0.329, 0.151, 0.267, 0.74)
  body.add(
    cloth([
      [0.044, 0.995],
      [0.141, 1.02],
      [0.165, 1.182],
      [0.144, 1.345],
      [0.122, 1.392],
      [0.023, 1.398],
    ]),
    dark,
    0,
    0,
    0.17,
    1,
    1,
    0.642,
    0.789,
  )
  body.box(0x424345, 0, 1.122, 0.248, 0.193, 0.141, 0.037, 0.769)
  body.box(steel, 0, 1.184, 0.269, 0.17, 0.006, 0.008)
  const arm = new StreetKit()
  arm.add(
    cloth([
      [0.019, -0.565],
      [0.049, -0.565],
      [0.062, -0.525],
      [0.066, -0.431],
      [0.079, -0.353],
      [0.074, -0.307],
      [0.08, -0.237],
      [0.087, -0.072],
      [0.071, 0.011],
      [0.018, 0.042],
    ]),
    coat,
    0,
    0,
    0,
    1,
    1,
    1.159,
    0.753,
    0,
    0.091,
  )
  arm.pole(dark, 0, -0.565, -0.054, 0.109, 0.044)
  arm.oval(skin, 0, -0.625, -0.066, 0.078, 0.158, 0.109, 0.72)
  return [new Fleet('Sidewalk visitors', body), new Fleet('Coat sleeves', arm)]
}

function trousers() {
  const leg = new StreetKit()
  leg.add(
    cloth([
      [0.052, -0.793],
      [0.063, -0.746],
      [0.067, -0.683],
      [0.073, -0.667],
      [0.082, -0.53],
      [0.077, -0.43],
      [0.083, -0.418],
      [0.077, -0.377],
      [0.089, -0.352],
      [0.099, -0.145],
      [0.096, 0.076],
    ]),
    0x303948,
    0,
    0,
    0,
    1,
    1,
    1.138,
    0.853,
  )
  leg.oval(tire, 0, -0.811, -0.032, 0.134, 0.133, 0.285, 0.691)
  leg.oval(0xa2a3a5, 0, -0.858, -0.043, 0.137, 0.049, 0.287)
  return new Fleet('Walking stride', leg)
}

function occlusion(scene: T.Scene, count: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const ramp = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  ramp.addColorStop(0, '#000e')
  ramp.addColorStop(0.51, '#000b')
  ramp.addColorStop(1, '#0000')
  ctx.fillStyle = ramp
  ctx.fillRect(0, 0, 64, 64)
  const m = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: new T.CanvasTexture(canvas),
      polygonOffset: true,
      polygonOffsetUnits: -1,
    }),
    count,
  )
  m.name = 'Street contact shadows'
  m.frustumCulled = false
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(m)
  return m
}

export function cityTraffic(scene: T.Scene, roads: Road[]) {
  const routes = circuits(roads),
    rand = random(82323)
  const palette = [0xdedfdc, 0x202529, 0x8b959b, 0x853329, 0x264360, 0xc4c5c1]
  const motorists = palette.map((p, i) => automobile(p, i % 2 === 0, false))
  const parked = palette.map((p, i) => automobile(p, i % 2 === 1, true))
  const visitors = [
    commuter(0x32444c, 0xa46441, 0x171612, 0),
    commuter(0xbc6631, 0xd89e74, 0x452b1e, 1),
    commuter(0x84413e, 0x6a4332, 0x171311, 2),
    commuter(0x363442, 0xe4bda3, 0xa17848, 3),
  ]
  const legs = trousers()
  const motion = [...motorists, ...visitors.flat(), legs]
  const feet = new T.Matrix4(),
    pose = new T.Matrix4(),
    rotation = new T.Euler(0, 0, 0, 'YXZ')
  const carShadow = new T.Vector3(3.1, 1, 6.6),
    footShadow = new T.Vector3(0.918, 1, 1.07)
  function ground(p: Frame, sign: number, lift: number) {
    const { x, z, dx, dz } = p
    const pitch =
      Math.atan2(terrainHeight(x + dx, z + dz) - terrainHeight(x - dx, z - dz), 2) * sign
    const roll = Math.atan2(terrainHeight(x - dz, z + dx) - terrainHeight(x + dz, z - dx), 2) * sign
    rotation.set(pitch, heading(p, sign), roll)
    return pose.makeRotationFromEuler(rotation).setPosition(x, terrainHeight(x, z) + lift, z)
  }
  const pedestrians: {
    road: Road
    side: number
    delay: number
    index: number
    speed: number
    height: number
  }[] = []
  const stationary: T.Matrix4[] = []
  function park(frame: Frame, sign: number) {
    const m = ground(frame, sign, 0.036)
    parked[Math.floor(rand() * parked.length)].park(m)
    stationary.push(m.clone().scale(carShadow))
  }
  for (const road of roads) {
    const room = road.length - road.begin.inset - road.end.inset
    if (room < 50) continue
    for (const sign of [-1, 1]) {
      if (road.width >= 14.6)
        for (let t = 22; t < room - 20; t += 9) {
          if (rand() < 0.29)
            park(road.frame(t + road.begin.inset, sign * (road.width / 2 - 1.528)), sign)
        }
      if (rand() > 0.56 && road.name !== 'BROAD ST') continue
      pedestrians.push({
        road,
        side: sign * (road.width / 2 + 1.623 + rand() * 0.38),
        delay: rand() * room * 2,
        index: Math.floor(rand() * visitors.length),
        speed: 1.02 + rand() * 0.55,
        height: 0.921 + rand() * 0.142,
      })
    }
  }
  for (const row of parkingRows) {
    for (let i = 0; i < row.count; i++) {
      if (rand() > 0.75) continue
      const east = lotEast - (i + 0.5) * stallWidth + (rand() - 0.5) * 0.245
      const south = row.south + (rand() - 0.5) * 0.5
      park(
        { x: east * cos30 - south * 0.5, z: east * 0.5 + south * cos30, dx: 0.5, dz: -cos30 },
        rand() > 0.38 ? 1 : -1,
      )
    }
  }
  const capacity = routes.reduce((n, r) => n + r.cars.length, 0)
  for (const group of motorists) group.mount(scene, capacity)
  for (const group of parked) group.mount(scene)
  for (const group of [...visitors.flat(), legs]) group.mount(scene, pedestrians.length * 2)
  const shadow = occlusion(scene, capacity + pedestrians.length + stationary.length)
  const pos = new T.Vector3(),
    dir = new T.Vector3()
  const rel = new T.Matrix4()
  let lastTime = 0
  return (t: number, camera: T.Camera, quality: number) => {
    const dt = T.MathUtils.clamp(t - lastTime, 0, 0.1)
    lastTime = t
    const scale = [0.5, 0.75, 1, 1.45][quality]
    const { x, y, z } = camera.position
    const near = (px: number, py: number, pz: number, radius: number) =>
      (px - x) ** 2 + ((py - y) * 0.65) ** 2 + (pz - z) ** 2 < (radius * scale) ** 2
    for (const group of parked) group.refresh(camera, quality)
    for (const group of motion) group.refresh(camera, quality, true)
    shadow.count = 0
    for (const m of stationary) {
      const a = m.elements
      if (near(a[12], a[13], a[14], 301)) shadow.setMatrixAt(shadow.count++, m)
    }
    for (const route of routes) {
      advance(route, t, dt)
      for (const car of route.cars) {
        const u = car.at / route.length
        route.curve.getPointAt(u, pos)
        if (!near(pos.x, 22, pos.z, 343)) continue
        route.curve.getTangentAt(u, dir)
        const m = ground({ x: pos.x, z: pos.z, dx: dir.x, dz: dir.z }, 1, 0.038)
        motorists[car.paint].move(m)
        shadow.setMatrixAt(shadow.count++, m.scale(carShadow))
      }
    }
    for (const { road, delay, side, index, speed, height } of pedestrians) {
      const from = road.begin.inset + 6
      const span = road.length - road.end.inset - 6 - from
      const travel = (delay + speed * t) % (2 * span),
        sign = travel < span ? 1 : -1
      const frame = road.frame(from + (sign === 1 ? travel : 2 * span - travel), side)
      if (!near(frame.x, 23, frame.z, 168)) continue
      const step = Math.sin(t * speed * 4.83 + delay)
      const [torso, arms] = visitors[index]
      const py = terrainHeight(frame.x, frame.z) + 0.163
      shadow.setMatrixAt(shadow.count++, ground(frame, sign, 0.165).scale(footShadow))
      feet
        .makeRotationY(heading(frame, sign))
        .scale(pos.setScalar(height))
        .setPosition(frame.x, py - 0.047 * step * step, frame.z)
      torso.move(feet)
      for (const s of [-1, 1]) {
        rel.makeRotationX(step * 0.37 * s).setPosition(0.096 * s, 0.885, 0.005)
        legs.move(pose.multiplyMatrices(feet, rel))
        rel.makeRotationX(-step * 0.32 * s).setPosition(0.223 * s, 1.362, 0)
        arms.move(pose.multiplyMatrices(feet, rel))
      }
    }
    shadow.instanceMatrix.needsUpdate = true
  }
}
