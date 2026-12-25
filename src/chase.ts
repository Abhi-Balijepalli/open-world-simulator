import * as T from 'three'
import { waterContact } from './waterContact.ts'
import { clamp, land, terrainHeight, type Player } from './world.ts'

export function chase(camera: T.PerspectiveCamera) {
  const pivot = new T.Vector3(),
    end = new T.Vector3(),
    up = new T.Vector3(),
    offset = new T.Vector3()
  let distance = 4.6,
    roll = 0,
    streetHeight = 0,
    shoulderRoom = 1,
    lastYaw = 0,
    side = 0,
    pull = 0,
    dip = 0,
    priorVertical = 0,
    priorSpeed = 0,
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
    combat = 0,
  ) => {
    const high = T.MathUtils.smoothstep(p.speed, 40, 360)
    pivot.set(p.x, p.y, p.z)
    // Clear the camera springs on fast travel, including returning home
    // during a turn. Keep the view axis fixed on the pilot's aim.
    const jump = last.distanceTo(pivot) > 2 + Math.max(priorSpeed, p.speed) * dt
    priorSpeed = p.speed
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
    const target = 57 + (shake ? high * 17 : 0)
    const fov = jump ? target : T.MathUtils.damp(camera.fov, target, 6, dt)
    if (Math.abs(fov - camera.fov) > 0.0001) {
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    streetHeight = T.MathUtils.damp(streetHeight, p.grounded ? 1 : 0, 12, jump ? 1 : dt)
    if (first) {
      obstructed = false
      return helmet(p, compression)
    }
    // Swing to a three-quarter view so the pilot doesn't hide the person
    // ahead. The resulting camera boom still passes the obstruction probe.
    camera.rotation.y += 0.62 * combat
    // Frame the walk from above the right shoulder. Pitch the boom itself,
    // leaving the pilot's heading, takeoff vector and helmet aim untouched.
    // Ease out at steep look angles to keep the full vertical look range.
    const street =
      orbit || p.y <= 0
        ? 0
        : streetHeight *
          (1 - T.MathUtils.smoothstep(Math.abs(pitch), 0.32, 1.05)) *
          (1 - shoulder) *
          (1 - combat)
    camera.rotation.x -= 0.154 * street
    const wide = street * Math.min(0.69, follow * 0.108 * camera.aspect)
    let across = wide
    // The height in camera space controls space below the boots. The
    // downward pitch adds the rest of the camera's height in world space.
    const height =
      center +
      0.22 * high +
      dip -
      compression * 0.44 -
      Math.max(0, center - 0.33) * streetHeight +
      0.24 * street
    const length = follow + 0.35 * high + pull - 0.63 * shoulder
    const wet = p.y < 0
    const surface = wet ? -0.1 : 0.1
    const aimBoom = () => {
      const lift = height - 0.21 * shoulder + 0.09 * combat
      offset
        .set(across + 1.16 * shoulder + side + 0.32 * combat, lift, length)
        .applyQuaternion(camera.quaternion)
      const shift = surface - (p.y + offset.y)
      if (wet ? shift >= 0 : shift <= 0) return
      // A boom aimed inland can stop at the seawall while its eye is
      // still over water. Skip the water plane only for dry land trips.
      if (!wet && land(p.x, p.z) && land(p.x + offset.x, p.z + offset.z)) return
      // Slide along camera-up while the pilot stays in the middle half
      // of the frame. At steeper angles retract along the boom instead.
      // Clamping world Y alone can put the camera in front of the pilot.
      up.set(0, 1, 0).applyQuaternion(camera.quaternion)
      const room = length * 0.27
      const slide = clamp(shift / Math.max(0.001, up.y), -room - lift, room - lift)
      offset.addScaledVector(up, slide)
      if (Math.abs(shift - slide * up.y) > 1e-6) {
        offset.multiplyScalar(clamp((surface - p.y) / offset.y, 0, 1))
      }
    }
    const probe = () => {
      aimBoom()
      const reach = offset.length()
      if (reach < 0.001) return 0
      end.copy(pivot).add(offset)
      const limit = Math.min(reach, clearance(pivot, end))
      if (!wet) return limit
      // Looking up can put the boom behind the floor. Test along the
      // entire segment so a camera on the far side of a ridge is blocked too.
      const barrier = waterContact(p, offset, limit / reach, 0.46, false)
      return barrier ? Math.max(0, barrier.distance * reach - 0.25) : limit
    }
    let limit = probe()
    // Slip inward past a trunk or door jamb before pushing the camera
    // close to the pilot. Check the actual path again as the boom reopens.
    if (wide > 0.04 && limit < length * 0.86) {
      const blocked = limit
      across = wide * 0.36
      limit = probe()
      if (limit <= blocked + 0.12) {
        across = wide
        limit = blocked
        aimBoom()
      }
    }
    if (jump || !wide || across < wide) shoulderRoom = wide ? across / wide : 1
    else if (shoulderRoom < 1) {
      shoulderRoom = T.MathUtils.damp(shoulderRoom, 1, 7.5, dt)
      if (shoulderRoom > 0.995) shoulderRoom = 1
      across = wide * shoulderRoom
      limit = probe()
    }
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
      aimBoom()
    }
    distance = jump ? limit : Math.min(limit, T.MathUtils.damp(distance, limit, 9, dt))
    // A little extra clearance on exit prevents rapid view changes when
    // moving along a fence. A map jump always starts with a fresh probe.
    const threshold = (obstructed && !jump ? 1.52 : 1.23) + (wet ? 0.3 : 0)
    obstructed = distance < Math.min(follow - 0.05, threshold)
    if (obstructed) {
      camera.rotation.set(p.pitch + vibration, Math.PI - p.yaw, roll, 'YXZ')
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
