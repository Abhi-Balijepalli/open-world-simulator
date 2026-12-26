# Interbay and Ballard streets and buildings

The northern extension covers 47.622°–47.685° N and 122.410°–122.335° W. It excludes the existing downtown rectangle, which reaches 47.633° N east of 122.372° W. The extra margin beyond the flight boundary keeps the map visible from the edge. The two new files use the same WGS84 latitude, longitude order and meter units as the [original layers](../data/SOURCES.md).

| Layer | Source and date | Output |
| --- | --- | --- |
| [Streets](../data/north-streets.json) | Pinned SDOT sidewalk-eligible street centerlines, retrieved 2026-12-24 | 4,256 links, 506 street names |
| [Buildings](../data/north-buildings.json) | OpenMapTiles using the December 2025 Seattle OSM snapshot, supplemented by 2021 USGS 3DEP returns | 34,818 rings, including 698 existing heights and 30,813 lidar estimates |

The northern and central layers have 6,298 links and 757 distinct names. Including the [SoDo extension](../data/SOURCES.md#stadium-district), the chart indexes 6,417 links and 784 distinct names. All 30 boundary contacts have the same street name and coordinates on both sides. The export simplifies dense curves to a 4 cm tolerance in UTM before rounding to six decimals. It clips streets to mapped land. Three links through the Ballard Bridge crossing are reserved for the raised deck. The zero-width northern approach takes a 15.2 m roadway in the renderer. Grade-separated roads and other bridges remain incomplete. The original walking-path file covers downtown only.

The game adds the northern outlines after the 6,540 downtown records or a locally imported downtown layer. Existing downtown roof indices stay intact. The exporter preserves positive source heights from the core importer, which treats the generic 5 m tile value as unknown. It drops unknown structures below 45 m², checks centroids against land, excludes rings more than half covered by a core footprint, and simplifies walls to about 30 cm. It retains complete exterior rings at the boundary. Runtime filtering also excludes submerged centres and sites occupied by landmark meshes.

For unknown heights the exporter compares interior class 1 returns to the median of 12 nearby class 2 ground returns. It takes the 68th percentile of plausible heights, rejecting sparse or dispersed samples. Trees, stepped roofs, slopes and construction after 2021 can skew the estimate. The remaining 3,307 records use zero for unknown height and receive a seeded height at runtime. The model infers wall materials, floor layouts, roof hardware and commercial entrances, with extra brickwork and storefronts along Ballard Avenue, Market Street and 15th Avenue West. The files contain no measured facade, tenancy or lane information.

## Fly north

Choose **M → Start from → Interbay to Ballard → Go there**. Hold **W** for a level crossing above 15th Avenue W and the [Ballard Bridge](asset-library/ballard.md). Add **Shift** to boost. The Interbay start overlooks [the fairways and sports grounds](asset-library/interbay.md). Use **Under Ballard Bridge** for a low pass under the span, then **Ballard Commons Park** for the [park paths and plaza](asset-library/commons.md). The [Locks](asset-library/locks.md) start looks west through the chambers. Use **Y** for an unobstructed view.

The chart and flight controller share a north-up perimeter. It reaches 6,710 m north and 3,900 m south of the Space Needle, about 47.68085° N to 47.58542° N. The northeast side narrows near Lake Union to follow available street coverage. Fog thickens over the last 550 m. Only outward motion slows at the boundary. You can reverse, climb, descend or follow the edge. The HUD indicates the way back inside 210 m. Neighborhood labels are estimates.

Use `python3 tests/north_flight.py http://127.0.0.1:5173/ --renderer webgpu --output test-results/north-webgpu` with a Vite development server and Python Playwright. Use `--renderer webgl` and a separate folder for comparison. The test selects the actual menu starts, records the route under keyboard control and checks retreat from both fog banks. It repositions over Elliott Bay before the southbound leg.

## Through traffic

One fleet follows 7.54 km of SDOT centerlines from Elliott Avenue West through Interbay, over the Ballard Bridge and along 15th Avenue NW. The four through lanes share a continuous distance coordinate across the raised deck. Cars take the higher of terrain and deck at each tire contact near the abutments. The renderer instantiates cars within 640 m of the camera. Speeds and spacing are illustrative. Trips repeat at the route ends, with no turn decisions, cross traffic or vehicle collisions on this route.

## Reproduce the export

From the repository root, run in a separate cache directory. The checked version used Python 3.11. The script downloads the pinned archives and the USGS tiles once and reuses them.

```sh
project="$PWD"
mkdir -p /tmp/emerald-north
cd /tmp/emerald-north
python3.11 -m venv env
env/bin/python -m pip install mapbox-vector-tile==2.3.0 pmtiles==3.8.2 pyproj==3.7.2 \
    shapely==2.2.0 numpy==2.4.6 scipy==1.17.1 rasterio==1.4.4 requests==2.34.2 \
    laspy==2.7.0 lazrs==0.8.2
env/bin/python "$project/tools/geography/north.py"
cmp north-streets.json "$project/data/north-streets.json"
cmp north-buildings.json "$project/data/north-buildings.json"
```

The [extractor](../tools/geography/north.py) uses the pinned SDOT GeoPackage and PMTiles checksums from [extract.py](../tools/extract.py) and [footprints.py](../tools/footprints.py). The [USGS King County 2021 EPT archive](https://usgs-lidar-public.s3.amazonaws.com/WA_KingCo_1_2021/ept.json) provided 22,998,868 in-bounds points from 739 LAZ tiles through depth eight on 2026-12-24. The SHA-256 of the concatenated LAZ files in lexical key order was `2947f78bbba114fa35a240447b151a7571ee6f285b47b923e0dca1c67d63e871`.

| Export | SHA-256 |
| --- | --- |
| north-streets.json | `a917c27798a46b1d50a1ce20b29c2863155fdacc1a17999a9c03983f5f2212f6` |
| north-buildings.json | `c8257e42262d750798b454c59db374363f778ff809009bfdd8c34f46174d1768` |

Run `npm test` for boundary joins, material coverage and bridge approach tests. The GPU and CPU share the same street profile table. Each 20 m cell points to a list of segment indices. The current table uses 2,505,104 bytes and searches at most 27 segments per cell.

See [source credits and redistribution terms](../data/SOURCES.md). The building database includes © [OpenMapTiles](https://www.openmaptiles.org/) and © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) and credits USGS 3DEP.
