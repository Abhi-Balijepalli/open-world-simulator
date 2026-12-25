import * as T from 'three'
import { automobile, rollingWheel } from './urbanVehicles'
import { random } from './world.ts'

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
  const lanes = [-4.8, -1.6, 1.6, 4.8].flatMap((x) => {
    const n = Math.abs(x) > 2 ? 13 : 10
    const speed = Math.sign(x) * (n === 13 ? -10.7 : -13.3)
    return Array.from({ length: n }, (_, i) => ({
      x,
      speed,
      offset: ((i + 0.72 * rand()) * (to - from)) / n,
      body: cars[Math.floor(rand() * cars.length)],
    }))
  })
  const fleet = [...cars, tires]
  const start = scene.children.length
  for (const body of cars) body.mount(scene, lanes.length)
  tires.mount(scene, lanes.length * 4)
  const shades = contactShadows(lanes.length)
  scene.add(shades)
  const meshes = scene.children.slice(start)
  for (const mesh of meshes) {
    mesh.name = 'Ballard Bridge ' + mesh.name
    mesh.visible = false
  }
  const camera = new T.Camera()
  const inverse = frame.clone().invert()
  const pose = new T.Matrix4(),
    wheel = new T.Matrix4(),
    angle = new T.Euler(0, 0, 0, 'YXZ')
  let visible = false
  update = (time, eye) => {
    camera.position.copy(eye).applyMatrix4(inverse)
    const { x, y, z } = camera.position
    const near = x * x + y * y + Math.max(0, from - z, z - to) ** 2 < 1000 ** 2
    if (near !== visible) {
      visible = near
      for (const mesh of meshes) mesh.visible = visible
    }
    if (!visible) return
    camera.position.copy(eye)
    for (const group of fleet) group.refresh(camera, 2, true)
    const length = to - from
    shades.count = 0
    for (const car of lanes) {
      const d = time * car.speed
      const s = from + ((((d + car.offset) % length) + length) % length)
      const sign = Math.sign(car.x)
      const pitch = Math.atan((height(s - 1.4) - height(s + 1.4)) / 2.8)
      pose.makeRotationX(pitch).setPosition(car.x, height(s), s)
      if (sign < 0) pose.multiply(wheel.makeRotationY(Math.PI))
      pose.premultiply(frame)
      car.body.move(pose)
      wheel.copy(pose).elements[13] += 0.028
      shades.setMatrixAt(shades.count++, wheel)
      for (const side of [-1, 1])
        for (const axle of [-1.397, 1.351]) {
          wheel
            .makeRotationFromEuler(
              angle.set((-side * Math.abs(d)) / 0.339, side < 0 ? Math.PI : 0, 0),
            )
            .setPosition(side * 0.844, 0.339, axle)
            .premultiply(pose)
          tires.move(wheel)
        }
    }
    shades.instanceMatrix.needsUpdate = true
  }
}
