import * as T from 'three'
import { automobile, rollingWheel, vehiclePose, mountWheels } from './urbanVehicles'
import { northRoute } from './northTraffic.ts'
import { random } from './world.ts'
import { bridgeMotors } from './flightAudio'
import { braking, bridgeCars } from './streetTargets.ts'

let update: ((time: number, eye: T.Vector3) => void) | undefined
export function tickBallardTraffic(time: number, eye: T.Vector3) {
  update?.(time, eye)
}

function contactShadows(count: number) {
  const n = 32
  const pixels = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = (((i % n) + 0.5) / n) * 2 - 1
    const z = ((Math.floor(i / n) + 0.5) / n) * 2 - 1
    pixels[i * 4 + 3] = 170 * Math.max(0, 1 - x ** 4 - z ** 4)
  }
  const map = new T.DataTexture(pixels, n, n)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const m = new T.InstancedMesh(
    new T.PlaneGeometry(2.57, 5.5).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetUnits: -1,
    }),
    count,
  )
  m.name = 'Contact shadows'
  m.frustumCulled = false
  m.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return m
}

// Reuse the street fleet's bodywork, windows, tires and emissive lights.
// A fixed headway within each lane prevents passing through another car.
// Seeding each lane separately keeps the two opposing streams out of phase.
export function ballardTraffic(
  scene: T.Scene,
  frame: T.Matrix4,
  from: number,
  to: number,
  height: (z: number) => number,
) {
  const rand = random(1501)
  const cars = [0x315775, 0xe3e3dd, 0x872d23, 0x313035].map((c, i) =>
    automobile(c, i % 2 === 0, false),
  )
  const tires = rollingWheel()
  const route = northRoute(frame, from, to, height)
  const { length, surface } = route
  let soundId = 0
  const lanes = [-4.8, -1.6, 1.6, 4.8].map((x) => {
    const outside = Math.abs(x) > 2
    const n = Math.round(length / (outside ? 80 : 103))
    const speed = Math.sign(x) * (outside ? 10.7 : 13.3)
    return Array.from({ length: n }, (_, i) => ({
      x,
      speed,
      delay: 0,
      index: i,
      soundId: --soundId,
      offset: ((i + 0.72 * rand()) * length) / n,
      body: cars[Math.floor(rand() * cars.length)],
    }))
  })
  const drivers = lanes.flat()
  const fleet = [...cars, tires]
  const start = scene.children.length
  for (const body of cars) body.mount(scene, drivers.filter((car) => car.body === body).length)
  tires.mount(scene, drivers.length * 4)
  const shades = contactShadows(drivers.length)
  scene.add(shades)
  const meshes = scene.children.slice(start)
  for (const mesh of meshes) {
    mesh.name = 'Ballard Bridge ' + mesh.name
    mesh.visible = false
  }
  const camera = new T.Camera()
  const pose = new T.Matrix4()
  const point = { x: 0, z: 0, dx: 0, dz: 0 }
  const range = 640
  let visible = false
  let lastTime = 0
  update = (time, eye) => {
    bridgeMotors.clear()
    bridgeCars.begin(time)
    const dt = T.MathUtils.clamp(time - lastTime, 0, 0.1)
    lastTime = time
    const near = route.near(eye, range)
    if (near !== visible) {
      visible = near
      for (const mesh of meshes) mesh.visible = near
    }
    if (!near) return
    camera.position.copy(eye)
    for (const group of fleet) group.refresh(camera, 2, true)
    shades.count = 0
    for (const lane of lanes)
      for (const car of lane) {
        // Preserve headway behind a stopped car, including across the route seam.
        const sign = Math.sign(car.speed)
        const leader = lane[(car.index + sign + lane.length) % lane.length]
        const gap = ((leader.offset - car.offset) * sign + length) % length
        const delay = car.delay
        if (braking(car, time)) car.delay += dt
        else car.delay = Math.max(delay, leader.delay - (gap - 6.4) / Math.abs(car.speed))
        const d = (time - car.delay) * car.speed
        const s = (((d + car.offset) % length) + length) % length
        route.lane(s, car.x, point)
        if ((point.x - eye.x) ** 2 + (point.z - eye.z) ** 2 + eye.y ** 2 > range ** 2) continue
        vehiclePose(pose, point, Math.sign(car.x), surface)
        const kind = cars.indexOf(car.body) % 2 ? 'sedan' : 'utility'
        car.body.move(bridgeCars.body(car, kind, pose))
        bridgeMotors.record(
          car.soundId,
          eye,
          pose,
          car.delay > delay ? 0 : Math.abs(car.speed),
          kind,
        )
        mountWheels(tires, pose, -Math.abs(d) / 0.339, false, 0, undefined, undefined, surface)
        pose.elements[13] += 0.028
        shades.setMatrixAt(shades.count++, pose)
      }
    shades.instanceMatrix.needsUpdate = true
  }
}
