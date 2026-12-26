import * as T from 'three'
import type { Road } from './urbanNetwork.ts'
import { random } from './world.ts'
import { braking } from './streetTargets.ts'

// Waypoints select a connected chain of SDOT records. Coordinates are rounded
// to a meter for readability. Only surveyed vertices feed the actual curve.
export type Waypoint = [x: number, z: number, road: string]
const loops: Waypoint[][] = [
  [
    [-506, -48, '1ST AVE N'],
    [-171, -622, 'MERCER ST'],
    [335, -319, '5TH AVE N'],
    [2, 249, 'DENNY WAY'],
  ],
  [
    [-408, 224, 'BROAD ST'],
    [133, 25, '5TH AVE N'],
    [335, -319, 'MERCER ST'],
    [-171, -622, '1ST AVE N'],
    [-506, -48, '1ST AVE'],
  ],
  [
    [-408, 224, '1ST AVE'],
    [-506, -48, 'DENNY WAY'],
    [2, 249, '5TH AVE N'],
    [133, 25, 'BROAD ST'],
    [-594, 288, 'ELLIOTT AVE'],
    [-563, 378, 'CLAY ST'],
    [-377, 315, '1ST AVE'],
  ],
]
export const phaseFor = (street: string) => (street.includes('AVE') ? 1 : 0)
export const lightState = (time: number, phase: number) => {
  const t = (time + phase * 16) % 32
  return t < 13 ? 'green' : t < 15 ? 'amber' : 'red'
}

type Stop = { at: number; phase: number; setback: number }
export function circuits(roads: Road[], plan = loops) {
  const rand = random(821)
  return plan.flatMap((waypoints) => {
    const path: T.Vector3[] = [],
      stops: Stop[] = []
    for (const [i, [x, z, name]] of waypoints.entries()) {
      const [destX, destZ] = waypoints[(i + 1) % waypoints.length]
      const distance = (p: { x: number; z: number }) => Math.hypot(p.x - destX, p.z - destZ)
      let current = { x, z }
      const chain = roads.filter((r) => r.name === name)
      while (distance(current) > 1) {
        let found = false
        for (const r of chain) {
          const a = r.frame(0, 0),
            b = r.frame(r.length, 0)
          const sign = distance(b) < distance(a) ? 1 : -1
          const from = sign === 1 ? a : b
          if (Math.hypot(from.x - current.x, from.z - current.z) > 1 || distance(from) < 1) continue
          const next = sign === 1 ? b : a
          if (distance(next) >= distance(current)) continue
          const end = sign === 1 ? r.end : r.begin
          // Pull the curve closer to the junction on local streets. A full
          // seven-metre setback cuts across the sidewalk on a tight right turn.
          const margin = Math.min(7, r.width * 0.64, r.length * 0.17)
          const lane = Math.min(1.89, r.width / 4)
          const count = Math.ceil((r.length - 2 * margin) / 9)
          for (let j = 0; j <= count; j++) {
            const s = margin + (j * (r.length - 2 * margin)) / count
            const p = r.frame(sign === 1 ? s : r.length - s, sign * lane)
            path.push(new T.Vector3(p.x, 0, p.z))
          }
          if (end.signal && r.length - r.begin.inset - r.end.inset >= 17) {
            stops.push({
              at: path.length - 1,
              phase: phaseFor(name),
              setback: end.inset + 6.96 - margin,
            })
          }
          current = next
          found = true
          break
        }
        // A replaced or clipped network should omit a broken route, never draw
        // a straight-line shortcut through a building.
        if (!found) return []
      }
    }
    const curve = new T.CatmullRomCurve3(path, true)
    curve.arcLengthDivisions = path.length * 6
    const distances = curve.getLengths()
    const length = curve.getLength()
    for (const stop of stops) stop.at = distances[stop.at * 6] - stop.setback
    const count = Math.floor(length / 82)
    const cars = Array.from({ length: count }, (_, i) => ({
      at: ((i + 0.12 + rand() * 0.67) / count) * length,
      speed: 5,
      braking: false,
      cruise: 8.6 + rand() * 3.7,
      paint: Math.floor(rand() * 6),
    }))
    return [{ curve, length, stops, cars }]
  })
}

export type Circuit = ReturnType<typeof circuits>[number]
export function advance(route: Circuit, t: number, dt: number) {
  const { cars, stops, length } = route
  // Limit stopping speed using v² = 2 a s, leaving room for the car ahead.
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i],
      leader = cars[(i + 1) % cars.length]
    let clearance = ((leader.at - car.at + length) % length) - 6.4
    for (const signal of stops) {
      const gap = (signal.at - car.at + length) % length
      if (gap < clearance && lightState(t, signal.phase) !== 'green') clearance = gap
    }
    if (braking(car, t)) {
      car.speed = 0
      car.braking = true
      continue
    }
    const target = Math.min(car.cruise, Math.sqrt(Math.max(0, 2 * 3.25 * clearance)))
    car.braking = car.speed < 0.36 || target < car.speed - 0.15
    car.speed = T.MathUtils.clamp(target, Math.max(0, car.speed - dt * 6), car.speed + dt * 2.3)
    car.at = (car.at + Math.min(Math.max(0, clearance), car.speed * dt)) % length
  }
}
