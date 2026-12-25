import type { Camera, Matrix4, Vector3 } from 'three'
import type { CarBody } from './trafficCamera'
import type { Player } from './world'
import { airDrag, gravity } from './propulsion.ts'

const unit = (x: number) => Math.max(0, Math.min(1, x))
const radius = 65
const idle: Record<CarBody, number> = { coupe: 37, utility: 29, sedan: 26, pickup: 42 }

type Motor = {
  id: number
  x: number
  y: number
  z: number
  range2: number
  speed: number
  along: number
  idle: number
}

// Each fleet writes only cars inside earshot, using the actual chassis after
// suspension and before the shadow pass reuses its matrix. No parked engines.
function motors() {
  const pool: Motor[] = []
  const cars: Motor[] = []
  return {
    cars,
    clear() {
      cars.length = 0
    },
    record(id: number, eye: Vector3, pose: Matrix4, speed: number, kind: CarBody) {
      const a = pose.elements
      const x = a[12] - eye.x,
        y = a[13] + 0.55 - eye.y,
        z = a[14] - eye.z
      const range2 = x * x + y * y + z * z
      if (range2 >= radius * radius) return
      const car = (pool[cars.length] ??= {} as Motor)
      car.id = id
      car.x = x
      car.y = y
      car.z = z
      car.range2 = range2
      car.speed = speed
      // The model's nose points down its negative local Z axis.
      car.along = -speed * (a[8] * x + a[9] * y + a[10] * z)
      car.idle = idle[kind] + (Math.abs(id * 37) % 7)
      cars.push(car)
    },
  }
}

export const districtMotors = motors()
export const bridgeMotors = motors()

// The two vehicle families have disjoint stable IDs. Preserve a sound's
// stereo position while another car draws closer at a junction.
function nearestCars() {
  const near: Motor[] = []
  const slots = [0, 0, 0]
  // Give an audible car a little priority to avoid rapid exchanges when
  // two queues at the same junction are nearly equidistant.
  const rank = (car: Motor) => car.range2 * (slots.includes(car.id) ? 0.9 : 1)
  return () => {
    near.length = 0
    for (const car of districtMotors.cars) near.push(car)
    for (const car of bridgeMotors.cars) near.push(car)
    near.sort((a, b) => rank(a) - rank(b))
    if (near.length > slots.length) near.length = slots.length
    for (let i = 0; i < slots.length; i++) {
      const id = slots[i]
      if (!id || near[i]?.id === id) continue
      const j = near.findIndex((car) => car?.id === id)
      if (j >= 0) [near[i], near[j]] = [near[j], near[i]]
    }
    for (let i = 0; i < slots.length; i++) slots[i] = near[i]?.id ?? 0
    return near
  }
}

export function passingCar(car: Motor, camera: Camera, p: Player) {
  const { x, y, z, speed, range2 } = car
  const d = Math.sqrt(range2 + 1)
  const m = camera.matrixWorld.elements
  const pan = (0.97 * (m[0] * x + m[1] * y + m[2] * z)) / d
  // Use physical suit velocity. Turning the chase boom or switching to the
  // helmet must not create a spurious Doppler shift.
  const listener = (p.vx * x + p.vy * y + p.vz * z) / d
  const ratio = Math.max(0.66, Math.min(1.4, (343 + listener) / (343 + car.along / d)))
  const near = (4.5 / Math.sqrt(20.25 + range2)) * (1 - range2 / (radius * radius))
  const roll = unit(speed / 13)
  return {
    pan,
    firingHz: car.idle * (1 + 1.44 * roll) * ratio,
    engine: near * (0.012 + 0.034 * roll),
    tire: near * Math.pow(roll, 1.34) * 0.52,
    tread: (450 + 950 * roll) * (0.58 + 0.8 * near) * ratio,
  }
}

export function flightLoad(p: Player, boost: boolean, freefall: boolean) {
  const wet = p.y < 0
  const density = Math.exp(-Math.max(0, p.y) / 8500)
  const drag = (wet ? 0.029 : airDrag * density) * p.speed
  const power = Math.hypot(
    p.ax + p.vx * drag,
    p.ay + p.vy * drag + (wet ? 0 : gravity),
    p.az + p.vz * drag,
  )
  const running = !p.grounded && (wet || !freefall)
  const speed = unit(Math.log1p(p.speed / 30) / Math.log1p(370 / 30))
  const boostJet = running && boost ? unit(p.speed / (wet ? 32 : 175)) : 0
  const demand = Math.sqrt(unit(power / (wet ? 235 : 625)))
  const jet = running ? unit(0.09 + 0.56 * demand + 0.38 * speed + 0.18 * boostJet) : 0
  const flow = wet ? unit(p.speed / 40) : speed * Math.sqrt(density)
  const city = wet ? 0 : Math.exp(-Math.max(0, p.y - 36) / 104)
  return { wet, jet, flow, city, boostJet }
}

// One coloured stereo wind field. Three time scales keep the bark of the
// exhaust separate from its low rumble. Blend the first 40 ms into the tail
// so even the slowest looping layer has no discontinuity.
function turbulence(ctx: BaseAudioContext) {
  const rate = 24000
  const size = 107513
  const overlap = 960
  const buffer = ctx.createBuffer(2, size, rate)
  let seed = 9437
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    let low = 0,
      mid = 0
    for (let i = -overlap; i < size + overlap; i++) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
      const white = seed / 2147483648 - 1
      low += 0.028 * (white - low)
      mid += 0.24 * (white - mid)
      const n = low * 1.7 + mid * 0.23 + white * 0.06
      if (i >= size) {
        const t = (i - size) / overlap
        data[i - size] = t * data[i - size] + (1 - t) * n
      } else if (i >= 0) data[i] = n
    }
  }
  return buffer
}

export function flightAudio(context: BaseAudioContext, output: AudioNode) {
  const sources: AudioScheduledSourceNode[] = []
  const noise = turbulence(context)
  const targets = new Map<AudioParam, number>()
  function at(parameter: AudioParam, value: number, slew = 0.065) {
    if (targets.get(parameter) === value) return
    targets.set(parameter, value)
    parameter.setTargetAtTime(value, now, slew)
  }
  function filter(type: BiquadFilterType, hz: number, q: number, destination: AudioNode) {
    const node = context.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = q
    node.connect(destination)
    return node
  }
  function level(destination: AudioNode) {
    const node = context.createGain()
    node.gain.value = 0
    node.connect(destination)
    return node
  }

  const clear = Math.min(12000, context.sampleRate * 0.48)
  const seal = filter('lowpass', clear, -2, output)
  const bus = filter('highpass', 33, -2, seal)
  function wash(type: BiquadFilterType, hz: number, q: number, destination: AudioNode = bus) {
    const volume = level(destination)
    const band = filter(type, hz, q, volume)
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.connect(band)
    source.start(0, (sources.length * 0.47) % noise.duration)
    sources.push(source)
    return (gain: number, frequency: number, rate: number, slew = 0.08) => {
      at(volume.gain, gain, slew)
      at(band.frequency, frequency, slew)
      at(source.playbackRate, rate, slew)
    }
  }

  const streets = wash('lowpass', 630, -2)
  const wind = wash('lowpass', 1400, -1)
  const nozzle = wash('bandpass', 350, 0.54)
  const turbine = wash('bandpass', 560, 37)
  const inlet = wash('bandpass', 400, 74)
  const blast = wash('lowpass', 470, 2)
  const nearest = nearestCars()
  // Irregular exhaust pulses, including the upper partials audible on small
  // speakers. Each car has its own phase, idle speed and speed-dependent tires.
  const cycle = context.createPeriodicWave(
    [0, 0, 0.16, -0.04, -0.08, 0.11, -0.02, 0.06, -0.02],
    [0, 0.52, 0.38, 0.19, 0.11, 0.12, 0.04, 0.05, 0.02],
  )
  const voices = Array.from({ length: 3 }, (_, i) => {
    const pan = context.createStereoPanner()
    pan.connect(bus)
    const engine = level(pan)
    const piston = context.createOscillator()
    piston.setPeriodicWave(cycle)
    piston.frequency.value = 42
    piston.connect(engine)
    piston.start(context.currentTime + 0.004 * i)
    sources.push(piston)
    const tires = wash('bandpass', 870, 0.72, pan)
    return (car: Motor | undefined, camera: Camera, p: Player) => {
      if (!car) {
        at(engine.gain, 0)
        tires(0, 870, 1)
        return
      }
      const pass = passingCar(car, camera, p)
      at(pan.pan, pass.pan, 0.026)
      at(piston.frequency, pass.firingHz, 0.042)
      at(engine.gain, pass.engine)
      tires(pass.tire, pass.tread, pass.tread / 1800 + 0.55, 0.04)
    }
  })

  let now = -1,
    impulse = 0,
    spool = 0,
    previousSpeed = 0
  let wet: boolean | undefined
  let grounded = false
  let active = true
  return {
    update(dt: number, p: Player, camera: Camera, boost: boolean, freefall = false) {
      // A delayed user gesture can leave the audio clock stopped for many
      // render frames. Never queue automation against a frozen clock.
      if (!active || now === context.currentTime) return
      now = context.currentTime
      const mix = flightLoad(p, boost, freefall)
      const { flow, jet, city } = mix
      const previous = wet !== undefined && dt > 0 && dt < 0.25
      const crossing = previous && wet !== mix.wet
      const switching = previous && grounded !== p.grounded
      impulse = previous ? impulse * Math.exp(-dt / 0.18) : 0
      if (crossing) impulse = 0.38 + 0.62 * unit(Math.max(p.speed, previousSpeed) / 58)
      else if (switching) impulse = p.grounded ? unit(previousSpeed / 27) : 0.72
      // Lag the blade speed behind abrupt changes in thrust. The pressure
      // burst lasts through ignition, even if the acceleration spans many frames.
      spool = previous ? jet + (spool - jet) * Math.exp(-dt / 0.14) : jet
      const surge = unit((jet - spool) * 1.35)
      impulse = Math.max(impulse, surge)
      previousSpeed = p.speed
      wet = mix.wet
      grounded = p.grounded
      at(seal.frequency, wet ? 460 : clear, 0.03)
      streets(0.053 * city, 690, 0.86)
      wind(wet ? 0.097 + 0.42 * flow : 0.014 + 0.4 * flow, 380 + 5100 * flow, 0.69 + 0.46 * flow)
      nozzle(0.55 * jet, 115 + 655 * jet, 0.76 + 0.99 * jet)
      const blade = 270 + 1110 * spool + 224 * mix.boostJet
      turbine(0.84 * jet + 1.25 * surge, 1.63 * blade, 1.16 + 0.29 * jet, 0.065)
      inlet(0.98 * jet + 1.32 * surge, blade, 0.83 + 0.38 * spool, 0.044)
      blast(0.59 * impulse, 185 + 910 * impulse, 0.75 + 0.93 * impulse, 0.022)
      const cars = nearest()
      for (let i = 0; i < voices.length; i++) voices[i](wet ? undefined : cars[i], camera, p)
    },
    dispose() {
      if (!active) return
      active = false
      for (const source of sources) {
        source.stop()
        source.disconnect()
      }
      seal.disconnect()
    },
  }
}
