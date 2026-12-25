import { CatmullRomCurve3, Vector3 } from 'three'
import { clamp, type Player } from './world.ts'

// Local east-of-ferry circuits. These are simulated trips, not navigation data.
// Sample by distance so changes in waypoint spacing don't alter boat speed.
function circuit(points: number[][]) {
  const path = new CatmullRomCurve3(
    points.map(([x, z]) => new Vector3(x, 0, z)),
    true,
  )
  path.arcLengthDivisions = 1024
  const length = path.getLength()
  const count = Math.ceil(length / 2)
  const samples = path.getSpacedPoints(count)
  const step = length / count
  return {
    length,
    sample(distance: number, out: Vector3) {
      const phase = distance / step
      const index = ((Math.floor(phase) % count) + count) % count
      return out.lerpVectors(samples[index], samples[index + 1], phase - Math.floor(phase))
    },
  }
}

// Leave space for the ferry hulls, harbor turns and the breakwater at Pier 69.
const sailing = circuit([
  [-1010, 345],
  [-940, 870],
  [-810, 1430],
  [-750, 1970],
  [-882, 2350],
  [-1045, 2430],
  [-1150, 2280],
  [-1170, 1220],
  [-1145, 240],
  [-1180, -490],
  [-1163, -563],
  [-1110, -599],
  [-1060, -573],
  [-1030, -490],
  [-1000, -130],
])
const launches = circuit([
  [-946, 380],
  [-946, 60],
  [-928, 1],
  [-894, -15],
  [-853, 13],
  [-852, 104],
  [-875, 263],
  [-863, 360],
  [-753, 627],
  [-626, 1050],
  [-516, 1360],
  [-464, 1825],
  [-545, 2020],
  [-657, 1900],
  [-700, 1430],
  [-832, 867],
])

export function fleet() {
  const boats = []
  for (const [track, departures] of [
    [sailing, [0, 0.21, 0.54, 0.79]],
    [launches, [0, 0.37, 0.72]],
  ] as const) {
    const sail = track === sailing
    for (const departure of departures) {
      const cruise = sail ? 3.55 : 6.7
      const distance = departure * track.length
      boats.push({
        track,
        sail,
        cruise,
        distance,
        speed: cruise,
        roll: 0,
        pitch: 0,
        yaw: 0,
        position: track.sample(distance, new Vector3()),
      })
    }
  }
  return boats
}

export type Craft = ReturnType<typeof fleet>[number]

// Two wind waves with distinct wavelengths. Sample the same wave field for
// vertical displacement and the slopes under the vessel's beam and keel.
function motion(b: Craft, time: number) {
  const { x, z } = b.position
  const a = 0.19 * x + 0.14 * z - 1.52 * time
  const c = -0.31 * x + 0.27 * z - 2.01 * time
  b.position.y = 0.115 * Math.sin(a) + 0.052 * Math.sin(c)
  const dx = 0.02185 * Math.cos(a) - 0.01612 * Math.cos(c)
  const dz = 0.0161 * Math.cos(a) + 0.01404 * Math.cos(c)
  const sin = Math.sin(b.yaw),
    cos = Math.cos(b.yaw)
  b.pitch = -(sin * dx + cos * dz) - (b.sail ? 0 : (0.035 * b.speed) / b.cruise)
  b.roll = cos * dx - sin * dz + (b.sail ? 0.098 * Math.sin(b.yaw + 1) : 0)
}

export function baySimulation() {
  const boats = fleet()
  let time = 0
  const ahead = new Vector3()
  return {
    boats,
    step(dt: number, p: Pick<Player, 'x' | 'y' | 'z'>) {
      time += dt
      for (const b of boats) {
        let target = b.cruise * (0.94 + 0.06 * Math.cos(time * 0.075 + b.distance * 0.01))
        // Keep a stopping gap behind a slower or yielding vessel.
        for (const other of boats) {
          if (other.track !== b.track || b === other) continue
          const gap = (other.distance - b.distance + b.track.length) % b.track.length
          target = Math.min(target, Math.max(0, (gap - 24) / 3))
        }
        if (p.y > -2.5 && p.y < 4) {
          const x = p.x - b.position.x,
            z = p.z - b.position.z
          const fwd = x * Math.sin(b.yaw) + z * Math.cos(b.yaw)
          const lateral = x * Math.cos(b.yaw) - z * Math.sin(b.yaw)
          if (fwd > -5 && Math.abs(lateral) < 11)
            target = Math.min(target, Math.max(0, (fwd - 12) * 0.5))
        }
        b.speed += clamp(target - b.speed, -dt * 1.7, dt * 0.52)
        b.distance = (b.distance + dt * b.speed) % b.track.length
        b.track.sample(b.distance, b.position)
        b.track.sample(b.distance + 2, ahead)
        b.yaw = Math.atan2(ahead.x - b.position.x, ahead.z - b.position.z)
        motion(b, time)
      }
      return time
    },
  }
}
