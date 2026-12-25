import original from '../data/buildings.json' with { type: 'json' }
import north from '../data/north-buildings.json' with { type: 'json' }
import heights from '../data/roof-heights.json' with { type: 'json' }
import type { Outlines } from './local'

// Keep the newer OSM measurements, then use the sampled 2021 roof height.
// Keys are source record indices, never the filtered or imported feature index.
const estimates: Record<number, number> = heights
export const footprints: Outlines = (original as Outlines).map(([height, ring], index) => [
  height || estimates[index] || 0,
  ring,
])

// New districts are independent of the core's indexed roof heights and
// replacement layers. Their exported heights already include lidar.
export const northFootprints = north as Outlines
