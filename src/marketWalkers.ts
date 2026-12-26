import { promenadeWalkers } from './promenadeWalkers.ts'

// Pike Place bends at Pine. The pair of walking routes leave the middle of
// the brick road clear and stop before the Pike Street traffic circuit.
const routes = [
  [
    [-87, 1474],
    [-98, 1442],
    [-129, 1351],
    [-145, 1304],
    [-177, 1210],
  ],
  [
    [-85, 1463],
    [-92, 1442],
    [-122, 1354],
    [-139, 1304],
    [-169, 1215],
  ],
  [
    [-97.3, 1404],
    [-98.12, 1374],
    [-98.7, 1345],
  ],
]
export function marketWalkers(styles: number) {
  return promenadeWalkers(styles, 'Pike Place Market', routes, [35, 31, 7], 91304)
}
