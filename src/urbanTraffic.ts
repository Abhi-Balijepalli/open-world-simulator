import * as T from 'three'
import { Fleet, heading, steel, StreetKit, type Frame } from './urbanKit'
import { parkingRows, lotEast, stallWidth, type Road } from './urbanNetwork'
import { cos30 } from './elevation'
import { circuits, advance } from './urbanRoutes'
import { cameraSweep, type CarBody } from './trafficCamera'
import { random, terrainHeight } from './world'
import { walkCycle, stride, kneeFlex } from './urbanStride'

import { coupePanels } from './urbanCoupe'
import { automobile, rollingWheel, mountWheels, brakeBar } from './urbanVehicles'
import { companion, dress, profile, wardrobe, denim } from './urbanWalkers'

const tire = 0x17191d
// Tapered cloth profiles keep cuffs, hems and backpack straps distinct
// at pedestrian height without per-person skeletons or texture uploads.
function cloth(rings: number[][]) {
  return new T.LatheGeometry(
    rings.map(([radius, y]) => new T.Vector2(radius, y)),
    12,
  )
}
function commuter(index: number) {
  const body = new StreetKit(),
    far = new StreetKit(),
    arm = new StreetKit()
  const { skin, coat, trim } = wardrobe[index]
  dress(body, index, false)
  dress(far, index, true)
  arm.add(
    profile(
      [
        [0.039, -0.546, 0.043, -0.089],
        [0.052, -0.52, 0.06, -0.082],
        [0.058, -0.48, 0.066, -0.073],
        [0.064, -0.383, 0.076, -0.032],
        [0.068, -0.319, 0.083, -0.01],
        [0.061, -0.284, 0.078, 0],
        [0.071, -0.259, 0.084, 0.003],
        [0.078, -0.071, 0.09],
        [0.076, 0.016, 0.089],
        [0.048, 0.058, 0.053],
        [0.0001, 0.077, 0.0001],
      ],
      10,
    ),
    coat,
    0,
    0,
    0,
    1,
    1,
    1,
    0.84,
  )
  arm.pole(trim, 0, -0.544, -0.089, 0.097, 0.041)
  arm.oval(skin, 0, -0.611, -0.109, 0.062, 0.151, 0.094, 0.71)
  arm.oval(skin, 0, -0.608, -0.147, 0.033, 0.077, 0.035, 0.73)
  return [new Fleet('Sidewalk visitors', body, 270, false, far), new Fleet('Coat sleeves', arm)]
}

function trousers(fabric: number, shoeColor: number) {
  const thigh = new StreetKit(),
    calf = new StreetKit(),
    shoe = new StreetKit()
  thigh.add(
    cloth([
      [0.0001, -0.474],
      [0.041, -0.465],
      [0.077, -0.429],
      [0.079, -0.401],
      [0.086, -0.385],
      [0.083, -0.377],
      [0.089, -0.352],
      [0.092, -0.145],
      [0.093, -0.018],
      [0.082, 0.04],
      [0.051, 0.066],
      [0.0001, 0.08],
    ]),
    fabric,
    0,
    0,
    0,
    1,
    1,
    1.04,
    0.853,
  )
  calf.add(
    cloth([
      [0.052, -0.393],
      [0.063, -0.336],
      [0.067, -0.283],
      [0.073, -0.267],
      [0.082, -0.153],
      [0.078, -0.031],
      [0.077, 0.017],
      [0.029, 0.084],
    ]),
    fabric,
    0,
    0,
    0,
    1,
    1,
    1.01,
    0.853,
  )
  shoe.oval(shoeColor, 0, 0.004, -0.032, 0.134, 0.122, 0.285, 0.691)
  shoe.add(
    profile(
      [
        [0.006, -0.081, 0.015],
        [0.065, -0.079, 0.143],
        [0.068, -0.049, 0.147],
        [0.055, -0.04, 0.127],
      ],
      10,
    ),
    0x979894,
    0,
    0,
    -0.037,
    1,
    1,
    1,
    0.82,
  )
  for (let i = 0; i < 3; i++)
    shoe.box(steel, 0, 0.056 - i * 0.006, -0.05 - i * 0.019, 0.081, 0.005, 0.006)
  return [
    new Fleet('Trouser legs', thigh),
    new Fleet('Lower legs', calf),
    new Fleet('Walking shoes', shoe),
  ]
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

function grandTourer(color: number, parked: boolean) {
  const body = (distant: boolean) => {
    const kit = new StreetKit()
    for (const { mesh, tint, roughness, finish } of coupePanels(color, parked, distant)) {
      kit.add(mesh, tint, 0, 0, 0, 1, 1, 1, roughness, finish)
    }
    return kit
  }
  return new Fleet(
    parked ? 'Curbside parking' : 'District traffic',
    body(false),
    307,
    false,
    body(true),
  )
}

function vehicleKind(paint: number, parked: boolean): CarBody {
  if (paint === 2 || paint === 5) return 'coupe'
  return paint % 2 === Number(parked) ? 'utility' : 'sedan'
}

let probe: (eye: T.Vector3, desired: T.Vector3, elapsed?: number) => number = () => Infinity
/** Supply elapsed before drawing traffic to check the upcoming frame. */
export function trafficCameraDistance(eye: T.Vector3, desired: T.Vector3, elapsed?: number) {
  return probe(eye, desired, elapsed)
}

export function cityTraffic(scene: T.Scene, roads: Road[], walks: Road[]) {
  const routes = circuits(roads),
    rand = random(82323)
  const palette = [0xdedfdc, 0x202529, 0xcd6828, 0x853329, 0x264360, 0x4780a7]
  const cars = (still: boolean) =>
    palette.map((p, i) => {
      const kind = vehicleKind(i, still)
      return kind === 'coupe' ? grandTourer(p, still) : automobile(p, kind === 'utility', still)
    })
  const motorists = cars(false)
  const parked = cars(true)
  const visitors = wardrobe.map((_, i) => commuter(i))
  const legs = [trousers(denim[0], tire), trousers(denim[1], 0x794936)]
  const wheels = rollingWheel(),
    brakes = brakeBar()
  const motion = [wheels, brakes, ...motorists, ...visitors.flat(), ...legs.flat()]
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
  const stationary: { chassis: T.Matrix4; shadow: T.Matrix4; kind: CarBody }[] = []
  let lastVariant = -1
  function park(frame: Frame, sign: number) {
    const m = ground(frame, sign, 0.036)
    const variant = Math.floor(rand() * parked.length)
    // Keep the deterministic seed while avoiding matching parked pairs.
    const previous = stationary.at(-1)?.chassis.elements
    const repeated =
      variant === lastVariant &&
      previous &&
      Math.hypot(frame.x - previous[12], frame.z - previous[14]) < 12
    lastVariant = repeated ? (variant + 1) % parked.length : variant
    parked[lastVariant].park(m)
    mountWheels(wheels, m, frame.x, true)
    stationary.push({
      chassis: m.clone(),
      shadow: m.clone().scale(carShadow),
      kind: vehicleKind(lastVariant, true),
    })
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
  // Some visitors walk together, with different stature, stride and coat.
  // A separate stream keeps the original parking and route choices stable.
  const companions = random(3316)
  for (const person of pedestrians.slice()) {
    const main = /BROAD|DENNY|5TH AVE N|MERCER|1ST AVE/.test(person.road.name)
    if (companions() > (main ? 0.58 : 0.14)) continue
    const side = Math.sign(person.side)
    person.side = side * (person.road.width * 0.5 + 1.365)
    pedestrians.push({
      ...person,
      side: side * (person.road.width * 0.5 + 2.131),
      index: companion(person.index, companions()),
      delay: person.delay + companions() * 0.868 + 0.14,
      height: 0.88 + companions() * 0.171,
    })
  }
  for (const road of walks) {
    const count = Math.max(2, Math.floor(road.length / 21))
    const speed = 1.12 + companions() * 0.31
    for (let i = 0; i < count; i++) {
      pedestrians.push({
        road,
        side: 0.431 + 0.241 * companions(),
        delay: (2 * (road.length - 12) * (i + companions() * 0.381)) / count,
        speed,
        index: Math.floor(companions() * visitors.length),
        height: 0.88 + 0.193 * companions(),
      })
    }
  }
  const capacity = routes.reduce((n, r) => n + r.cars.length, 0)
  wheels.mount(scene, 4 * capacity)
  brakes.mount(scene, capacity)
  for (const group of motorists) group.mount(scene, capacity)
  for (const group of parked) group.mount(scene)
  for (const group of [...visitors.flat(), ...legs.flat()])
    group.mount(scene, pedestrians.length * 2)
  const shadow = occlusion(scene, capacity + pedestrians.length + stationary.length)
  const dir = new T.Vector3(),
    pedestrianScale = new T.Vector3()
  const rel = new T.Matrix4(),
    shoulders = new T.Matrix4()
  const moving = routes.flatMap((route) =>
    route.cars.map((car) => ({
      route,
      car,
      kind: vehicleKind(car.paint, false),
      pos: new T.Vector3(),
      chassis: new T.Matrix4(),
      ready: false,
    })),
  )
  // Chase runs before display. Share one traffic step between them and build
  // a road-aligned pose lazily, only if a car is visible or near the camera.
  let lastTime: number | undefined
  function advanceTraffic(t: number) {
    if (lastTime === t) return
    const dt = T.MathUtils.clamp(t - (lastTime ?? 0), 0, 0.1)
    lastTime = t
    for (const route of routes) advance(route, t, dt)
    for (const item of moving) {
      item.route.curve.getPointAt(item.car.at / item.route.length, item.pos)
      item.ready = false
    }
  }
  function chassis(item: (typeof moving)[number]) {
    if (!item.ready) {
      const { route, car, pos } = item
      route.curve.getTangentAt(car.at / route.length, dir)
      item.chassis.copy(ground({ x: pos.x, z: pos.z, dx: dir.x, dz: dir.z }, 1, 0.038))
      item.ready = true
    }
    return item.chassis
  }
  const sweep = cameraSweep()
  probe = (eye, desired, elapsed = lastTime ?? 0) => {
    advanceTraffic(elapsed)
    sweep.begin(eye, desired)
    for (const item of stationary) {
      const a = item.chassis.elements
      if (sweep.near(a[12], a[14])) sweep.check(item.chassis, item.kind)
    }
    for (const item of moving) {
      if (sweep.near(item.pos.x, item.pos.z)) sweep.check(chassis(item), item.kind)
    }
    return sweep.distance
  }
  return (t: number, camera: T.Camera, quality: number) => {
    advanceTraffic(t)
    const scale = [0.5, 0.75, 1, 1.45][quality]
    const { x, y, z } = camera.position
    const near = (px: number, py: number, pz: number, radius: number) =>
      (px - x) ** 2 + ((py - y) * 0.65) ** 2 + (pz - z) ** 2 < (radius * scale) ** 2
    for (const group of parked) group.refresh(camera, quality, true)
    for (const group of motion) group.refresh(camera, quality, true)
    shadow.count = 0
    for (const item of stationary) {
      const a = item.shadow.elements
      if (near(a[12], a[13], a[14], 301)) shadow.setMatrixAt(shadow.count++, item.shadow)
    }
    for (const item of moving) {
      const { pos, car } = item
      if (!near(pos.x, 22, pos.z, 343)) continue
      const m = chassis(item)
      motorists[car.paint].move(m)
      mountWheels(wheels, m, -car.at / 0.339, false)
      if (car.braking) brakes.move(m)
      shadow.setMatrixAt(shadow.count++, pose.copy(m).scale(carShadow))
    }
    for (const { road, delay, side, index, speed, height } of pedestrians) {
      const from = road.begin.inset + 6
      const span = road.length - road.end.inset - 6 - from
      const travel = (delay + speed * t) % (2 * span),
        sign = travel < span ? 1 : -1
      const turnDistance = Math.min(travel, Math.abs(span - travel), 2 * span - travel)
      const lateral = road.walkLift ? side * sign * Math.min(1, turnDistance / 1.12) : side
      const frame = road.frame(from + (sign === 1 ? travel : 2 * span - travel), lateral)
      if (!near(frame.x, 23, frame.z, 168)) continue
      const [torso, arms] = visitors[index]
      const [thighs, calves, shoes] = legs[index % legs.length]
      const { fit } = wardrobe[index]
      const lift = road.walkLift ? road.walkLift + 0.005 : 0.156
      const py = terrainHeight(frame.x, frame.z) + lift
      const phase = (delay + speed * t) / (stride * height) + (index % 2) * 0.33
      const hip = walkCycle(phase).hip
      shadow.setMatrixAt(shadow.count++, ground(frame, sign, lift + 0.009).scale(footShadow))
      const slope = rotation.x
      const pivot = 0.5 * Math.PI * Math.max(0, 1 - turnDistance / 0.81) ** 2
      const yaw =
        heading(frame, sign) +
        pivot * Math.sign(span - travel) * (travel < span * 0.5 || travel > 1.5 * span ? -1 : 1)
      feet
        .makeRotationY(yaw)
        .scale(pedestrianScale.set(height * fit, height, height))
        .setPosition(frame.x, py, frame.z)
      const twist = 0.063 * Math.cos(2 * Math.PI * phase)
      rel
        .makeRotationFromEuler(rotation.set(-0.053, twist, 0.011 * Math.sin(phase * 2 * Math.PI)))
        .setPosition(0.014 * Math.sin(phase * 2 * Math.PI), hip - 0.885, 0.044)
      torso.move(shoulders.multiplyMatrices(feet, rel))
      for (const s of [-1, 1]) {
        const { forward, ankle, swing } = walkCycle(phase + (s < 0 ? 0.5 : 0))
        const level = ankle + forward * Math.tan(slope)
        const gait = kneeFlex(hip - level, forward)
        rel.makeRotationX(gait.thigh).setPosition(0.097 * s, hip, 0)
        thighs.move(pose.multiplyMatrices(feet, rel))
        rel.makeRotationX(gait.calf).setPosition(0.097 * s, hip - gait.kneeDown, -gait.kneeForward)
        calves.move(pose.multiplyMatrices(feet, rel))
        rel
          .makeRotationX(slope - 0.51 * Math.sin(2 * swing * Math.PI) * Math.sin(Math.PI * swing))
          .setPosition(0.097 * s, level, -forward)
        shoes.move(pose.multiplyMatrices(feet, rel))
        rel
          .makeRotationFromEuler(rotation.set(-0.107 - 0.79 * forward, 0, s * 0.082))
          .setPosition(0.203 * s, 1.329, 0)
        arms.move(pose.multiplyMatrices(shoulders, rel))
      }
    }
    shadow.instanceMatrix.needsUpdate = true
  }
}
