import { streetLine } from './urbanNetwork.ts'
import { walkingLane } from './urbanStride.ts'
import { random } from './world.ts'

// Visitors on pedestrian streets use the same turnarounds, shoe contacts,
// damage reactions and distance budget as the city sidewalk population.
export function promenadeWalkers(
  styles: number,
  name: string,
  routes: number[][][],
  counts: number[],
  seed: number,
) {
  const rng = random(seed)
  return routes.flatMap((points, i) => {
    const road = streetLine(
      name,
      3.8,
      points.map(([x, z]) => ({ x, z })),
      0.064,
    )
    const lane = walkingLane(road, 0.61)
    const { x, z } = road.frame(road.length / 2, 0)
    const bounds = { x, z, r: road.length / 2 + 1 }
    const count = counts[i]
    const speed = 1.072 + 0.24 * rng()
    return Array.from({ length: count }, (_, j) => ({
      lane,
      bounds,
      speed,
      delay: (2 * lane.span * (j + 0.22 + rng() * 0.41)) / count,
      height: 0.916 + 0.15 * rng(),
      index: (i + j) % styles,
      offset: 0,
    }))
  })
}
