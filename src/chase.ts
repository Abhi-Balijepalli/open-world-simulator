import * as T from 'three'
import { clamp, land, terrainHeight, type Player } from './world.ts'

export function chase(camera: T.PerspectiveCamera) {
  const pivot = new T.Vector3(),
    end = new T.Vector3(),
    offset = new T.Vector3()
  let distance = 4.6,
    roll = 0,
    lastYaw = 0
  return (
    p: Player,
    dt: number,
    first: boolean,
    clearance: (a: T.Vector3, b: T.Vector3) => number,
    follow: number,
    shake: boolean,
    orbit = 0,
    tilt = 0,
    center = 0.84,
  ) => {
    const high = T.MathUtils.smoothstep(p.speed, 40, 360)
    const turn = Math.sin(p.yaw - lastYaw) / Math.max(dt, 0.001)
    lastYaw = p.yaw
    roll = T.MathUtils.damp(roll, shake ? clamp(-turn * 0.025, -0.06, 0.06) * high : 0, 6, dt)
    const vibration = shake ? Math.sin(performance.now() * 0.077) * high * 0.00085 : 0
    const pitch = p.pitch + tilt
    camera.rotation.set(pitch + vibration, Math.PI - p.yaw + orbit, roll, 'YXZ')
    const fov = T.MathUtils.damp(camera.fov, 57 + (shake ? high * 17 : 0), 6, dt)
    if (Math.abs(fov - camera.fov) > 0.0001) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    pivot.set(p.x, p.y, p.z)
    camera.position.copy(pivot)
    if (first) {
      // The water shader and the instruments must agree during shallow dives.
      camera.position.y = p.y < 0 ? Math.min(-0.1, p.y + 0.64) : p.y + 0.64
      return true
    }
    offset.set(0, center - 0.15 * high, follow + 0.55 * high).applyQuaternion(camera.quaternion)
    end.copy(pivot).add(offset)
    const limit = clearance(pivot, end)
    distance = Math.min(limit, T.MathUtils.damp(distance, limit, 9, dt))
    camera.position.addScaledVector(offset, distance / offset.length())
    const { x, z } = camera.position
    if (land(x, z)) camera.position.y = Math.max(camera.position.y, terrainHeight(x, z) + 0.3)
    // Keep the optical center on the same side of the waterline as the suit.
    else
      camera.position.y =
        p.y < 0 ? Math.min(-0.1, camera.position.y) : Math.max(0.1, camera.position.y)
    return distance < Math.min(follow - 0.05, 1.23)
  }
}
