import original from '../data/buildings.json' with { type: 'json' }
import north from '../data/north-buildings.json' with { type: 'json' }
import sodo from '../data/sodo-buildings.json' with { type: 'json' }
import heights from '../data/roof-heights.json' with { type: 'json' }
import type { Outlines } from './local'

// Keep the newer OSM measurements, then use the sampled 2021 roof height.
// Keys are source record indices, never the filtered or imported feature index.
const estimates: Record<number, number> = heights
export const footprints: Outlines = (original as Outlines).map(([height, ring], index) => [
  height || estimates[index] || 0,
  // Class 2 returns on both sides of KIRO's south pier show open ground
  // under the feed lines. Keep the equipment hut and its source record.
  index === 3258 && ring.length === 8 && ring[0][0] === 47.632993 && ring[0][1] === -122.356592
    ? ring.slice(3, 7)
    : ring,
])

// New districts are independent of the core's indexed roof heights and
// replacement layers. Their exported heights already include lidar.
export const northFootprints = north as Outlines
export const southFootprints = sodo as Outlines
