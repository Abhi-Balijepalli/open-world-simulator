# Downtown skyline

Emerald City generates four towers from the [district geometry code](../../src/towers.ts), under Apache-2.0. Geographic profiles use © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), © [OpenMapTiles](https://www.openmaptiles.org/) and USGS King County 2021 LiDAR. Retain the credits and ODbL terms for the derived geographic data in [map sources](../../data/SOURCES.md). Reference pages informed the original shapes and colors. No reference imagery or model files ship with this module.

| Architecture | Source parts | Triangles | Upper bound in bytes |
| --- | ---: | ---: | ---: |
| Columbia Center | 5 | 13,702 | 1,368,176 |
| Rainier Square | 21 | 3,470 | 347,000 |
| 1201 Third Avenue | 4 | 5,118 | 509,776 |
| Smith Tower | 2 | 1,583 | 157,728 |

Geometry budgets count 44 bytes per vertex with normals, color and UVs, plus four bytes per index. The shared district materials reuse 768² facade and roof textures, a 512² window mask and solid trim. Lighting uses the city's window shader and small fixed-color strips. One detail level is batched per source part, retaining its district culling and damage range. Polygon extrusions approximate the collision surfaces. Sloping crowns and projecting trim have no separate collision model. Damage remains per source part, so the joints between nested components can look discontinuous after a collapse.

## Height checks

I converted the USGS returns to game coordinates and compared maximum elevations in four-meter cells to local ground. The figures are approximate because the sampled returns are sparse and the ground slopes. The source files stay intact. [Regression tests](../../tests/towers.test.mjs) check the 32 selected components against the bundled snapshot.

- Columbia Center returns reach about 286 m above grade at the crest. Its lower lobes step down toward 223 m and 156 m. The dark glass and narrow cool strips interpret the [crown lighting installation](https://signsofthetimes.com/seattles-columbia-center-upgrades-digital-signage-environmental-graphics/).
- [Rainier Square](https://www.architecturalrecord.com/articles/15099-rainier-square-by-nbbj) has a swept eastern wall. The 259 m parent at source index 6358 covers the southern wing and would hide the mapped slope. At runtime this footprint supplies a 10 m podium. The 255 m shaft, roof equipment and 20 lower profiles reproduce the observed rise toward 258 m.
- [1201 Third](https://wrightrunstad.com/portfolio/1201-third/) uses granite piers and green glazing. The rounded shoulder and cruciform section use 174 m and 212 m runtime heights instead of 189 m and 219 m. These follow distinct roof bands in the returns. The central cap retains the mapped peak of 236 m.
- The [Smith Tower preservation report](https://www.seattle.gov/documents/Departments/Neighborhoods/HistoricPreservation/HistoricDistricts/PioneerSquare/2025/PSB030525breifingSmithTowerPP.pdf#page=3) informed its light terra-cotta, dormers and blue beacon. Returns put the cornice around 117 m and peak near 140 m.
