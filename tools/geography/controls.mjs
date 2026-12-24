// Run from the repo on Node 24. The fixed NAIP frame centers must remain
// independent of future edits to the municipal and OSM vector layers.
import assert from 'node:assert/strict'
import roads from '../../data/streets.json' with { type: 'json' }
import water from '../../data/water.json' with { type: 'json' }
import { grid, terrainHeight } from '../../src/world.ts'
import { campus } from '../../src/campus-sites.ts'

const broad = roads.filter(([name]) => name === 'BROAD ST').flatMap(([, , p]) => p)
const checks = []
function record(label, p, reference, measured) {
  const error = Math.hypot(p.x - reference.x, p.z - reference.z)
  const terrain = terrainHeight(p.x, p.z)
  checks.push({ label, x: p.x, z: p.z, error, terrain, ground: measured })
  assert.ok(Number.isFinite(error))
}

const top = grid(47.6205 + 0.49553845 / 111182.946, -122.3493 + 1.55306861 / 75171.005)
record('Needle mast', campus.needle, top)

// Image center in WGS84, estimated intersection pixel (right, down) and
// median 3DEP class 2 return elevation. See docs/geographic-controls.md.
for (const [name, lat, lon, u, v, ground] of [
  ['5TH AVE N', 47.620906, -122.347603, 197, 201, 35.21],
  ['JOHN ST', 47.619742, -122.34886, 190, 170, 40.33],
  ['DENNY WAY', 47.61858, -122.350357, 193, 198, 39.24],
  ['3RD AVE', 47.618246, -122.350789, 191, 199, 37.42],
  ['2ND AVE', 47.617582, -122.351647, 203, 181, 32.995],
  ['1ST AVE', 47.616917, -122.352508, 199, 193, 28.575],
  ['WESTERN AVE', 47.616251, -122.353367, 193, 194, 17.66],
  ['ELLIOTT AVE', 47.615586, -122.354226, 193, 191, 7.74],
  ['ALASKAN WAY', 47.615032, -122.354878, 194, 190, 4.84],
]) {
  const other = new Set(
    roads.filter(([n]) => n === name).flatMap(([, , points]) => points.map((p) => p.join())),
  )
  const point = broad.find((p) => other.has(p.join()))
  assert.ok(point, 'No shared Broad Street node with ' + name)
  record(
    name,
    grid(...point),
    grid(lat + ((200 - v) * 0.00108) / 400, lon + ((u - 200) * 0.0016) / 400),
    ground,
  )
}
for (const [i, u, v] of [
  [39, 142, 337],
  [40, 142, 358],
  [41, 288, 491],
  [44, 732, 571],
  [45, 732, 622],
  [46, 505, 622],
]) {
  record(
    `Pier ${i <= 41 ? 70 : 69} vertex ${i}`,
    grid(...water[0][i]),
    grid(47.616 - (v * 0.002) / 666, -122.358 + (u * 0.004) / 900),
  )
}
for (const { label, x, z, error, terrain, ground } of checks) {
  const values = [x, z, error, terrain, ground].map((v) => v?.toFixed(2) ?? '—')
  console.log('| ' + [label, ...values].join(' | ') + ' |')
}
const streets = checks.filter((c) => c.ground !== undefined)
console.log(
  `${checks.filter((c) => c.error < 3).length}/${checks.length} under 3 m. Largest absolute road elevation delta ${Math.max(...streets.map((c) => Math.abs(c.ground - c.terrain))).toFixed(2)} m.`,
)
