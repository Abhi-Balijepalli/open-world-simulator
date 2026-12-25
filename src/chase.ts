import * as T from 'three'
import { bedHeight } from './bathymetry.ts'
import { clamp, land, terrainHeight, type Player } from './world.ts'

export function chase(camera: T.PerspectiveCamera) {
  const pivot = new T.Vector3(),
    end = new T.Vector3(),
    offset = new T.Vector3()
  let distance = 4.6,
    roll = 0,
    streetHeight = 0,
    lastYaw = 0,
    side = 0,
    pull = 0,
    dip = 0,
    priorVertical = 0,
    priorGround = false,
    obstructed = false,
    landing = 0,
    sinceContact = 0
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  function helmet(p: Player, compression: number) {
    // An obstructed chase boom may be under the sidewalk or inside a wall.
    // Return to the same eye and aim as the manual helmet camera.
    camera.position.set(
      p.x,
      p.y < 0 ? Math.min(-0.1, p.y + 0.64) : p.y + 0.64 - compression * 0.26,
      p.z,
    )
    return true
  }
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
    shoulder = 0,
  ) => {
    const high = T.MathUtils.smoothstep(p.speed, 40, 360)
    pivot.set(p.x, p.y, p.z)
    // Clear the camera springs on fast travel, including returning home
    // during a turn. Keep the view axis fixed on the pilot's aim.
    const jump = last.distanceTo(pivot) > Math.max(9, 490 * dt)
    // Model suspension travel as a damped compression and rebound. The
    // physical eye and boot colliders stay fixed on the contact surface.
    if (jump || !shake || orbit) landing = 0
    else if (p.grounded && !priorGround) {
      landing = T.MathUtils.smoothstep(-priorVertical, 3, 31)
      sinceContact = 0
    }
    sinceContact += dt
    const compression = landing * Math.sin(sinceContact * 21) * Math.exp(-sinceContact * 9.5)
    priorGround = p.grounded
    priorVertical = p.vy
    last.copy(pivot)
    const turn = jump ? 0 : Math.sin(p.yaw - lastYaw) / Math.max(dt, 0.001)
    lastYaw = p.yaw
    const bank = Math.tanh(-(p.ax * Math.cos(p.yaw) + p.az * Math.sin(p.yaw)) / 105)
    const along = p.az * Math.cos(p.yaw) - p.ax * Math.sin(p.yaw)
    const normal = Math.tanh((p.ay * Math.cos(p.pitch) - along * Math.sin(p.pitch)) / 180)
    const surge = Math.tanh((along * Math.cos(p.pitch) + p.ay * Math.sin(p.pitch)) / 210)
    const active = shake && !jump && !orbit && !p.grounded && p.y > 0
    const inertia = active ? T.MathUtils.smoothstep(p.speed, 4, 40) * (1 - shoulder) : 0
    const decay = jump || !shake ? 1 : dt
    const lean = clamp(-turn * 0.026 - bank * 0.09, -0.135, 0.135)
    roll = T.MathUtils.damp(roll, lean * inertia * (first ? 0.46 : 1), 7, decay)
    side = T.MathUtils.damp(side, -bank * inertia * 0.47, 6.2, decay)
    pull = T.MathUtils.damp(pull, surge * inertia * 0.72, 8, decay)
    dip = T.MathUtils.damp(dip, -normal * inertia * 0.28, 7, decay)
    const vibration = shake ? Math.sin(performance.now() * 0.077) * high * 0.00085 : 0
    const pitch = p.pitch + tilt
    camera.rotation.set(pitch + vibration, Math.PI - p.yaw + orbit, roll, 'YXZ')
    const fov = T.MathUtils.damp(camera.fov, 57 + (shake ? high * 17 : 0), 6, dt)
    if (Math.abs(fov - camera.fov) > 0.0001) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    streetHeight = T.MathUtils.damp(streetHeight, p.grounded ? 1 : 0, 12, jump ? 1 : dt)
    if (first) {
      obstructed = false
      return helmet(p, compression)
    }
    // A short ground camera needs room for both the helmet and the boots.
    const height =
      center + 0.22 * high + dip - compression * 0.44 - Math.max(0, center - 0.33) * streetHeight
    const length = follow + 0.35 * high + pull - 0.63 * shoulder
    const probe = () => {
      offset
        .set(1.16 * shoulder + side, height - 0.21 * shoulder, length)
        .applyQuaternion(camera.quaternion)
      end.copy(pivot).add(offset)
      const limit = clearance(pivot, end)
      if (p.y >= 0) return limit
      // Looking up can put the boom behind the floor. Test along the
      // entire segment so a camera on the far side of a ridge is blocked too.
      const reach = offset.length()
      for (let d = 0.25; d <= limit + 0.25; d += 0.25) {
        const u = Math.min(d, limit) / reach
        const x = p.x + offset.x * u,
          z = p.z + offset.z * u
        if (land(x, z) || p.y + offset.y * u < bedHeight(x, z) + 0.46) return d - 0.25
      }
      return limit
    }
    let limit = probe()
    if (orbit && limit < follow * 0.82) {
      // Only inspection can change azimuth independently of the controls.
      // Check both shoulders before shortening the shot against an obstruction.
      const desired = camera.rotation.y
      let best = desired
      for (let i = 1; i <= 6 && limit < follow * 0.98; i++) {
        for (const side of [1, -1]) {
          camera.rotation.y = desired + (side * i * Math.PI) / 6
          const free = probe()
          if (free > limit + 0.03) {
            best = camera.rotation.y
            limit = free
          }
          if (limit >= follow * 0.98) break
        }
      }
      camera.rotation.y = best
      offset
        .set(1.16 * shoulder + side, height - 0.21 * shoulder, length)
        .applyQuaternion(camera.quaternion)
    }
    distance = jump ? limit : Math.min(limit, T.MathUtils.damp(distance, limit, 9, dt))
    // A little extra clearance on exit prevents rapid view changes when
    // moving along a fence. A map jump always starts with a fresh probe.
    const threshold = obstructed && !jump ? 1.52 : 1.23
    obstructed = distance < Math.min(follow - 0.05, threshold)
    if (obstructed) {
      if (orbit) camera.rotation.set(p.pitch + vibration, Math.PI - p.yaw, roll, 'YXZ')
      return helmet(p, compression)
    }
    camera.position.copy(pivot).addScaledVector(offset, distance / offset.length())
    const { x, z } = camera.position
    if (land(x, z)) camera.position.y = Math.max(camera.position.y, terrainHeight(x, z) + 0.3)
    // Keep the optical center on the same side of the waterline as the suit.
    else
      camera.position.y =
        p.y < 0 ? Math.min(-0.1, camera.position.y) : Math.max(0.1, camera.position.y)
    return false
  }
}
