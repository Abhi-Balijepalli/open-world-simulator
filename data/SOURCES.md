# Seattle street and path data

The central layer bounds span 47.593° to 47.633° N and 122.372° to 122.318° W. Each line is clipped to that rectangle. Coordinates are latitude and longitude in WGS84 rounded to six decimals. The layers come from separate sources and can overlap. Neither is a live feed or a complete navigation graph.

## Municipal streets

`streets.json` contains 2,042 centerline segments with 287 distinct names. Each record stores `[ONSTREET, widthInMeters, [[latitude, longitude], ...]]`. Names retain the city's uppercase abbreviations. Surface widths are converted from feet to meters. Zero means that the source provides no positive width.

Credit the City of Seattle, Seattle Open Data street centerlines, via [zwake313/seattle-walkability](https://github.com/zwake313/seattle-walkability/tree/382cb05a31555935b06ee1954ae4a939db84dc25). The upstream file is `data/processed/sidewalk_eligible_streets.gpkg`, dated September 25, 2026 in the GeoPackage. It filters out roads unsuitable for pedestrians, including interstate highways. The export uses the original street fields and converts the horizontal coordinate system from EPSG 26910 to EPSG 4326. Consult [Seattle Open Data](https://data.seattle.gov/) for current municipal terms. Retain the credit and verify the applicable distribution terms before publication.

## OpenStreetMap walking network

`paths.json` contains 26,838 lines, each stored as `[[latitude, longitude], ...]`. These include streets, sidewalks, crossings, paths and trails. They have no route names or classification in the source tiles. They are suitable for map context. Tile simplification and clipping may affect alignment.

**© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**. The derived path database is offered under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Include that attribution and share the path database under ODbL when distributing the game. Keep the derived database available in a machine-readable form.

The original source is the [Geofabrik Washington extract](https://download.geofabrik.de/north-america/us/washington.html) via [singhh213/seattle-walkability](https://github.com/singhh213/seattle-walkability/tree/c78e50cb281f7fa407b8a57917383acf9b37b17f). The upstream manifest records a December 1, 2026 OSM snapshot. The export reads `web/public/data/20261204T184015Z/streets.pmtiles` at zoom 14, removes tile buffers and discards the walkability scores. The source is independent of the municipal dataset.

## Reproduction

Use Python 3.12 in a fresh virtual environment and run the script from an empty working directory. It downloads two pinned GitHub archives, verifies SHA-256 for the source files and writes the source caches and JSON outputs in the working directory. Keep only the generated JSON files for distribution.

```sh
python -m pip install pmtiles==3.8.2 mapbox-vector-tile==2.3.0 pyproj==3.8.0 shapely==2.2.0
python /path/to/extract.py
```

| File | SHA-256 from the verified export |
| --- | --- |
| streets.json | `c7bc186fb73f3adf04cf11ce4224f281baa4dd80caa39f9187d766eb6e7c4513` |
| paths.json | `f11bb2bf792199bbd97990f0591d03997def455b42540b672df2d1fde38bdc6a` |

## OpenStreetMap buildings and water

**© [OpenMapTiles](https://www.openmaptiles.org/) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**. Distribute the independently derived building and water databases under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Preserve both credits in the map UI. OpenMapTiles supplies the schema. No style or imagery from the upstream app is used.

Source archive [michaelthoreau/pedestrian-sketchiness-map](https://github.com/michaelthoreau/pedestrian-sketchiness-map/tree/8733f95d715a8c79056c0d5af1d81e2a20120c74) contains `public/basemap-seattle.pmtiles`, a Planetiler OpenMapTiles build from a [BBBike Seattle extract](https://download.bbbike.org/osm/bbbike/Seattle/). Tile metadata records December 26, 2025 for OSM replication and December 30, 2025 for the build. The OSM layers are snapshots from different dates.

- `buildings.json` contains 6,540 building outlines as `[renderHeightInMeters, points]`. Polygon exteriors are selected by centroid, merged by feature ID and height across neighboring tiles, and filtered for valid geometry and a minimum area of roughly ten square meters. Points are latitude-longitude pairs. Height comes from the tiles' render_height field and may be inferred. Values of five meters, the prevalent default, and nonpositive values become zero to request a visual fallback. 4,216 heights use this sentinel. Overlapping building parts, absent courtyards and incomplete heights limit accuracy.
- `water.json` contains the two main water exteriors in bounds, Elliott Bay and Lake Union. The export merges tile outlines of lakes, rivers and ocean, clips to the coverage rectangle and omits small pools and interior rings. Treat boundary edges as clipping lines, not coastlines.
- Both exports use zoom 14. Rings close implicitly by joining the final vertex to the first. Six-decimal output precision does not guarantee equivalent measurement accuracy.

Keep `extract.py`, `footprints.py` and `water.py` in the same directory. In the same Python environment, run `python /path/to/footprints.py` and `python /path/to/water.py` from your working directory. They share a SHA-256-checked local cache, `base.pmtiles`. The pinned GitHub archive is over 180 MB and the source tile database is about 33 MB.

| File | SHA-256 from the verified export |
| --- | --- |
| buildings.json | `b94bf2795d8fa38d60f027a4e2fa0f9f878d0149545e45f06567c61d5ba733af` |
| water.json | `c01b5499b03c84dbf016376738bd0f6749a2fd94225eb5af2d2a5e7e9c9fd517` |

## Northern districts and extended shoreline

The [Interbay and Ballard export notes](../docs/north-geography.md) record source dates, extents, filtering, hashes and rebuild instructions. `north-streets.json` adds 4,256 links from the same pinned SDOT source and retains the City of Seattle and upstream credits above. `north-buildings.json` contains 34,818 building and building-part exteriors from the same OpenMapTiles snapshot, with heights supplemented from 2021 USGS 3DEP. The original central building IDs and their separate roof index remain intact.

The runtime uses `shoreline.json`, eight unclosed land and hole rings with 2,569 vertices covering 47.585–47.699° N, 122.456–122.303° W. This replacement for the two original water exteriors allows travel between Lake Union, the Ship Canal and Salmon Bay. The map and collision system use the even–odd rule. The clip edge and small omitted islands remain approximations. Central `water.json` remains available for comparison. Run `python /path/to/tools/geography/shoreline.py` in the PMTiles cache. The checked output has SHA-256 `b6697d9fcaea4f26e8781146200b58b7732bc9b3309f83bbdba4fb4a007d408d`.

Both `north-buildings.json` and `shoreline.json` are derivative databases © [OpenMapTiles](https://www.openmaptiles.org/) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Retain these notices and corresponding downloads in Credits. Height estimates also credit USGS 3DEP.

## Stadium district

The southern strip spans 47.585°–47.593° N and 122.360°–122.318° W. It shares the [northern export's](../docs/north-geography.md) pinned SDOT GeoPackage, OpenMapTiles archive, LiDAR workflow and source credits. Run `python3 /path/to/tools/geography/sodo.py` in a separate cache containing the same `streets.gpkg` and `base.pmtiles`. The exporter clips against the bundled shoreline. The two source tables append after the center and north so existing indices retain their meaning.

- [SoDo streets](sodo-streets.json) contains 119 additional centerline records, credited to the City of Seattle under the [municipal street terms](#municipal-streets). Across all three tables there are 6,417 records and 784 street names. The historic Alaskan Way branch under the Aquarium plaza remains in the source index for bookmark compatibility. The game omits it from the road surface.
- [SoDo outlines](sodo-buildings.json) contains 200 building exteriors. The exporter kept 32 supplied heights and estimated 150 from the [USGS 3DEP King County 2021 survey](https://usgs-lidar-public.s3.amazonaws.com/WA_KingCo_1_2021/ept.json). Eighteen use generated heights in play. The depth 8 sample covers 75 EPT tiles and 1,207,886 points. Its tile digest is `7b72dc14bfc69b18fdd4f18c15789837e5decd6bd4d8151df9ee64b6e5946884`.
- The [stadium models](../docs/asset-library/stadium-district.md) replace 19 overlapping footprint extrusions across the two sides of the original southern boundary. The two venues have a separate collision mesh for the fields, seating bowls, roofs and major structures. Small decorative pieces have no collision.

The SoDo building database is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and © [OpenMapTiles](https://openmaptiles.org/), available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Credit USGS for the elevation supplement.

## Building context and storefronts

The two tables below use the same December 19, 2026 [BBBike Seattle extract](https://download.bbbike.org/osm/bbbike/Seattle/) and footprint order as the [wall records](#building-finishes), plus the new SoDo layer. Both are derived databases © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and © [OpenMapTiles](https://openmaptiles.org/) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Download the tables through **P → Credits**. The scripts verify the PBF hash specified in [facade_tags.py](../tools/geography/facade_tags.py). Use the same Python packages as the wall exporter.

```sh
python3 tools/geography/building_context.py /path/to/Seattle.osm.pbf
python3 tools/geography/storefront_names.py /path/to/Seattle.osm.pbf
```

[Building context](building-context.json) has one base64 string each for downtown, north and SoDo. Each unfiltered outline has three bytes. The first byte uses the low three bits for building use and the next bits for roof form. The remaining bytes record construction year minus 1800 and the number of levels. Zero in any field means unknown. The [decoder](../src/buildingContext.ts) defines the categories. At least 90% polygon intersection over union and centers within 1.5 m were required. The join rejects conflicting candidates. There are 26,010 matches, including 23,922 uses, 346 roof forms, 2,377 years and 2,509 floor counts. These fields overlap.

[Storefront names](storefront-names.json) lists 2,733 public retail, dining and service points. Rows give name, latitude, longitude, layer, outline index, interior style and OSM node ID. The exporter includes ground-level and unclassified levels, excluding marked private access and inactive points. Of these points, 2,213 have one clear host within 1.5 m. Negative layer and outline values identify the remaining 520 directory-only points. Signs require additional street frontage, space and grade checks. Branches retain separate IDs. Opening status, business locations and entrances may have changed since the snapshot.

The scene generates lettering and shop interiors locally. Business names identify locations. Trademarks belong to their owners. The source photos and street panoramas used for visual comparison are excluded from the game files.

## Terrain and aerial photography

The [USGS 3DEP bare-earth service](https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer) and [National Map NAIP natural-color imagery](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/) provided public-domain US government mapping products on 2026-12-24. Credit USGS and USDA NAIP. Photography is a snapshot, with its own shadows and time of capture. The map is not a survey or live imagery. The image service can use overviews. Aerial photos are distinct from the vector layer credits above.

The [USGS vertical reference](https://data.usgs.gov/datacatalog/data/USGS%3A77ae0551-c61e-4979-aedd-d797abdcde0e) is NAVD88 in meters in this part of the US. The local approximation at 47.6205° N uses WGS84 differential scales 75,171.005 m per degree longitude and 111,182.946 m per degree latitude, then a 30° rotation. No geoid height is added. The tidal plane at zero and a 1.6 m minimum dry deck at mapped land edges are gameplay approximations. Lake Union, ramps, bridges, tunnels, docks and offshore areas need additional hydrologic or structural layers.

Rebuild with Python 3.11, numpy 2.4.6, rasterio 1.4.4, scipy 1.17.1 and requests 2.34.2 using `python tools/geography/terrain.py /path/to/empty-cache`. The process records URLs, bounds, pixel sizes and original SHA-256 digests in `terrain-sources.json`. For identical reproduction keep the checked source cache. Network responses can change. The JPEGs are original exports. Grids use 4 m nominal spacing on campus, 10 m downtown and in the northern grid, 100 m regionally and 500 m in the distant mountains, with 0.1 m vertical quantization except distant ranges at 1 m. Each layer stores zlib-compressed little-endian signed 16-bit deltas in row order from the northwest. Coarse boundary values are interpolated onto neighboring edges. Mesh and gameplay queries share the same triangle diagonal.

The north layer adds a 901 × 1,181 elevation grid plus a 2,200 × 2,884 NAIP orthophoto. The [tree cover notes](../docs/vegetation/README.md) describe the two canopy estimates derived from the USGS and USDA products. All terrain inputs have checked digests in `terrain-sources.json`.

## Building finishes

The three tables below supplement the bundled building outlines. They preserve the original central and northern row numbers, including rows skipped at runtime. Rebuild the tables if either layer is reordered. All three derived tables are available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) in Credits. Retain © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and © [OpenMapTiles](https://www.openmaptiles.org/) plus the additional credits below. The [asset manifest](../docs/asset-library/manifest.json) records output digests.

- **Wall tags.** [BBBike Seattle](https://download.bbbike.org/osm/bbbike/Seattle/) supplied a December 19, 2026 OpenStreetMap snapshot. `facade-tags.json` stores 764 records with 642 known materials and 229 colors. Each row gives the layer (0 central, 1 north), outline index, `building:material`, `building:colour` and OSM source identifier. Empty strings mean unknown. The join requires at least 90% intersection over union, centroids within 1.5 m and a unique compatible candidate. The [extractor](../tools/geography/facade_tags.py) checks the original PBF digest. Retain that snapshot for reproduction. The live URL changes and `--refresh` permits a new snapshot.
- **Masonry.** Credit the City of Seattle, Department of Construction and Inspections, [unreinforced masonry inventory](https://www.arcgis.com/home/item.html?id=df4bb1fb40274356bab2cd3bff0c82ee). The [GeoJSON query](https://services.arcgis.com/ZOyb2t4B0UYuYNYH/arcgis/rest/services/SDCI_Unreinforced_Masonry_Buildings/FeatureServer/1/query?where=1%3D1&outFields=*&outSR=4326&f=geojson) on December 24, 2026 returned 1,102 points with file SHA-256 `5fd9422231d7f62ace04f89be5bde76b27350c74d6be4cd7e15e67b6a2704393`. `masonry.json` contains only the indices of 410 central and 117 northern outlines. The [join](../tools/geography/masonry.py) keeps points inside exactly one outline and merges repeated addresses. A structural record suggests masonry. The exterior can have different cladding. A mapped exterior material takes precedence.
- **Roof colors.** Credit USGS and USDA NAIP for the four [aerial exports](terrain-sources.json). The [sampler](../tools/geography/roof_colors.py) avoids edges and rejects low light, greenery, saturated pixels and inconsistent samples. It requires three or more agreeing interior pixels. `roof-colors.json` has 3,938 central and 11,030 northern estimates. Two Base64 byte arrays index a shared sRGB palette from 1. A zero selects the default finish. Shadows, roof equipment and image displacement can still affect estimates. The aerial samples apply only to roofs.

Run these offline from the repository root with Python 3.11. The wall extractor uses osmium 4.4.0 and Shapely 2.2.0. The roof sampler uses Pillow 11.0.0 and NumPy 1.26.4.

```sh
python3 tools/geography/facade_tags.py /path/to/Seattle.osm.pbf
python3 tools/geography/masonry.py /path/to/SDCI.geojson
python3 tools/geography/roof_colors.py
```

The [architecture notes](../docs/asset-library/architecture.md#building-finishes) describe the historic storefront references, photographed materials, live coverage after filtering and the three inspection viewpoints.


## Roof elevation estimates

`roof-heights.json` is a supplement keyed to zero-based indices of the exact `buildings.json` snapshot above, distributed under the same ODbL terms. It credits OpenMapTiles, OpenStreetMap contributors and USGS 3DEP. [King County 2021 USGS technical report](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/metadata/WA_KingCounty_2021_B21/WA_KingCo_1_2021/reports/WA_KingCounty_2021_B21_Lidar_Delivery_1_Technical_Data_Report.pdf) documents NAVD88. The [public EPT archive](https://usgs-lidar-public.s3.amazonaws.com/WA_KingCo_1_2021/ept.json) uses EPSG:3857 coordinates. Its Z values are already metric, checked against the surveyed campus ground and approximately 226 m Needle tip elevation. The original survey's US foot conversion must not be applied a second time.

The Aurora Avenue N crossing of the SR 99 cut uses SDOT segment 19717 and the bridge tags on OpenMapTiles features 2437383062 and 2437383082. The bare-earth model runs about 9 m below the roadway. For this segment, `src/urbanSurface.ts` blends the approaches into a plane fitted to 104 class 17 bridge deck returns from the same King County survey within 8 m of the centerline. The root mean square residual is 4.4 cm.

On 2026-12-24, 107 LAZ nodes through depth seven provided 2,118,845 in-bounds returns. SHA-256 of concatenated source nodes in lexical key order is `2a7617a69192fcd0a64fab9dca840ffa008442237ec7bc20f9bd8a0248e6b11c`. Use the DEM cache from the previous section with `python tools/geography/lidar.py /path/to/cache`, also installing laspy 2.7.0, lazrs 0.9.0, shapely 2.2.0 and pyproj 3.7.2.

The estimator samples interior unclassified returns relative to bare earth. It rejects sparse, low or highly variable samples, then takes the 68th percentile. Of 4,216 missing source heights, 2,113 receive estimates, with 2,103 still using procedural fallbacks. Tree cover, newer construction, overlapping parts and multi-level roofs limit accuracy. No nonzero original value is replaced. Regenerate the supplement whenever the underlying footprints change.

## Grade corrections and street fixtures

`passages.json` is a derived geometry layer from the bundled building and street records described above and in [northern geography](../docs/north-geography.md). The original records stay intact. Each row refers to a zero-based building index within its original layer, an anchor coordinate and one or more section indices in the concatenated Seattle and northern street lists. An imported replacement layer bypasses the core corrections.

To regenerate the file, run `python3 tools/geography/passages.py` with Shapely 2 installed. The script cuts street corridors through 21 overlapping upper building parts and clips 16 peripheral outlines where the road passes the corner. Coordinates are local grid meters. Wall positions, service openings and the 5.75 m design clearance over the highest sampled road point are estimates for gameplay. No field survey of overhead heights was used. The Seattle street data and OpenStreetMap building credits and source terms apply to the derived data. The geometry layer does not include the user's local map files.

Street blades use the names on intersecting centerlines. Lamp, bin and hydrant positions are inferred from the curb profile, nearby mapped trees and building outlines. The city survey report includes the projected Seattle centerlines and carries the same street attribution.
