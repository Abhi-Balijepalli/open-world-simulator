import type { Camera } from 'three'
import type { audioBus } from './audioSession'

type Point = { x: number; y: number; z: number }
type Event = keyof typeof regions | 'scanner'
export type WeaponCue = (event: Event, power: number, position?: Point, side?: number) => void

// All offsets are seconds in one gapless mono effects file. Stereo placement
// happens at discharge, including separate emitters for the two hands.
const regions = {
  // start, duration, gain
  pulse: [0, 0.9, 0.49],
  blast: [1, 1.07, 0.64],
  rocket: [2.15, 1.12, 0.52],
  impact: [3.35, 1.52, 0.81],
  core: [5, 2.62, 0.79],
  water: [2.15, 1.12, 0.54],
  collapse: [7.75, 5.5, 0.85],
}

function playbackRate(event: Event, power: number) {
  if (event === 'core') return 1.29 - power * 0.32
  if (event === 'water') return 0.66
  // Match falling storeys to the rumble, leaving a short tail of loose rubble.
  if (event === 'collapse') return 4.6 / Math.max(2.8, 5 * power + 0.2)
  return 1
}

export function propagation(camera: Camera, point: Point | undefined, side: number, wet: boolean) {
  let pan = 0.41 * side
  let distance = 0
  if (point) {
    const x = point.x - camera.position.x
    const y = point.y - camera.position.y
    const z = point.z - camera.position.z
    distance = Math.hypot(x, y, z)
    const right = camera.matrixWorld.elements
    pan = (0.94 * (right[0] * x + right[1] * y + right[2] * z)) / Math.max(1, distance)
  }
  return {
    pan,
    delay: distance / (wet ? 1480 : 343),
    amplitude: (wet ? 0.76 : 1) / Math.hypot(1, distance / 65),
    filter: wet ? 680 : 16000 / (1 + distance * 0.022),
  }
}

export function weaponAudio(camera: Camera, session: typeof audioBus) {
  const active = new Set<AudioScheduledSourceNode>()
  let generation = 0
  let alternating = 0
  let winding:
    | {
        primary: OscillatorNode
        second: OscillatorNode
        rotor: OscillatorNode
        gain: GainNode
        power: number
      }
    | undefined

  function track(source: AudioScheduledSourceNode) {
    active.add(source)
    source.onended = () => {
      source.disconnect()
      active.delete(source)
    }
  }

  function release() {
    if (!winding) return
    const { primary, second, rotor, gain } = winding
    const now = gain.context.currentTime
    gain.gain.setTargetAtTime(0, now, 0.011)
    primary.stop(now + 0.07)
    second.stop(now + 0.07)
    rotor.stop(now + 0.07)
    winding = undefined
  }

  // The pitch follows actual charge, so a tap, an interrupted charge and
  // holding at full power all follow the visible reactor ring.
  function charge(amount: number) {
    if (!amount) return release()
    const bus = session()
    if (!bus || bus.muted || bus.context.state !== 'running') return release()
    if (winding?.power === amount) return
    const { context, environment } = bus
    const now = context.currentTime
    if (!winding) {
      const gain = context.createGain()
      gain.gain.value = 0
      gain.connect(environment)
      const primary = context.createOscillator()
      primary.type = 'triangle'
      const second = context.createOscillator()
      const rotor = context.createOscillator()
      const modulation = context.createGain()
      modulation.gain.value = 95
      rotor.connect(modulation).connect(second.frequency)
      const overtone = context.createGain()
      overtone.gain.value = 0.61
      primary.connect(gain)
      second.connect(overtone).connect(gain)
      for (const node of [primary, second, rotor]) {
        track(node)
        node.start()
      }
      winding = { primary, second, rotor, gain, power: 0 }
    }
    const hz = 106 * Math.pow(4.7, amount)
    winding.power = amount
    winding.rotor.frequency.setTargetAtTime(23 + 83 * amount * amount, now, 0.04)
    winding.primary.frequency.setTargetAtTime(hz, now, 0.032)
    winding.second.frequency.setTargetAtTime(2.62 * hz + 41, now, 0.037)
    winding.gain.gain.setTargetAtTime(amount === 1 ? 0.048 : 0.046 + amount * 0.062, now, 0.045)
  }

  const cue: WeaponCue = (event, power, position, side = 0) => {
    if (event === 'core') release()
    const bus = session()
    if (!bus || bus.muted || bus.context.state !== 'running') return
    const { context, environment } = bus
    const now = context.currentTime
    const mix = propagation(camera, position, side, camera.position.y < 0)
    if (mix.delay > 1.6 || active.size >= 24) return
    const at = now + mix.delay
    const pan = context.createStereoPanner()
    pan.pan.value = mix.pan
    pan.connect(environment)
    const lowpass = context.createBiquadFilter()
    lowpass.frequency.value = Math.min(
      mix.filter,
      event === 'water' ? 2100 : 0.47 * context.sampleRate,
    )
    lowpass.Q.value = -3
    lowpass.connect(pan)
    const strength = (0.32 + 0.68 * power) * mix.amplitude
    // A short capacitor transient supplies a precise attack and keeps the
    // first shot responsive while a newly unlocked device decodes the bank.
    if (event !== 'collapse') {
      const tone = context.createOscillator()
      const envelope = context.createGain()
      const scanner = event === 'scanner'
      const pulse = event === 'pulse'
      const duration = scanner ? 0.24 : pulse ? 0.085 : 0.18
      tone.frequency.setValueAtTime(
        scanner ? 620 : pulse ? 1460 : event === 'blast' ? 340 : 160,
        at,
      )
      tone.frequency.exponentialRampToValueAtTime(scanner ? 2240 : pulse ? 225 : 41, at + duration)
      envelope.gain.setValueAtTime(0, at)
      envelope.gain.linearRampToValueAtTime(
        strength * (scanner || pulse ? 0.093 : 0.19),
        at + 0.004,
      )
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration)
      tone.connect(envelope).connect(lowpass)
      track(tone)
      tone.start(at)
      tone.stop(at + duration)
    }
    if (event === 'scanner') return

    const id = generation
    const variation = ((alternating++ % 5) - 2) * 0.012 + side * 0.022
    void bus.weapons.then((buffer) => {
      if (!buffer || id !== generation || bus.muted || context.currentTime - at > 0.06) return
      const [offset, length, level] = regions[event]
      const source = context.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = playbackRate(event, power) + variation
      const gain = context.createGain()
      const volume = strength * level
      gain.gain.value = volume
      if (event === 'core') {
        gain.gain.setValueAtTime(volume, at + 0.28 + 0.46 * power)
        gain.gain.setTargetAtTime(0, at + 0.28 + 0.46 * power, 0.16 + 0.17 * power)
      }
      source.connect(gain).connect(lowpass)
      track(source)
      source.start(Math.max(at, context.currentTime), offset, length)
    })
  }

  function reset() {
    generation++
    release()
    // Also cancel impacts which are still travelling back to the listener.
    for (const voice of active) voice.stop()
    active.clear()
  }

  return { cue, charge, reset }
}
