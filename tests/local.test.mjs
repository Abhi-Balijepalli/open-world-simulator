import { test } from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { resolveStreetName } from '../src/local.ts'
import { matchHeights } from '../src/heights.ts'
import { importOutlines } from '../src/outlines.ts'
import { streetNames } from '../src/streets.ts'

test('search accepts expanded street suffixes without changing any exact city names', () => {
  for (const name of streetNames) assert.equal(resolveStreetName(name), name)
  for (const [full, current] of [
    ['West Queen Anne Driveway', 'W QUEEN ANNE DRWY'],
    ['Maynard Alley South', 'MAYNARD AL S'],
    ['Post Alley', 'POST AL'],
    ['Canton Alley South', 'CANTON AL S'],
    ['Elliott Bay Trail', 'ELLIOTT BAY TRL'],
    ['Mountains-to-Sound Trail', 'MOUNTAINS TO SOUND TRL'],
    ['Portside Trail', 'PORTSIDE TRL'],
    ['Broad Street', 'BROAD ST'],
    ['  East   Pike Street ', 'E PIKE ST'],
    ['Court Place', 'COURT PL'],
    ['South Lane Street', 'S LANE ST'],
    ['Post Alley North', 'POST ALLEY NORTH'],
  ])
    assert.equal(resolveStreetName(full), current)
})

const point = (x, y) => [47.61 + y / 111182.946, -122.33 + x / 75171.005]
const box = (x, y, w, d) => [point(x, y), point(x + w, y), point(x + w, y + d), point(x, y + d)]

test('area matching honors supplied heights, concave rings and the best reciprocal overlap', () => {
  const local = [
    [0, box(0, 0, 25, 25)],
    [49, box(50, 0, 30, 30)],
    [0, [point(90, 0), point(115, 0), point(115, 8), point(98, 8), point(98, 30), point(90, 30)]],
    [0, box(130, 0, 25, 25)],
  ]
  const source = [
    [6, box(2, 0, 25, 25)],
    [22.3, box(0.1, 0, 25, 25).reverse()],
    [157, box(50, 0, 30, 30)],
    [16, box(90, 0, 25, 30)], // full bounding box, incompatible floor plan
    [12, box(140, 0, 25, 25)],
  ]
  const { buildings, matched, parts } = matchHeights(local, source)
  assert.equal(matched, 1)
  assert.equal(parts, 0)
  assert.deepEqual(
    buildings.map(([h]) => h),
    [22.3, 49, 0, 0],
  )
  assert.equal(local[0][0], 0)
})

test('a high-rise setback retains its own footprint on a wider podium', () => {
  const podium = box(0, 0, 110, 80)
  const tower = box(5, 10, 50, 60)
  const source = [
    [12, podium],
    [259, tower],
    [11, box(70, 40, 24, 35)],
    [144, box(80, 10, 60, 60)],
  ]
  const result = matchHeights([[0, podium]], source)
  assert.deepEqual(result, {
    buildings: [
      [12, podium],
      [259, tower],
    ],
    matched: 1,
    parts: 1,
  })
})

test('HARN Washington North uses survey feet and EPSG 1901, heights require explicit units', async () => {
  const make = (properties, x = 1269610, y = 227693) => ({
    type: 'Feature',
    properties,
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [x, y],
          [x + 60, y],
          [x + 60, y + 60],
          [x, y + 60],
          [x, y],
        ],
      ],
    },
  })
  const geo = {
    type: 'FeatureCollection',
    crs: { type: 'name', properties: { name: 'EPSG:2926' } },
    features: [make({ HEIGHT: 23, AREA: 3600 }), make({ HEIGHT_FT: 100 }, 1269800)],
  }
  const bytes = zipSync({ 'local.geojson': strToU8(JSON.stringify(geo)) })
  const rows = await importOutlines(new File([bytes], 'local.zip'))
  // PROJ 9 / pyproj 3.7.2 inverse state plane then HARN → WGS84 (3).
  assert.deepEqual(rows[0][1][0], [47.614286, -122.336828])
  assert.deepEqual(
    rows.map(([h]) => h),
    [0, 30.48],
  )
})
