// Keep this module small. The title screen needs to unlock Web Audio in
// the Play gesture, long before the renderer and the flight mixer load.
import latchUrl from '../assets/audio/servo.mp3'
import voiceUrl from '../assets/audio/welcome.mp3'
import weaponsUrl from '../assets/audio/weapons.mp3'
import { linkedMedia as localMedia } from './releaseMedia'
export { localMedia }

const slider = document.querySelector<HTMLInputElement>('#volume')!
const volumeKey = 'emerald.volume'
try {
  slider.value = localStorage.getItem(volumeKey) ?? slider.value
} catch {}

function makeBus() {
  const context = new AudioContext()
  const master = context.createGain()
  const environment = context.createGain()
  environment.connect(master)
  master.connect(context.destination)
  master.gain.value = 0
  return {
    context,
    environment,
    master,
    weapons: decode(context, weaponsUrl),
    get muted() {
      return silent || document.hidden || slider.valueAsNumber === 0
    },
  }
}
type Bus = ReturnType<typeof makeBus>
let bus: Bus | undefined
let silent = true
let samples: Promise<{ latch?: AudioBuffer; voice?: AudioBuffer; local: boolean }> | undefined

async function decode(context: AudioContext, url: string, priority: RequestPriority = 'auto') {
  try {
    const response = await fetch(url, { priority })
    if (response.ok) return await context.decodeAudioData(await response.arrayBuffer())
  } catch {
    // Play remains available when an optional file is missing or undecodable.
  }
}

function loadIntro(context: AudioContext) {
  const linked = localMedia('greeting')
  const latch = decode(context, latchUrl)
  const speech = async () => {
    const clip = linked && (await decode(context, linked))
    return { voice: clip || (await decode(context, voiceUrl)), local: !!clip }
  }
  return Promise.all([latch, speech()]).then(([latch, line]) => ({ latch, ...line }))
}

function volume() {
  if (!bus) return
  const level = silent || document.hidden ? 0 : slider.valueAsNumber / 100
  const now = bus.context.currentTime
  const gain = bus.master.gain
  // End a mute at exact silence, including if Play follows a rapid pause.
  const from = gain.value
  gain.cancelScheduledValues(now)
  gain.setValueAtTime(from, now)
  gain.linearRampToValueAtTime(level, now + 0.035)
}

export function pauseSound(pause: boolean) {
  if (silent === pause) return
  silent = pause
  volume()
}

export function unlockSound() {
  if (slider.valueAsNumber === 0 || typeof AudioContext === 'undefined') return
  try {
    if (!bus) {
      bus = makeBus()
      volume()
    }
    const { context } = bus
    if (context.state !== 'running') void context.resume().catch(() => {})
    if (!localMedia('intro')) samples ??= loadIntro(context)
  } catch {
    // A disabled audio device must never strand the player on the title screen.
  }
}
slider.oninput = () => {
  unlockSound()
  volume()
  try {
    localStorage.setItem(volumeKey, slider.value)
  } catch {}
}
document.addEventListener('visibilitychange', volume)

export function audioBus() {
  return bus
}

// The accent 3.42 s into the optional second clip meets the turn at 3.95 s.
// Muted playback and the bundled greeting use the same inbound duration.
const splice = 3.95 - 3.42
export const openingLead = 6.589 - splice
const dialogue = document.getElementById('openingDialogue')!
let recording: Promise<AudioBuffer | undefined> | undefined
let music: Promise<AudioBuffer | undefined> | undefined
let scene: { late(): boolean; time(next: number): number; fade(): void; stop(): void } | undefined

export function preloadOpeningClip() {
  const url = localMedia('intro')
  if (!bus || !url || scene || slider.valueAsNumber === 0) return
  recording ??= decode(bus.context, url, 'high')
  const second = localMedia('score')
  if (second) music ??= decode(bus.context, second, 'high')
  return recording
}

export function startOpeningClip() {
  const clip = preloadOpeningClip()
  if (!bus || !clip) return
  const { context, master, environment } = bus
  const source = context.createBufferSource()
  let score = music ? context.createBufferSource() : undefined
  const gain = context.createGain()
  let deadline: number | undefined
  let started = 0
  let liveAt: number | undefined
  const run = {
    late() {
      // The camera first asks for a cue once the world is ready. Give a
      // pending voice line a bounded grace period from that point, even if
      // the model and renderer took several seconds to load.
      if (source.buffer) return false
      deadline ??= context.currentTime + 1.3
      return context.state !== 'running' || context.currentTime > deadline
    },
    time(next: number) {
      if (context.state !== 'running') return next
      if (!source.buffer) return -openingLead
      if (!score) return next
      if (liveAt === undefined) {
        const cut = started + source.buffer.duration - splice
        if (!score.buffer) {
          if (context.currentTime < cut) return context.currentTime - cut
          // A late score must not delay flight or start over gameplay.
          score = undefined
          return next
        }
        liveAt = Math.max(context.currentTime, cut)
        const track = score
        track.connect(gain)
        track.onended = () => track.disconnect()
        track.start(liveAt + splice)
        environment.gain.setTargetAtTime(0.64, liveAt, 0.15)
        environment.gain.setTargetAtTime(1, liveAt + 8.6, 0.7)
      }
      // Sample the same clock as the sound. A dropped render frame must
      // never push the camera sweep behind the music.
      return context.currentTime - liveAt
    },
    fade() {
      gain.gain.setTargetAtTime(0, context.currentTime, 0.15)
    },
    stop() {
      const now = context.currentTime
      dialogue.hidden = true
      if (!source.buffer) return
      environment.gain.cancelScheduledValues(now)
      environment.gain.setTargetAtTime(1, now, 0.12)
      gain.gain.setTargetAtTime(0, now, 0.012)
      source.stop(now + 0.08)
      if (liveAt !== undefined) score?.stop(now + 0.08)
      window.setTimeout(() => gain.disconnect(), 100)
    },
  }
  scene = run
  pauseSound(false)
  if (music) {
    void music.then((backing) => {
      if (scene !== run || !score) return
      if (backing) score.buffer = backing
      else {
        score = undefined
        music = undefined
      }
    })
  }
  void clip.then((audio) => {
    if (scene !== run) return
    if (!audio || (deadline !== undefined && context.currentTime > deadline)) {
      scene = undefined
      if (!audio) recording = undefined
      return
    }
    source.buffer = audio
    source.connect(gain).connect(master)
    const now = context.currentTime
    started = now
    environment.gain.setTargetAtTime(0.24, now, 0.06)
    environment.gain.setTargetAtTime(0.64, now + 4.85, 0.5)
    environment.gain.setTargetAtTime(1, now + Math.max(5, audio.duration - 2), 0.7)
    source.onended = () => {
      source.disconnect()
      if (scene === run) dialogue.hidden = true
    }
    dialogue.hidden = false
    source.start()
  })
}

export function openingTime(next: number) {
  return scene?.time(next) ?? next
}

// A skip or timeout cancels a pending decode before the fallback can start.
export function useOpeningClip() {
  if (scene?.late()) stopOpeningClip()
  return !!scene
}

export function fadeOpeningClip() {
  scene?.fade()
}

export function stopOpeningClip() {
  scene?.stop()
  scene = undefined
}

// Don't put a network dependency in the loading path. The clip can finish
// decoding during the first frames. Never play a late response over gameplay.
export function playGreeting(showLine: (local: boolean) => void) {
  const current = bus
  let cancelled = false
  if (!current) return () => {}
  const { context, environment, master } = current
  samples ??= loadIntro(context)
  const started = context.currentTime
  const channel = context.createGain()
  channel.connect(master)
  const sources: AudioBufferSourceNode[] = []
  function cue(buffer: AudioBuffer, time: number) {
    const source = context.createBufferSource()
    sources.push(source)
    source.buffer = buffer
    source.connect(channel)
    source.start(time)
  }
  void samples.then(({ latch, voice, local }) => {
    if (cancelled || context.currentTime - started > 1.3 || context.state !== 'running') return
    const now = context.currentTime
    if (latch) cue(latch, now + 0.12)
    if (!voice) return
    showLine(local)
    const speech = now + 0.79
    cue(voice, speech)
    environment.gain.setTargetAtTime(0.3, now, 0.12)
    environment.gain.setTargetAtTime(1, speech + voice.duration, 0.38)
  })
  return () => {
    cancelled = true
    const now = context.currentTime
    environment.gain.cancelScheduledValues(now)
    environment.gain.setTargetAtTime(1, now, 0.12)
    channel.gain.setTargetAtTime(0, now, 0.009)
    for (const source of sources) source.stop(now + 0.06)
    window.setTimeout(() => channel.disconnect(), 100)
  }
}
