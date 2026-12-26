import { promenadeWalkers } from './promenadeWalkers.ts'

// Two-way routes with a six metre lead on either end for the normal
// walkingLane turnaround. Stay inland of the Pier 60 habitat wall.
const routes = [
  [
    [-303, 1383],
    [-295, 1405],
    [-278.8, 1457],
    [-273.2, 1474],
    [-268, 1487],
    [-265.9, 1498],
    [-262.3, 1514],
    [-255.6, 1542],
  ],
  [
    [-230, 1487],
    [-248, 1484],
    [-255, 1480],
    [-264.4, 1476],
    [-268.7, 1469],
    [-271.3, 1461],
  ],
  [
    [-225.6, 1528.6],
    [-238.3, 1525.7],
    [-251.7, 1524.5],
    [-261.6, 1521.4],
  ],
]

export function aquariumWalkers(styles: number) {
  return promenadeWalkers(styles, 'Aquarium promenade', routes, [16, 10, 4], 14593)
}
