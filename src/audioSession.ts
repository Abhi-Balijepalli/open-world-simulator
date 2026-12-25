// Keep this module small. The title screen needs to unlock Web Audio in
// the Play gesture, long before the renderer and the flight mixer load.
import latchUrl from '../assets/audio/servo.mp3'
import voiceUrl from '../assets/audio/welcome.mp3'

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
  return { context, environment, master }
}
type Bus = ReturnType<typeof makeBus>
let bus: Bus | undefined
let silent = true
let samples: Promise<{ latch?: AudioBuffer; voice?: AudioBuffer; local: boolean }> | undefined

async function decode(context: AudioContext, url: string) {
  try {
    const response = await fetch(url)
    if (response.ok) return await context.decodeAudioData(await response.arrayBuffer())
  } catch {
    // Play remains available when an optional file is missing or undecodable.
  }
}

function loadIntro(context: AudioContext) {
  const linked =
    import.meta.env.DEV && !new URLSearchParams(location.search).has('manual')
      ? document.querySelector<HTMLMetaElement>('meta[name=local-greeting]')?.content
      : undefined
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
    samples ??= loadIntro(context)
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

// Don't put a network dependency in the loading path. The clip can finish
// decoding during the first frames. Never play a late response over gameplay.
export function playGreeting(showLine: (local: boolean) => void) {
  const current = bus
  let cancelled = false
  if (!current || !samples) return () => {}
  const { context, environment, master } = current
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
