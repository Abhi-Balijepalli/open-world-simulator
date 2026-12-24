# Seattle vegetation

The [USGS 3DEP King County 2021 LiDAR](https://usgs-lidar-public.s3.amazonaws.com/WA_KingCo_1_2021/ept.json), [USGS bare-earth terrain](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) and [USDA NAIP natural-color orthophotography](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/) used for [the map](../../data/SOURCES.md) are public-domain US government mapping products. The Seattle canopy file contains estimates derived solely from those products. See the map source notes for retrieval dates, extents, hashes, cache and dependencies.

Run `python tools/geography/canopy.py /path/to/cache` after building the terrain and LiDAR caches. The script selects unclassified returns 1.1–43 m above bare earth on green surfaces, rejects isolated returns and consolidates nearby peaks. It uses the higher-resolution Seattle Center data inside its extent and the city exports elsewhere. It writes `assets/vegetation/crowns.json` as compact rows of nominal east, nominal south, estimated decimeters above ground and green-channel brightness. The original orthophotos use 75,000 and 111,200 grid units per degree respectively, with the Space Needle at the origin. The runtime applies the same local metric correction and rotation used for the underlying terrain.

13,283 candidate centers were estimated from 2,118,845 returns, including 2,263 in the 1.44 × 1.44 km corridor. Exact tree count, species, individual stem location and current condition cannot be inferred from this analysis. LiDAR and orthophotography come from different vintages. Obscured, newly planted and deciduous specimens can be missed. Mixed roof and foliage returns can overestimate height. Buildings and roads are separate layers used for runtime exclusion.

## Runtime asset inventory

The Emerald City team created the procedural meshes and textures under [Apache 2.0](../../LICENSE). Retain the repository license and notices when redistributing. The mapping products cited above are credited to USGS and USDA. The 249,042-byte crown file contains only measured and inferred values. The meshes and maps below ship as generator code with no additional binary downloads. All are visual assets with no collision geometry.

| Asset and category | Source in this repository | Near / middle / far triangles | Generated texture | Status |
| --- | --- | --- | --- | --- |
| Broadleaf canopy | [Tree generator](../../src/vegetationMesh.ts) | 2,516 / 348 / 18 | Shared 1536 × 1024 atlas | In game |
| Fir canopy | [Tree generator](../../src/vegetationMesh.ts) | 1,400 / 226 / 20 | Shared 1536 × 1024 atlas | In game |
| Shrubs and grasses | [Understory](../../src/vegetationMesh.ts) | 364 each, near only | Shared 1536 × 1024 atlas | In game |
| Root contact shading | [Canopy batches](../../src/vegetation.ts) | 2 each, through middle distance | 128 × 128 | In game |
| Street tree grates | [Sidewalk wells](../../src/vegetationWells.ts) | 32 each, fixed | 256 × 256 | In game |

[Leaf and bark atlas](../../src/vegetationAtlas.ts) generation is deterministic. Placement uses the current building layer, district streets and terrain. Street grates are inferred where a tree falls in the raised sidewalk run outside ramp approaches. The stock map produced 217 grates in the browser review. These placements and species are artistic approximations.

Canopy batches use up to nine main-pass draws. Near, middle and far limits in meters are 22 / 130 / 800 on Performance, 50 / 220 / 1,300 on Balanced, 84 / 350 / 1,850 on Realistic and 125 / 480 / 2,500 on Ultra. The first two ranges cast directional shadows when enabled. Gusts and leaf flutter change with rain. Shadow silhouettes hold the static tree shape between sun atlas updates. Abrupt LOD changes and visible cutouts at very close range remain possible.
