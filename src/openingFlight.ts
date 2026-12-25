import { MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { spawn, type Player } from './world.ts'

const { smoothstep, lerp, clamp } = MathUtils
export const duration = 10.8
const finish = spawn()
const flight = 5.8

// A cubic Bézier in Seattle's metre grid. Climb over the shore, bank above
// the arena and put the exit tangent exactly on the regular aim direction.
const start = new Vector3(-1160, 96, -558)
const coast = new Vector3(-760, 108, -499)
const flare = new Vector3(
  finish.x + 208 * Math.sin(finish.yaw),
  finish.y - 208 * Math.tan(finish.pitch),
  finish.z - 208 * Math.cos(finish.yaw),
)
const linear = coast.clone().sub(start).multiplyScalar(3)
const quadratic = flare.clone().addScaledVector(coast, -2).add(start).multiplyScalar(3)
const cubic = new Vector3().copy(finish).sub(start).sub(linear).sub(quadratic)

export function approach(p: Player, seconds: number) {
  if (seconds >= flight) {
    Object.assign(p, finish)
    return
  }
  // Cross the first frame at cruising speed. t is the integral of the
  // speed envelope dt. Its double zero leaves no residual speed or thrust
  // in hover. Use the tangent for heading even as the pilot comes to rest.
  const u = clamp(seconds / flight, 0, 1)
  const t = u * (0.9 + u * u * (4.6 + u * (-7.8 + 3.3 * u)))
  const dt = ((1 - u) ** 2 * (0.9 + 1.8 * u + 16.5 * u * u)) / flight
  const d2t = (u * (1 - u) * (27.6 - 66 * u)) / (flight * flight)
  const dx = linear.x + t * (2 * quadratic.x + 3 * cubic.x * t)
  const dy = linear.y + t * (2 * quadratic.y + 3 * cubic.y * t)
  const dz = linear.z + t * (2 * quadratic.z + 3 * cubic.z * t)
  p.x = start.x + t * (linear.x + t * (quadratic.x + t * cubic.x))
  p.y = start.y + t * (linear.y + t * (quadratic.y + t * cubic.y))
  p.z = start.z + t * (linear.z + t * (quadratic.z + t * cubic.z))
  p.vx = dx * dt
  p.vy = dy * dt
  p.vz = dz * dt
  p.ax = dx * d2t + dt * dt * (2 * quadratic.x + 6 * t * cubic.x)
  p.ay = dy * d2t + dt * dt * (2 * quadratic.y + 6 * t * cubic.y)
  p.az = dz * d2t + dt * dt * (2 * quadratic.z + 6 * t * cubic.z)
  p.speed = Math.hypot(p.vx, p.vy, p.vz)
  p.yaw = -Math.atan2(dx, dz)
  p.pitch = Math.atan2(dy, Math.hypot(dx, dz))
  p.grounded = false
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
    let fov: number
    let blend: number
    if (pilot) {
      // Start over the shoulder with the waterfront and towers ahead.
      // Overtake the suit on the bay side as it brakes, ease in against
      // the sunset, then finish the same orbit behind the pilot.
      const turn = smoothstep(t, 0.55, 4.3)
      const pass = smoothstep(t, 3.94, 6.85)
      const slide = smoothstep(t, 5.8, 8.7)
      const trail = smoothstep(t, 7.69, 10.66)
      const bearing = 1.21 - 1.01 * turn - 2.8 * pass - 0.8 * slide
      const angle = lerp(bearing, -2 * Math.PI - finish.yaw, trail)
      const push = smoothstep(t, 5.53, 7.21)
      const rise = smoothstep(t, 7.76, 9.95)
      const distance =
        (4.23 - 0.31 * turn - 2.15 * push + 3.06 * rise) * Math.max(1, 0.8 / camera.aspect)
      const height = 1.5 - 0.55 * turn - 0.75 * pass + 0.32 * push + 1.04 * rise
      const center = 0.54 - 0.35 * turn - 0.03 * pass + 0.46 * push + 0.05 * rise
      camera.position.set(
        p.x - Math.sin(angle) * distance,
        p.y + height,
        p.z - Math.cos(angle) * distance,
      )
      camera.lookAt(aim.set(p.x, p.y + center, p.z))
      camera.rotateY(-0.21 * (1 - turn) * Math.min(1, camera.aspect))
      camera.rotateZ(
        0.059 * Math.sin(turn * Math.PI) -
          0.063 * Math.sin(pass * Math.PI) +
          0.044 * Math.sin(trail * Math.PI),
      )
      fov = 51 + 6 * turn - 17 * push + 17 * rise
      blend = smoothstep(t, 9.5, duration)
    } else {
      // Unlinked installs ride the inbound arc, glide over the arena to
      // the observation deck and ease out to the same playable skyline.
      const inbound = smoothstep(t, 0, 4.6)
      const deck = smoothstep(t, 3.59, 7.21)
      const arc = smoothstep(t, 5.25, 8.37)
      camera.position.set(p.x - 8 + 81 * deck + 79 * arc, p.y + 6 + 29 * deck, p.z - 6 + 194 * deck)
      camera.lookAt(aim.set(0, 68 + 52 * inbound + 85 * deck, 384 * (1 - inbound)))
      fov = 53 - 11 * deck
      blend = smoothstep(t, 7.56, duration)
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
