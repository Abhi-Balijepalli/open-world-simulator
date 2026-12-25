import { MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { spawn, type Player } from './world.ts'

const { smoothstep, lerp, clamp } = MathUtils
export const duration = 9.2
const finish = spawn()
const path = new Vector3(-68 * Math.sin(finish.yaw), 16, 68 * Math.cos(finish.yaw))

// Approach the regular start from higher than the surrounding roofs. The
// quintic reaches both ends at rest with zero acceleration, so the live
// flight mixer can use the exact speed and acceleration throughout the shot.
export function approach(p: Player, seconds: number) {
  const span = 4.1
  const t = clamp((seconds - 4.05) / span, 0, 1)
  if (t === 1) {
    Object.assign(p, finish)
    return
  }
  const remaining = 1 - t ** 3 * (10 + t * (6 * t - 15))
  const speed = (30 * t ** 2 * (1 - t) ** 2) / span
  const thrust = (60 * t * (1 - t) * (1 - 2 * t)) / (span * span)
  p.x = finish.x - remaining * path.x
  p.y = finish.y - remaining * path.y
  p.z = finish.z - remaining * path.z
  p.speed = speed * path.length()
  p.vx = speed * path.x
  p.vy = speed * path.y
  p.vz = speed * path.z
  p.ax = thrust * path.x
  p.ay = thrust * path.y
  p.az = thrust * path.z
}

export function openingCamera(camera: PerspectiveCamera) {
  const chase = new Vector3()
  const rotation = new Quaternion()
  const aim = new Vector3()
  return (t: number, p: Player, pilot: boolean) => {
    // Keep solving the normal chase boom under the shot. At handoff both
    // camera transforms coincide even on a nonstandard display.
    chase.copy(camera.position)
    rotation.copy(camera.quaternion)
    const blend = smoothstep(t, 6.75, duration)
    let fov: number
    if (pilot) {
      const reveal = smoothstep(t, 1.35, 4.8)
      const swing = smoothstep(t, 3.25, 7.65)
      const front = -0.54 + 0.68 * smoothstep(t, -1.65, 4.05)
      const angle = lerp(front, Math.PI, swing) - p.yaw
      fov = 38 + 10 * reveal + 12 * swing
      // Keep the eyes and hands within a portrait window as well as widescreen.
      const distance = (1.42 + 2.18 * reveal + 2.8 * swing) * Math.max(1, 0.77 / camera.aspect)
      const height = 0.52 - 0.61 * reveal + 1.66 * swing
      const center = 0.715 - 0.615 * reveal + 0.13 * swing
      camera.position.set(
        p.x + Math.sin(angle) * distance,
        p.y + height,
        p.z + Math.cos(angle) * distance,
      )
      camera.lookAt(aim.set(p.x, p.y + center, p.z))
      camera.rotateZ(-0.044 * Math.sin(Math.PI * swing))
    } else {
      // A clean install has no personal model. Track the observation deck
      // from outside the crown and back away to reveal the downtown skyline.
      const pull = smoothstep(t, -0.7, 7.6)
      const angle = 2.59 + 1.04 * smoothstep(t, -1.2, 7.2)
      const radius = lerp(79, 339, pull)
      camera.position.set(
        Math.sin(angle) * radius,
        213 - 20 * pull + 21 * Math.sin(pull * Math.PI),
        Math.cos(angle) * radius,
      )
      camera.lookAt(aim.set(0, lerp(188, 133, pull), 0))
      fov = lerp(42, 52, pull)
    }
    camera.position.lerp(chase, blend)
    camera.quaternion.slerp(rotation, blend)
    camera.fov = lerp(fov, 57, blend)
    camera.updateProjectionMatrix()
  }
}

export function shouldOpen(params: URLSearchParams, reduced: boolean) {
  if (['inspect', 'section', 'cleanup'].some((k) => params.has(k)) || params.get('start'))
    return false
  if (params.has('intro')) return params.get('intro') !== '0'
  return !reduced && !params.has('autoplay') && !params.has('qa')
}
