# Seattle Center to Elliott Bay geographic checks

The 2026-12-24 check compared both original Downloads files locally. The bundled 2026 SDOT street layer and 2025 OpenStreetMap buildings remain the default. Names, dimensions and credits for these layers appear in [map sources](../data/SOURCES.md). Neither original file nor its private extracted geometry is in Git.

## Building Outlines 2023

`Building_Outlines_2023_5657338237509859677.zip` contains a polygon shapefile, SHX, DBF, PRJ, CPG and XML. The 38,477,795-byte file has SHA-256 `b8efbc6d811d78655fe532b4b01e284907624a9834f829819e70c4435f17896b`. The [Seattle Enterprise GIS Data Team](https://services.arcgis.com/ZOyb2t4B0UYuYNYH/ArcGIS/rest/services/Building_Outlines_2023/FeatureServer/0) credits hand tracing of King County 2023 EagleView orthoimagery. The archive was packaged on June 25, 2026. The [public ArcGIS item](https://www.arcgis.com/home/item.html?id=1ea2f226716e417e8a554476f4337c51) carries a city accuracy disclaimer. The ZIP supplies no explicit redistribution grant. Use a local copy only pending rights confirmation.

There are 222,349 polygon records. The projected bounds convert to approximately 47.4935–47.7355° N, 122.4380–122.2357° W. Fields are AREA, COMMENT_, OUTLINE_ID, PIN, CENTROID_X and CENTROID_Y. None describes building height. The importer treats the PRJ as [NAD83(HARN) Washington North, US survey feet](https://epsg.io/2926), using [EPSG operation 1901](https://epsg.io/1901) to WGS84. Its coordinate-frame rotations change sign for the Proj4 position-vector convention. A synthetic point converted through PROJ independently agrees at stored six-decimal precision. The datum adjustment near downtown is about 1.1 m west and 0.6 m north relative to skipping it.

After clipping, winding and minimum-area filtering, 4,773 exterior rings remain. A Shapely cross-check against the 6,540 bundled exteriors found 4,494 local rings and 6,331 bundled records overlapping an opposite-layer polygon by at least 10 m². The 279 local and 209 bundled unmatched records warrant review. Coverage, part granularity, year, area and courtyard handling can all cause mismatches. Local and bundled union areas were approximately 3.86 and 3.77 km² respectively. Neither layer certifies a particular building's current status.

The importer preserves all usable explicit heights. For missing heights, it indexes overlapping bundled records in 0.001° cells, then estimates shared polygon area using 64 horizontal slices, refining borderline candidates to 512. It chooses the largest reciprocal overlap when both fractions reach 75%. Shapely intersection against the accepted pairs confirmed the threshold for all 2,221 transfers after refinement. Of these, 678 came from the original OSM layer and 1,543 from the USGS roof supplement. A distinct part at least 35 m tall and higher than the matched podium can retain its own ring if at least 93% contained and occupying 4% to under 75% of the local exterior. This retains 416 tower parts and avoids raising an entire podium to its tallest roof. There are 5,189 records before render filters, 2,552 still using generated heights. The local layer has 171 records at least 100 m tall, compared with 214 bundled. It retains the 286 m and 259 m source heights.

## February 2020 street archive

`osm-2020-02-10-v3.11_washington_seattle.mbtiles` has 130,879,488 bytes and SHA-256 `b6a2fe988ed1fa89719a2bec5d1c2fd44ec8d578b0af419dac552e1b361704d2`. Its planettime is 1581292800000 ms UTC. OpenMapTiles 3.11 stores vector PBF tiles with TMS rows at zooms 0–14 in Web Mercator, spanning 46.608–48.528° N, 123.931–121.335° W. The 16 layers include transportation, transportation_name, building, water, landcover and POI. Render heights, minimum heights and peak elevations occur in the schema. No continuous elevation model is provided. The archive credits © [MapTiler](https://www.maptiler.com/copyright/) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Existing OSM-derived bundled layers retain ODbL 1.0. The archive's distribution terms require separate review before any public reuse.

The [offline comparison](MBTILES.md) found 984 clipped named line fragments, 288 normalized names and 230 matching municipal names. The browser read 12 zoom-14 tiles and found 289 historical names, sharing the same 230 of 287. Its bounding-box filter can retain boundary fragments. The city map search now recognizes spelled-out addresses, including seven additional historical labels through ALLEY → AL, TRAIL → TRL and DRIVEWAY → DRWY. With these extra spellings 237 historical names resolve to unique current names. Exact current names take precedence. No archived geometry replaces newer streets.

For the seven extra matches, dissolve each name's projected fragments, buffer the historical line by 5 m, intersect with the corresponding current line and divide by that line's length. The approximate fractions were 85% for West Queen Anne Driveway, 88% for Elliott Bay Trail, 94% for Post Alley, 98% for Portside Trail and 100% each for Maynard Alley South, Canton Alley South and Mountains-to-Sound Trail. Some historical lines extend much farther than the selected municipal subset. The older Broad Street intersections with Fifth Avenue N and Fourth Avenue N differ by approximately 24 and 12 m respectively. Retain the municipal topology.

## Northern expansion check

The [northern map](north-geography.md) and [SoDo extension](../data/SOURCES.md#stadium-district) bring the live search index to 784 names. The archive worker still compares the same 12 tiles with the original 287 SDOT names. The expanded renderer instantiated 41,453 structures from 41,558 outlines. Loading the 2023 ZIP in a fresh Chromium session retained 5,189 central outlines, 34,818 northern outlines and 200 SoDo outlines and produced 40,129 structures after runtime exclusions. The original layer returned on restore. Both source file digests matched before and after the test.

## Broad Street controls

Run `node tools/geography/controls.mjs` to recompute the local positions, elevations and horizontal distances from the checked-in geometry and fixed observations. Coordinates X and Z are rotated local meters. Ground elevations are NAVD88 meters. The first row compares the modeled mast axis to the median XY of four 2021 USGS LiDAR returns above 225 m within 40 m of the Needle. The highest return was 226.24 m, compared with a nominal 226.0 m modeled tip. Each street row is a shared SDOT vertex with Broad Street. Pier rows check the [Pier 70](https://web.seattle.gov/DPD/HistoricalSite/QueryResult.aspx?ID=1165553302) and [Pier 69](https://www.portseattle.org/places/port-seattle) OSM water boundary vertices.

| Control | X | Z | Horizontal difference | Terrain | LiDAR ground |
| --- | ---: | ---: | ---: | ---: | ---: |
| Needle mast | 0.00 | 0.00 | 1.63 | 41.60 | — |
| 5TH AVE N | 133.04 | 24.69 | 0.95 | 35.20 | 35.21 |
| JOHN ST | -13.49 | 89.52 | 9.49 | 40.27 | 40.33 |
| DENNY WAY | -175.55 | 145.14 | 2.19 | 39.36 | 39.24 |
| 3RD AVE | -222.24 | 161.07 | 2.72 | 37.30 | 37.42 |
| 2ND AVE | -315.01 | 192.75 | 5.77 | 33.00 | 32.99 |
| 1ST AVE | -408.03 | 224.42 | 2.12 | 28.60 | 28.57 |
| WESTERN AVE | -500.97 | 256.26 | 2.77 | 17.59 | 17.66 |
| ELLIOTT AVE | -593.86 | 288.01 | 3.42 | 7.76 | 7.74 |
| ALASKAN WAY | -667.10 | 316.85 | 3.50 | 4.80 | 4.84 |
| Pier 70 vertex 39 | -830.57 | 227.73 | 1.17 | 1.60 | — |
| Pier 70 vertex 40 | -835.18 | 234.83 | 1.29 | 1.60 | — |
| Pier 70 vertex 41 | -812.79 | 296.92 | 2.44 | 1.60 | — |
| Pier 69 vertex 44 | -699.39 | 394.88 | 1.37 | 1.60 | — |
| Pier 69 vertex 45 | -707.68 | 409.22 | 1.20 | 3.71 | — |
| Pier 69 vertex 46 | -773.69 | 371.11 | 0.83 | 1.60 | — |

Twelve of sixteen horizontal differences were under the 3 m target. John Street is especially uncertain because of shadow and the difference between the apparent plaza axis and the mapped road node. Second Avenue, Elliott Avenue and Alaskan Way also need closer field checks. Each image measurement is a manual estimate from a separate [USGS NAIP export](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage), subject to lane asymmetry, blur, parallax, shadow and judgment. For roads, use 400 × 400 pixels centered at the script's reference coordinates with ±0.0008° longitude and ±0.00054° latitude. For piers use 900 × 666 pixels covering −122.358°, 47.614°, −122.354°, 47.616°. Use EPSG:4326 throughout, JPEG quality 94, aspect correction off. Pixel coordinates run right and down from the upper left. Future NAIP exports may change. These are visual alignment checks, unsuitable for surveying.

For each road, the last column uses the median elevation of ground-class returns in a 6 m radius, widened to 10 m when fewer than three were present. Third Avenue has only one return. Reuse the 107 source nodes from [the LiDAR processing tool](../tools/geography/lidar.py), filtered to class 2 and transformed to the same local coordinates. The largest absolute height difference was 0.12 m. The DEM and point cloud may share underlying survey data, so agreement measures pipeline consistency. The 1.6 m coastal minimum remains a placeholder for actual pier decks.

## Browser regression

With Node 24, Python 3.11+ and Playwright installed, start Vite. Set CHROMIUM_PATH if necessary. Run `python3 tests/local_maps.py ~/Downloads` with an optional URL as the second argument. The test opens an isolated browser profile and verifies archive comparison, ZIP counts, tall structures, apply, reload, malformed replacement protection, restore, alias lookup and unchanged SHA-256 digests for both originals. The real-file cycle passed in Chromium on Apple M5 Pro Metal. Normal `npm test` uses synthetic polygons and requires neither download.
