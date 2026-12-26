# Seattle vegetation

The [USGS 3DEP King County 2021 LiDAR](https://usgs-lidar-public.s3.amazonaws.com/WA_KingCo_1_2021/ept.json), [USGS bare-earth terrain](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) and [USDA NAIP natural-color orthophotography](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/) used for [the map](../../data/SOURCES.md) are public-domain US government mapping products. The Seattle canopy file contains estimates derived solely from those products. See the map source notes for retrieval dates, extents, hashes, cache and dependencies.

Run `python tools/geography/canopy.py /path/to/cache` after building the terrain and LiDAR caches. The script selects unclassified returns 1.1–43 m above bare earth on green surfaces, rejects isolated returns and consolidates nearby peaks. It uses the higher-resolution Seattle Center data inside its extent and the city exports elsewhere. It writes `assets/vegetation/crowns.json` as compact rows of nominal east, nominal south, estimated decimeters above ground and green-channel brightness. The original orthophotos use 75,000 and 111,200 grid units per degree respectively, with the Space Needle at the origin. The runtime applies the same local metric correction and rotation used for the underlying terrain.

13,283 candidate centers were estimated from 2,118,845 returns, including 2,263 in the 1.44 × 1.44 km corridor. Exact tree count, species, individual stem location and current condition cannot be inferred from this analysis. LiDAR and orthophotography come from different vintages. Obscured, newly planted and deciduous specimens can be missed. Mixed roof and foliage returns can overestimate height. Buildings and roads are separate layers used for runtime exclusion.

## Northern trees and grass

The [northern survey](../north-geography.md) supplies 22,998,868 returns. Run `python /path/to/tools/geography/north_canopy.py /path/to/terrain-cache` from the directory containing its `lidar/` cache. The generator reads the matching `north.dem` and the bundled `north.jpg`, excludes the existing central footprint, selects peaks above 5.5 m and keeps one dominant crown per 15 m cell. It retains the measured center of each peak. Of 65,253 candidates, 41,791 are saved to [north-crowns.json](../../assets/vegetation/north-crowns.json) before game-specific exclusions. The checked file has SHA-256 `323c738cee1c540f2b77b51fe4d18f53297955a8b0e73751ae88530fe466fd51`.

The renderer groups trees in 384 m cells before checking individual visibility. Near ground, [grass clumps](../../src/grassland.ts) follow the same terrain triangles as the pilot. Ten curved blades per instance bend with a spatial wind field. Roots taper below the terrain on slopes. The program samples local green cover and rejects road surfaces, buildings and modeled landmarks. Green rooftops, tree canopy and baked aerial shadows can confuse this inference. Individual blades receive shadows without casting them.

The [Seattle Center lawn photographs](https://www.seattlecenter.com/Documents/About/PlansAndProjects/SeattleCenter-SiteStandards-2022_Part2.pdf#page=49) informed the turf palette. A [procedural pattern in world coordinates](../../src/groundFinish.ts) makes drier areas appear warmer and shorter, with the same broad patches on the terrain and the individual clumps. The pattern simulates local variation without measuring soil moisture. Run `node --experimental-strip-types --test tests/grassPatch.test.mjs` to check blade shape, placement and color variation.

## Runtime asset inventory

The Emerald City team created the procedural meshes and textures under [Apache 2.0](../../LICENSE). Retain the repository license and notices when redistributing. The mapping products cited above are credited to USGS and USDA. The 249,042-byte crown file contains only measured and inferred values. The meshes and maps below ship as generator code with no additional binary downloads. All are visual assets with no collision geometry.

| Asset and category | Source in this repository | Near / middle / far triangles | Generated texture | Status |
| --- | --- | --- | --- | --- |
| Broadleaf canopy | [Tree generator](../../src/vegetationMesh.ts) | 2,516 / 348 / 34 | Shared 1536 × 1024 atlas | In game |
| Fir canopy | [Tree generator](../../src/vegetationMesh.ts) | 1,400 / 226 / 24 | Shared 1536 × 1024 atlas | In game |
| Shrubs and grasses | [Understory](../../src/vegetationMesh.ts) | 364 each, near only | Shared 1536 × 1024 atlas | In game |
| Root contact shading | [Canopy batches](../../src/vegetation.ts) | 2 each, through middle distance | 128 × 128 | In game |
| Street tree grates | [Sidewalk wells](../../src/vegetationWells.ts) | 32 each, fixed | 256 × 256 | In game |
| Fallen maple leaves | [Sidewalk wells](../../src/vegetationWells.ts) | 10 each, fixed | Vertex tint | In game |

[Leaf and bark atlas](../../src/vegetationAtlas.ts) generation is deterministic. Placement uses the current building layer, district streets and terrain. Street grates are inferred where a tree falls in the raised sidewalk run outside ramp approaches. The stock map produced 217 grates in the browser review. These placements and species are artistic approximations.

Mature broadleaf crowns spread up to 22% wider where road clearance permits. Their overlapping lobes retain depth from the air. Shaded inner sprays, translucent tips and leaf edges respond to the sun and sky. The renderer compensates for transparent black in the lower-resolution atlas mip levels. Seeded spatial variation introduces copper and gold stands while conifers remain green. The stock map adds 1,596 curled fallen leaves around sidewalk maples.

Canopy batches use up to ten main-pass draws. Near, middle and far limits in meters are 22 / 130 / 800 on Performance, 50 / 220 / 1,300 on Balanced, 84 / 350 / 1,850 on Realistic and 125 / 480 / 2,500 on Ultra. The first two ranges cast directional shadows when enabled. A light breeze bends the crowns and flutters the tips. Shadow silhouettes hold the static tree shape between sun atlas updates. Abrupt LOD changes and visible cutouts at very close range remain possible.

[Frustum culling](../../src/vegetationView.ts) removes distant trees outside the camera view with a guard band for 7 m of travel and 6 degrees of rotation. The two closer tiers keep off-camera shadow casters. The view cache also refreshes when the camera projection or quality changes.

On the Realistic preset at 1440 × 900, the Seattle Center view from local x −139 m, z −302 m, height 147 m above terrain, yaw −0.016 and pitch −0.165 radians submitted 1,003 distant trees and 31,902 distant tree triangles. The earlier meshes drew 5,566 and 102,372, respectively. A 90-interval Chromium sample on the Apple M5 Pro via ANGLE Metal measured 120 animation callbacks per second and an 8.5 ms p95 interval at that stationary view with the HUD and suit hidden. This sample measures browser callback pacing. GPU timings and sustained flight require separate tests.
