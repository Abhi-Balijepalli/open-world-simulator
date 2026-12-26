# Downtown skyline

Emerald City generates ten towers from the [district geometry code](../../src/towers.ts), under Apache-2.0. Geographic profiles use © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), © [OpenMapTiles](https://www.openmaptiles.org/) and USGS King County 2021 LiDAR. Retain the credits and ODbL terms for the derived geographic data in [map sources](../../data/SOURCES.md). Reference pages informed the original shapes and colors. No reference imagery or model files ship with this module.

| Architecture | Source parts | Triangles | Upper bound in bytes |
| --- | ---: | ---: | ---: |
| Columbia Center | 5 | 13,702 | 1,368,176 |
| Rainier Square | 21 | 3,470 | 347,000 |
| 1201 Third Avenue | 4 | 5,118 | 509,776 |
| Smith Tower | 2 | 10,859 | 719,512 |
| Two Union Square | 6 | 6,066 | 605,016 |
| Seattle Municipal Tower | 1 | 5,074 | 507,224 |
| F5 Tower | 1 | 6,680 | 483,200 |
| Russell Investments Center | 5 | 7,107 | 710,128 |
| Rainier Tower | 3 | 1,186 | 118,424 |
| Hyatt Regency Seattle | 2 | 1,688 | 168,624 |

Geometry budgets count 44 bytes per vertex with normals, color and UVs, plus four bytes per index. The shared district materials reuse 1536² facade and 768² roof textures, a 1024² window mask and solid trim. Lighting uses the city's window shader and small fixed-color strips. One detail level is batched per source part, retaining its district culling and damage range. Polygon extrusions approximate the collision surfaces. Sloping crowns and projecting trim have no separate collision model. Damage remains per source part, so the joints between nested components can look discontinuous after a collapse.

## Exterior geometry

[Smith Tower and F5 Tower](../../src/towerRelief.ts) use folded profiles with shared edge vertices. Fly alongside the walls to see the sills, mullions and angled returns catch light independently. Both towers use the same district draws and textures as before. The extra 15,600 triangles add about 0.96 MiB to the geometry budget above. The [facade tests](../../tests/tower-relief.test.mjs) check the glazing folds, window groups, triangle areas and damage ranges.

- Smith Tower’s two granite levels, twenty-two upper office floors and eleven shaft floors follow the [Pioneer Square historic district inventory](https://www.seattle.gov/Documents/Departments/Neighborhoods/HistoricPreservation/HistoricDistricts/PioneerSquare/PioneerSquare-National-Register-Nomination.pdf#page=235). Each opening groups three bronze-framed windows. The [city’s exterior photographs](https://www.seattle.gov/documents/Departments/Neighborhoods/HistoricPreservation/HistoricDistricts/PioneerSquare/2025/PSB030525breifingSmithTowerPP.pdf#page=5) informed the fluted piers, projecting cornices and pairs of medallions on selected courses. The observation terrace and three tiers of dormers belong to the upper shaft.
- F5 Tower’s [expressed diagonal structure](https://www.zgf.com/work/632-daniels-real-estate-the-mark-f5-tower) separates alternating planes of glass. The glazing grid folds at each diagonal, and the horizontal flashings terminate at the sloping roof. The [curtain wall contractor](https://www.harmoninc.com/project/f5-tower-the-mark/) describes the projecting lower fins and steel cladding. The [project’s office floor spacing](https://www.themarkseattle.com/) informs the 4.115 m grid. The individual junctions, setbacks, bay counts and trim profiles are visual estimates.

## Height checks

I converted the USGS returns to game coordinates and compared maximum elevations in four-meter cells to local ground. The figures are approximate because the sampled returns are sparse and the ground slopes. The source files stay intact. [Regression tests](../../tests/towers.test.mjs) check the 50 selected components against the bundled snapshot.

- Columbia Center returns reach about 286 m above grade at the crest. Its lower lobes step down toward 223 m and 156 m. The dark glass and narrow cool strips interpret the [crown lighting installation](https://signsofthetimes.com/seattles-columbia-center-upgrades-digital-signage-environmental-graphics/).
- [Rainier Square](https://www.architecturalrecord.com/articles/15099-rainier-square-by-nbbj) has a swept eastern wall. The 259 m parent at source index 6358 covers the southern wing and would hide the mapped slope. At runtime this footprint supplies a 10 m podium. The 255 m shaft, roof equipment and 20 lower profiles reproduce the observed rise toward 258 m.
- [1201 Third](https://wrightrunstad.com/portfolio/1201-third/) uses granite piers and green glazing. The rounded shoulder and cruciform section use 174 m and 212 m runtime heights instead of 189 m and 219 m. These follow distinct roof bands in the returns. The central cap retains the mapped peak of 236 m.
- The [Smith Tower preservation report](https://www.seattle.gov/documents/Departments/Neighborhoods/HistoricPreservation/HistoricDistricts/PioneerSquare/2025/PSB030525breifingSmithTowerPP.pdf#page=3) informed its light terra-cotta, dormers and blue beacon. Returns put the cornice around 117 m and peak near 140 m.
- [Two Union Square](https://unionsquareseattle.com/wp-content/uploads/2024/08/US_BrokerBrochure_082824.pdf#page=11) uses a 226 m main roof and a 17 m mast. The [west elevation](https://seattle.bairdwealth.com/office-move) shows the striped projecting bays, cylindrical mast support and curved mechanical screen. The model approximates the eastern screen and equipment from returns up to 245 m.
- [Seattle Municipal Tower](https://www.djc.com/news/co/12137817.html) shows a ribbed glass roof over a chamfered shaft. The 3DEP profile puts the eaves near 181 m, the ridge around 205 m and the highest equipment near 220 m.
- [F5 Tower](https://www.geekwire.com/2019/seattles-f5-tower-rises-cloud-city-perks-views-wow-employees-customers/) carries diagonal trim across faceted glass. A sloping plane approximates the fall from approximately 202 m at the northwest to 182 m at the southeast. The taper and brace intersections are artistic estimates.
- [Russell Investments Center](https://commons.wikimedia.org/wiki/File:Seattle_-_Russell_Investments_Center_from_48th_floor_of_1201_Third_Avenue.jpg) steps through three blades and a screened roof. Mapped 159, 167 and 179 m pieces follow the 157, 167 and 176 m bands in the returns.
- [Rainier Tower](https://homepages.bluffton.edu/~sullivanm/washington/seattle/yamasaki/rainier.html) has pale vertical fins over a flared pedestal. The mapped 37 m core meets a suspended 156 m shaft. The flight collision proxy still spans the full shaft footprint below the overhang.
- [Hyatt Regency Seattle](https://en.wikipedia.org/wiki/Hyatt_Regency_Seattle) had a 158 m parent covering both the hotel and conference center. Index 5907 now supplies a 38 m lower podium. Its nested 42, 46, 152 and 160 m parts follow the sampled height bands. The two tall parts have custom facade details.

## Browser inspection

Use the in-game QA camera with the HUD and player hidden. Heights below are relative to terrain. Yaw and pitch are radians.

| View | Grid x | Grid z | Height | Yaw | Pitch |
| --- | ---: | ---: | ---: | ---: | ---: |
| Municipal, F5, Columbia and Smith | 380 | 2014 | 210 | 0.041 | -0.102 |
| F5 diagonal joint | 290 | 2110 | 54.42 | -0.78 | 0.19 |
| Smith observation terrace | 80 | 2452 | 105.50 | -1.96 | -0.017 |
| Downtown from the northeast | 458 | 1304 | 190 | -0.002 | -0.059 |
| Two Union roof | 491 | 1550 | 288 | -0.75 | -0.64 |
| Russell from the waterfront | -231 | 1510 | 176 | -1.05 | -0.117 |
| Rainier Tower overhang | 350 | 1711 | 13 | 2.30 | 0.73 |
