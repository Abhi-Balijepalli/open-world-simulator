import { marketWalkers } from './marketWalkers.ts'
import * as T from 'three'
import { interbayParking } from './balmerYard.ts'
import { aquariumWalkers } from './aquariumWalkers.ts'
import { elliottWalkers } from './elliottBayPark.ts'
import { Fleet, steel, StreetKit, type Frame } from './urbanKit'
import { parkingRows, lotEast, stallWidth, type Road } from './urbanNetwork'
import { cos30 } from './elevation'
import { circuits, advance } from './urbanRoutes'
import { shopTraffic } from './shopTraffic'
import { neighborhoodWalks, walkerBudget } from './neighborhoodWalks'
import type { Building } from './buildings'
import { trafficView } from './trafficView'
import { cameraSweep, type CarBody } from './trafficCamera'
import { streetCars } from './streetTargets.ts'
import { random } from './world'
import { pavementHeight, pavementKind } from './urbanSurface'
import type { StreetEmitter } from './streetParticles'
import {
  walkCycle,
  walkPose,
  pavedLane,
  shoeContact,
  heelStrike,
  stride,
  kneeFlex,
  femur,
  shin,
} from './urbanStride'

import { coupePanels } from './urbanCoupe'
import {
  automobile,
  rollingWheel,
  mountWheels,
  brakeBar,
  vehiclePose,
  TireTravel,
  tireGap,
  wheelbase,
} from './urbanVehicles'
import { companion, dress, profile, wardrobe, denim } from './urbanWalkers'
import { passingOffset } from './urbanPassing'
import { curbPassing } from './curbPassing'
import type { Patch } from './curbClutter'
import { reactions, braceFoot } from './pedestrianReaction'
import { districtMotors } from './flightAudio'

const tire = 0x17191d
// Tapered cloth profiles keep cuffs, hems and backpack straps distinct
// at pedestrian height without per-person skeletons or texture uploads.
function cloth(rings: number[][]) {
  return new T.LatheGeometry(
    rings.map(([radius, y]) => new T.Vector2(radius, y)),
    12,
  )
}
// A shared cloth dye changes only jacket and sleeve vertices. The four
// original materials, hair, accessories and skin stay intact.
const coats = [
  0xa26355, 0x314e70, 0x849a8c, 0x5c535c, 0xd8b160, 0x3b3939, 0x334638, 0x914e6e, 0x8c8778,
  0x2c6972, 0xa5bac8, 0x827493, 0x803d3a, 0xca7847, 0xc2b49e, 0x4d5962,
]
const original = new T.Color(0xffffff)
const dyes = wardrobe.map(({ coat }) => {
  const base = new T.Color(coat)
  return coats.map((color) => {
    const c = new T.Color(color)
    return c.setRGB(c.r / base.r, c.g / base.g, c.b / base.b)
  })
})
function commuter(index: number) {
  const { skin, coat, trim } = wardrobe[index]
  const body = new StreetKit(coat),
    far = new StreetKit(coat),
    arm = new StreetKit(coat)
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
  // Roll the vamp back toward the ankle. The outsole remains flat from
  // the heel to the ball of the foot, matching the contact samples.
  shoe.add(
    profile(
      [
        [0.064, -0.054, 0.142, -0.036],
        [0.066, -0.024, 0.142, -0.036],
        [0.061, -0.004, 0.129, -0.028],
        [0.055, 0.031, 0.096, 0.006],
        [0.049, 0.064, 0.064, 0.009],
        [0.048, 0.071, 0.049, 0.011],
      ],
      12,
    ),
    shoeColor,
    0,
    0,
    0,
    1,
    1,
    1,
    0.73,
  )
  shoe.add(
    profile(
      [
        [0.006, -0.081, 0.015],
        [0.065, -0.079, 0.143],
        [0.068, -0.067, 0.147],
      ],
      12,
    ),
    0x292929,
    0,
    0,
    -0.037,
    1,
    1,
    1,
    0.9,
  )
  shoe.add(
    profile(
      [
        [0.068, -0.067, 0.147],
        [0.068, -0.05, 0.147],
        [0.065, -0.045, 0.138],
      ],
      12,
    ),
    0x99968c,
    0,
    0,
    -0.037,
    1,
    1,
    1,
    0.82,
  )
  for (let i = 0; i < 3; i++)
    shoe.box(steel, 0, 0.057 - i * 0.014, -0.043 - i * 0.022, 0.075, 0.005, 0.007)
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

// The two utility paints share one white shell with per-instance colour,
// freeing a prototype for the sanitation fleet at both detail levels. Select
// trucks only after assigning parking and routes, without another random draw.
function vehicles(still: boolean) {
  const palette = [0xdedfdc, 0x202529, 0xcd6828, 0x853329, 0x264360, 0x4780a7]
  const pickup = automobile(0xf0f1e8, true, still, 'pickup')
  const utility = automobile(0xffffff, true, still, 'tinted')
  const choices = palette.map((p, i) => {
    const kind = vehicleKind(i, still)
    const body =
      kind === 'utility'
        ? utility
        : kind === 'coupe'
          ? grandTourer(p, still)
          : automobile(p, false, still)
    return { kind, body, dye: kind === 'utility' ? new T.Color(p) : undefined }
  })
  const truck = { kind: 'pickup' as const, body: pickup, dye: undefined }
  const groups = [...new Set(choices.map(({ body }) => body)), pickup]
  return {
    groups,
    paintCount: palette.length,
    choose: (paint: number, order: number) => (order % 37 === 8 ? truck : choices[paint]),
    mount(scene: T.Scene, capacity: (body: Fleet) => number) {
      for (const group of groups) {
        const first = scene.children.length
        group.mount(scene, capacity(group))
        // Install dye before the first native material compilation.
        if (group === utility)
          for (const m of scene.children.slice(first))
            if (m instanceof T.InstancedMesh) m.setColorAt(0, original)
      }
    },
  }
}

let probe: (eye: T.Vector3, desired: T.Vector3, elapsed?: number) => number = () => Infinity
/** Supply elapsed before drawing traffic to check the upcoming frame. */
export function trafficCameraDistance(eye: T.Vector3, desired: T.Vector3, elapsed?: number) {
  return probe(eye, desired, elapsed)
}

const gaps = { feet: 0, tires: 0, maxFootGap: 0, maxTireGap: 0 }

/** Largest absolute sole and tread clearances in metres for planted feet
 * and rolling wheels within 70 metres of the latest display camera. */
export function trafficContacts() {
  return { ...gaps }
}

const empty = { eligibleLinks: 0, walkedLinks: 0, streetNames: 0, sidewalkKm: 0, population: 0 }
let coverage = { ...empty, active: 0, near70: 0 }

/** Mapped extension only for the static totals. Per-frame counts include
 * the existing campus and shopping crews within the display camera's range. */
export function pedestrianCoverage() {
  return { ...coverage }
}

let crowd = reactions([], pavementHeight)

/** Visible targets in the last traffic frame, in world metres at pavement level. */
export function pedestrianTargets() {
  return crowd.targets
}

export function strikePedestrian(
  target: ReturnType<typeof pedestrianTargets>[number],
  dx: number,
  dz: number,
  power: number,
) {
  return crowd.strike(target, dx, dz, power)
}

export function resetPedestrians() {
  crowd.reset()
}

export function cityTraffic(
  scene: T.Scene,
  roads: Road[],
  walks: Road[],
  emit?: StreetEmitter,
  buildings?: Building[],
  areas: readonly Patch[] = [],
) {
  const reactionsHere = reactions(buildings ?? [], pavementHeight)
  crowd = reactionsHere
  const routes = circuits(roads),
    rand = random(82323)
  const motorists = vehicles(false)
  const parked = vehicles(true)
  const visitors = wardrobe.map((_, i) => commuter(i))
  const legs = [trousers(denim[0], tire), trousers(denim[1], 0x794936)]
  const wheels = rollingWheel(),
    brakes = brakeBar()
  const motion = [
    wheels,
    brakes,
    ...motorists.groups,
    ...parked.groups,
    ...visitors.flat(),
    ...legs.flat(),
  ]
  const feet = new T.Matrix4(),
    pose = new T.Matrix4(),
    rotation = new T.Euler(0, 0, 0, 'YXZ')
  const carShadow = new T.Vector3(3.1, 1, 6.6)
  const shadowPose = (m: T.Matrix4) => {
    const [x, z] = [m.elements[12], m.elements[14]]
    return pose
      .copy(m)
      .scale(carShadow)
      .setPosition(x, pavementHeight(x, z) + 0.014, z)
  }
  const soleShadow = new T.Vector3()
  const bottom = new T.Vector3()
  const legRotation = new T.Euler(0, 0, 0, 'ZXY')
  const pedestrians: {
    road: Road
    side: number
    delay: number
    index: number
    speed: number
    height: number
  }[] = []
  const stationary: (ReturnType<typeof parked.choose> & {
    chassis: T.Matrix4
    shadow: T.Matrix4
  })[] = []
  let lastVariant = -1
  function park(frame: Frame, sign: number) {
    const m = vehiclePose(new T.Matrix4(), frame, sign)
    const variant = Math.floor(rand() * parked.paintCount)
    // Keep the deterministic seed while avoiding matching parked pairs.
    const previous = stationary.at(-1)?.chassis.elements
    const repeated =
      variant === lastVariant &&
      previous &&
      Math.hypot(frame.x - previous[12], frame.z - previous[14]) < 12
    lastVariant = repeated ? (variant + 1) % parked.paintCount : variant
    mountWheels(wheels, m, frame.x, true)
    stationary.push({
      chassis: m,
      shadow: shadowPose(m).clone(),
      ...parked.choose(lastVariant, stationary.length),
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
  // Keep these choices after all the campus random draws. The districts
  // share existing meshes, suspension, camera probes and contact emitters.
  const shops = shopTraffic(visitors.length)
  for (const { frame, sign } of shops.parked) park(frame, sign)
  for (const frame of interbayParking()) park(frame, frame.sign)
  const farRoutes = new Set(shops.routes)
  routes.push(...shops.routes)
  const concrete = (x: number, z: number) => pavementKind(x, z) === 'concrete'
  const passing = curbPassing(areas, concrete)
  const campus = pedestrians.flatMap(({ road, side, ...person }) => {
    const lane = pavedLane(road, side, concrete)
    return lane ? [{ ...person, lane, bounds: undefined, offset: 0 }] : []
  })
  const neighborhoods = buildings
    ? neighborhoodWalks(
        buildings,
        shops.occupied,
        visitors.length,
        coats.length,
        scene.userData.curbFixtures,
      )
    : undefined
  coverage = { ...(neighborhoods?.info ?? empty), active: 0, near70: 0 }
  const walkers = [
    ...campus,
    ...shops.walkers,
    ...elliottWalkers(visitors.length),
    ...aquariumWalkers(visitors.length),
    ...marketWalkers(visitors.length),
  ]
  let order = 0
  const moving = routes.flatMap((route) =>
    route.cars.map((car) => ({
      route,
      car,
      range: farRoutes.has(route) ? 211 : 343,
      soundId: order + 1,
      ...motorists.choose(car.paint, order++),
      pos: new T.Vector3(),
      chassis: new T.Matrix4(),
      ready: false,
      travel: new TireTravel(car.at),
    })),
  )
  const reserve = neighborhoods ? Math.max(...walkerBudget) : 0
  const walkingCapacity = walkers.length + reserve
  const fleetStart = scene.children.length
  wheels.mount(scene, 4 * moving.length)
  brakes.mount(scene, moving.length)
  motorists.mount(scene, (group) => moving.filter(({ body }) => group === body).length)
  parked.mount(scene, (group) => stationary.filter(({ body }) => group === body).length)
  // The native instance node can upload an entire backing array. Reserve
  // only the assigned outfits plus a full stream of new arrivals per style.
  // Install dyes before pipeline compilation even at a high-altitude start.
  const first = scene.children.length
  visitors.forEach(([body, sleeves], i) => {
    const count = walkers.filter(({ index }) => index === i).length + reserve
    body.mount(scene, count)
    sleeves.mount(scene, count * 2)
  })
  for (const m of scene.children.slice(first))
    if (m instanceof T.InstancedMesh) m.setColorAt(0, original)
  legs.forEach((groups, i) => {
    const count = walkers.filter(({ index }) => index % legs.length === i).length + reserve
    for (const group of groups) group.mount(scene, count * 2)
  })
  const shadow = occlusion(scene, moving.length + 3 * walkingCapacity + stationary.length)
  const restoreTraffic = trafficView(
    scene,
    scene.children
      .slice(fleetStart)
      .filter((m): m is T.InstancedMesh => m instanceof T.InstancedMesh),
  )
  const dir = new T.Vector3(),
    pedestrianScale = new T.Vector3()
  const rel = new T.Matrix4(),
    shoulders = new T.Matrix4()
  // Chase runs before display. Share one traffic step between them and build
  // a road-aligned pose lazily, only if a car is visible or near the camera.
  let lastTime: number | undefined
  function advanceTraffic(t: number) {
    if (lastTime === t) return
    const dt = T.MathUtils.clamp(t - (lastTime ?? 0), 0, 0.1)
    lastTime = t
    shops.approach()
    for (const route of routes) advance(route, t, dt)
    for (const item of moving) {
      item.travel.advance(item.car.at, item.route.length, dt)
      item.route.curve.getPointAt(item.car.at / item.route.length, item.pos)
      item.ready = false
    }
  }
  function chassis(item: (typeof moving)[number]) {
    if (!item.ready) {
      const { route, car, pos } = item
      route.curve.getTangentAt(car.at / route.length, dir)
      vehiclePose(item.chassis, { x: pos.x, z: pos.z, dx: dir.x, dz: dir.z }, 1)
      item.ready = true
    }
    return item.chassis
  }
  const sweep = cameraSweep()
  const chaseEye = new T.Vector3()
  let probeTime: number | undefined
  probe = (eye, desired, elapsed = lastTime ?? 0) => {
    advanceTraffic(elapsed)
    chaseEye.copy(eye)
    probeTime = elapsed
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
  let displayed: number | undefined
  return (t: number, camera: T.Camera, quality: number) => {
    restoreTraffic()
    advanceTraffic(t)
    const previous = displayed ?? t
    const dt = t - previous
    displayed = t
    const scale = [0.5, 0.75, 1, 1.45][quality]
    const { x, y, z } = camera.position
    gaps.feet = gaps.tires = gaps.maxFootGap = gaps.maxTireGap = 0
    // Mirror Fleet's detail selection when sampling the actual tread.
    const detail = [26, 44, 63, 92][quality] ** 2
    const checkTire = (m: T.Matrix4, spin: number) => {
      const a = m.elements
      const planar = (a[12] - x) ** 2 + (a[14] - z) ** 2,
        dy = a[13] - y
      if (planar + dy ** 2 >= 70 ** 2) return
      gaps.tires++
      const gap = tireGap(m, spin, planar + (0.65 * dy) ** 2 < detail)
      gaps.maxTireGap = Math.max(gaps.maxTireGap, gap)
    }
    // Measure the actual contact in three dimensions. A pilot high above a
    // busy junction should never fill the nearby particle pool.
    const contact: StreetEmitter | undefined =
      emit && dt > 0 && dt <= 0.25
        ? (kind, px, py, pz, vx, vz, strength) => {
            if ((px - x) ** 2 + (py - y) ** 2 + (pz - z) ** 2 < 70 ** 2)
              emit(kind, px, py, pz, vx, vz, strength)
          }
        : undefined
    const near = (px: number, py: number, pz: number, radius: number) =>
      (px - x) ** 2 + ((py - y) * 0.65) ** 2 + (pz - z) ** 2 < (radius * scale) ** 2
    for (const group of motion) group.refresh(camera, quality, true)
    streetCars.begin(t)
    shadow.count = 0
    for (const item of stationary) {
      const a = item.chassis.elements
      if (near(a[12], a[13], a[14], item.body.range))
        item.body.move(streetCars.body(item, item.kind, item.chassis), undefined, item.dye)
      if (near(a[12], item.shadow.elements[13], a[14], 301))
        shadow.setMatrixAt(shadow.count++, item.shadow)
    }
    districtMotors.clear()
    for (const item of moving) {
      const { pos, car } = item
      if (!near(pos.x, 22, pos.z, item.range)) continue
      const m = chassis(item)
      item.body.move(streetCars.body(car, item.kind, m), undefined, item.dye)
      districtMotors.record(item.soundId, camera.position, m, item.travel.speed, item.kind)
      // Tangents a wheelbase apart give the steering angle on bends.
      const { route, travel } = item
      route.curve.getTangentAt(((car.at + wheelbase) % route.length) / route.length, dir)
      const a = m.elements
      const steer = T.MathUtils.clamp(
        Math.atan2(a[8] * dir.z - a[10] * dir.x, -a[8] * dir.x - a[10] * dir.z),
        -0.48,
        0.48,
      )
      const strength = travel.strength(steer, car.braking)
      const spray =
        contact && strength > 0 ? { emit: contact, speed: travel.speed, strength } : undefined
      mountWheels(
        wheels,
        m,
        travel.spin,
        false,
        steer,
        spray,
        travel.speed > 0.01 ? checkTire : undefined,
      )
      if (car.braking) brakes.move(m)
      shadow.setMatrixAt(shadow.count++, shadowPose(m))
    }
    // First-person and scenic views bypass the chase probe.
    const eye = probeTime === t ? chaseEye : camera.position
    coverage.active = coverage.near70 = 0
    reactionsHere.update(t)
    const nearby = neighborhoods?.stream(camera.position, t, quality)
    const count = walkers.length + (nearby?.length ?? 0)
    for (let i = 0; i < count; i++) {
      const person = i < walkers.length ? walkers[i] : nearby![i - walkers.length]
      const { delay, index, speed, height } = person
      const bounds = 'bounds' in person ? person.bounds : undefined
      if (bounds && (bounds.x - x) ** 2 + (bounds.z - z) ** 2 > (bounds.r + 145 * scale) ** 2)
        continue
      const distance = delay + speed * t
      let frame = walkPose(person, distance)
      // Streamed candidates already passed a 3D test at their own grade.
      if (!('dye' in person) && !near(frame.x, 23, frame.z, bounds ? 145 : 168)) continue
      const dye = 'dye' in person ? dyes[index][person.dye] : original
      const [torso, arms] = visitors[index]
      const [thighs, calves, shoes] = legs[index % legs.length]
      const { fit } = wardrobe[index]
      let py = pavementHeight(frame.x, frame.z)
      const detour = passing(frame, py, person)
      if (detour) {
        frame = walkPose(detour, distance)
        py = pavementHeight(frame.x, frame.z)
      }
      if (!reactionsHere.live.has(person))
        person.offset = passingOffset(frame, py, eye, camera.position, person.offset, dt)
      // A side step must still fit between poles, walls and tree wells.
      if ('dye' in person) person.offset = T.MathUtils.clamp(person.offset, -0.225, 0.225)
      const offset = detour && person.offset ? detour.limit(frame, person.offset) : person.offset
      if (offset) {
        frame.x -= frame.dz * offset
        frame.z += frame.dx * offset
        py = pavementHeight(frame.x, frame.z)
      }
      const phase = distance / (stride * height) + (index % 2) * 0.33
      const previousPhase = (delay + speed * previous) / (stride * height) + (index % 2) * 0.33
      const style = wardrobe[index].style
      const gaitHeight = walkCycle(phase).hip
      const reaction = reactionsHere.pose(
        person,
        frame,
        gaitHeight,
        style === 'cap' || style === 'bob',
      )
      if (reaction) py = reaction.y
      reactionsHere.show(person, frame.x, py, frame.z)
      const { yaw, dx, dz } = frame
      const width = height * fit
      const d2 = (frame.x - x) ** 2 + (py - y) ** 2 + (frame.z - z) ** 2
      coverage.active++
      if (d2 < 70 ** 2) coverage.near70++
      const close = d2 < 72 ** 2
      const contacts = [-1, 1].map((s) => {
        const step = phase + (s < 0 ? 0.5 : 0)
        const foot = shoeContact(
          detour ?? person,
          distance,
          step,
          offset + s * 0.097 * width,
          pavementHeight,
        )
        if (reaction) braceFoot(foot, frame, reaction, s, height, width, pavementHeight)
        const x = foot.x - frame.x,
          z = foot.z - frame.z
        const forward = (x * dx + z * dz) / height
        const across = (z * dx - x * dz) / width - 0.097 * s
        const level = (foot.y - py) / height
        const reach =
          level + Math.sqrt(Math.max(0, (femur + shin - 0.002) ** 2 - forward ** 2 - across ** 2))
        return { s, step, foot, forward, across, level, reach }
      })
      // Lower the pelvis slightly on steep grades so neither leg stretches
      // beyond the sum of its bones during double support.
      const hip = Math.min(reaction?.hip ?? gaitHeight, contacts[0].reach, contacts[1].reach)
      feet
        .makeRotationY(yaw)
        .scale(pedestrianScale.set(width, height, height))
        .setPosition(frame.x, py, frame.z)
      const twist = 0.063 * Math.cos(2 * Math.PI * phase)
      rel
        .makeRotationFromEuler(rotation.set(-0.053, twist, 0.011 * Math.sin(phase * 2 * Math.PI)))
        .setPosition(0.014 * Math.sin(phase * 2 * Math.PI), hip - 0.885, 0.044)
      if (reaction) {
        const { weight, pitch, roll, seated } = reaction
        rel.makeRotationFromEuler(
          rotation.set(-0.053 * (1 - weight) + pitch, twist * (1 - weight), roll),
        )
        // Rotate around the pelvis, not the point beneath the shoes.
        const m = rel.elements
        rel.setPosition(-0.885 * m[4], hip - 0.885 * m[5], -0.885 * m[6] + 0.044 * (1 - weight))
        if (seated > 0.01) {
          const sx = frame.x - 0.27 * dx,
            sz = frame.z - 0.27 * dz
          const grade = (u: number, v: number) =>
            Math.atan2(
              pavementHeight(sx + 0.28 * u, sz + 0.28 * v) -
                pavementHeight(sx - 0.28 * u, sz - 0.28 * v),
              0.56,
            )
          pose
            .makeRotationFromEuler(rotation.set(grade(dx, dz), yaw, grade(-dz, dx)))
            .setPosition(sx, pavementHeight(sx, sz) + 0.012, sz)
          shadow.setMatrixAt(
            shadow.count++,
            pose.scale(soleShadow.set(width * 0.94 * seated, 1, height * 1.51 * seated)),
          )
        }
      }
      torso.move(shoulders.multiplyMatrices(feet, rel), undefined, dye)
      for (const { s, step, foot, forward, across, level } of contacts) {
        const lean = Math.atan2(across, hip - level)
        const gait = kneeFlex(Math.hypot(hip - level, across), forward)
        rel
          .makeRotationFromEuler(legRotation.set(gait.thigh, 0, lean))
          .setPosition(0.097 * s, hip, 0)
        thighs.move(pose.multiplyMatrices(feet, rel))
        rel
          .makeRotationFromEuler(legRotation.set(gait.calf, 0, lean))
          .setPosition(
            0.097 * s + gait.kneeDown * Math.sin(lean),
            hip - gait.kneeDown * Math.cos(lean),
            -gait.kneeForward,
          )
        calves.move(pose.multiplyMatrices(feet, rel))
        pose
          .makeRotationFromEuler(rotation.set(foot.pitch, foot.yaw, foot.roll))
          .scale(pedestrianScale)
          .setPosition(foot.x, foot.y, foot.z)
        shoes.move(pose)
        if (foot.planted && close) {
          // The bottom ring of the outsole is centered 37 mm ahead of the ankle.
          bottom.set(0, -0.081, -0.037).applyMatrix4(pose)
          if (bottom.distanceToSquared(camera.position) < 70 ** 2) {
            gaps.feet++
            const gap = Math.abs(bottom.y - pavementHeight(bottom.x, bottom.z))
            gaps.maxFootGap = Math.max(gaps.maxFootGap, gap)
          }
        }
        // Split the contact shadow between the two feet. Each patch stays
        // on its own grade and fades as the corresponding foot lifts.
        const weight = T.MathUtils.clamp(1.8 - ((foot.y - foot.base) * 10) / height, 0.12, 1)
        pose
          .makeRotationFromEuler(rotation.set(foot.grade, foot.yaw, foot.roll))
          .setPosition(foot.x, foot.base + 0.009, foot.z)
        shadow.setMatrixAt(
          shadow.count++,
          pose.scale(soleShadow.set(width * 0.47 * weight, 1, height * 0.72 * weight)),
        )
        if (!reaction && close && contact && heelStrike(step, previousPhase + (s < 0 ? 0.5 : 0))) {
          contact(
            'foot',
            foot.heelX,
            foot.heel,
            foot.heelZ,
            foot.dx * speed,
            foot.dz * speed,
            Math.min(1, speed * height * 0.49),
          )
        }
        rel
          .makeRotationFromEuler(rotation.set(-0.107 - 0.79 * forward, 0, s * 0.082))
          .setPosition(0.203 * s, 1.329, 0)
        if (reaction) {
          const { weight, fallen, guard, armRest } = reaction
          const pitch = (-0.107 - 0.79 * forward) * (1 - weight) + guard - armRest * fallen
          const spread = s * (0.082 + 0.29 * weight + 0.36 * fallen)
          rel.makeRotationFromEuler(rotation.set(pitch, 0, spread)).setPosition(0.203 * s, 1.329, 0)
          // Limit the backswing where the hand would dip below a sloped sidewalk.
          pose.multiplyMatrices(shoulders, rel)
          bottom.set(0, -0.611, -0.109).applyMatrix4(pose)
          const gap = bottom.y - pavementHeight(bottom.x, bottom.z) - 0.065 * height
          if (gap < 0)
            rel
              .makeRotationFromEuler(rotation.set(pitch + Math.min(0.85, -gap * 2.9), 0, spread))
              .setPosition(0.203 * s, 1.329, 0)
        }
        arms.move(pose.multiplyMatrices(shoulders, rel), undefined, dye)
      }
    }
    shadow.instanceMatrix.needsUpdate = true
  }
}
