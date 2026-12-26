# Seattle Center asset inventory

See the [vertical slice guide](../vertical-slice.md) for gameplay and the [performance report](../performance/README.md) for browser measurements. The [manifest](manifest.json) records 51 public source files totaling 42,595,049 bytes at the 2026-12-25 check. Transfer size varies with bundling, compression, caching, font support and optional features.

| Source group | Files | Contents |
| --- | ---: | --- |
| Title and opening flight | 2 | [Seattle Center at dusk](emerald-dusk.webp) and the silent [Elliott Bay approach](../../assets/environment/elliott-bay.webm) captured in the game without a pilot |
| Audio | 3 | Original greeting, latch and weapon effects created with OpenAI Sound. The engine synthesizes flight, vehicle, scanner and charging sounds during play. |
| Shop displays | 1 | Eight interiors rendered in Blender for the street-level atlas |
| Environment and surface detail | 13 | Poly Haven sunset HDR, turf color, five road maps, three Red Brick 03 maps, siding, concrete and roof tiles |
| Aerial imagery and vegetation | 6 | Four NAIP orthophotos and two tree crown estimates |
| Geographic layers | 17 | Streets, paths, buildings, uses, public business names, wall records, masonry matches, roof estimates and colors, terrain and water |
| Fonts and optional map reader | 9 | Space Grotesk 500 and 700 and Barlow Condensed 600 and 800 in WOFF and WOFF2, plus the SQLite WebAssembly module |

## Opening media

The public flight is a 12-second, 30 fps VP9 recording rendered through WebGPU at Ultra quality. It follows a ferry toward the waterfront and ends above Elliott Bay. The browser requests the recording on Play when the opening is enabled. After the GPU completes its first frame, the game plays the 12-second recording in 6.059 seconds and hands off to the live camera.

The optional personal flight, intro audio, synchronized second clip and greeting use the same loopback and same-origin checks as the pilot. Keep clips, raw recordings and personal captures outside Git. The [Firebase edition](../firebase-hosting.md) adds the specific media in its [separate inventory](../../tools/hosting/pack.mjs). The default Vite build contains the silent public flight and the three public MP3 files listed in the manifest.

[Weapon audio](../../src/weaponAudio.ts) plays six cuts from one mono file. The game decodes it once when sound starts. A short synthesized transient keeps the first shot audible during decoding. Left and right emitters pan separately. Contact sounds travel back from the hit point and lose high frequencies with distance. A collapse starts only when the structure fails.

## README trailer preview

The [silent preview](seattle-flight.webp) shows the Ballard departure, tower strike, Space Needle orbit and closing title from the [flight trailer](../../public/emerald-city.mp4). It plays once and ends over Seattle Center. Readers who prefer reduced motion see the [static Seattle cover](../../public/emerald-city-seattle.jpg). The preview is 736 × 414 at 10 frames per second.

The full trailer runs for 36 seconds at 1080p60. The camera follows DeltaPilot from the Ballard Building across the bridge to Seattle Center. The closing shot frames the Space Needle against Elliott Bay. The soundtrack mixes flight, beam and collapse effects with an edit of the supplied AC/DC recording “Shoot to Thrill”. The title screen loads the file only after **Watch trailer** is selected. See [capture and hosting details](../firebase-hosting.md#hosted-pack) and [model and recording credits](../../tools/hosting/NOTICE.txt).

## DeltaPilot character

The project ships the loader and controls. The owner supplies the character separately. Link the artist's export at `.tools/local-suits/DeltaPilot.glb` for automatic loading on a loopback Vite server. The [development route](../../vite.config.mjs) checks the loopback address and same-origin fetch metadata. The [loader](../../src/localSuit.ts) also accepts a self-contained GLB from Settings for the current page session. A default Vite build starts without an avatar. The map and flight controls still work.

The embedded notice in the supplied export identifies a CC BY-NC 4.0 adaptation and points to `NOTICE.txt` for creators and modifications. The [hosting notice](../../tools/hosting/NOTICE.txt) credits Grant Riley using the original GLB metadata and the supplied flight demo. The hosting process pins the separate export and displays attribution in Credits. Local uploads remain in the browser and show their own notice.

| Inspection on 2026-12-24 | Findings |
| --- | --- |
| Source geometry | 33,377,884 bytes, 25 meshes, 158,165 triangles from the primitive accessors, one skin and 12 materials. Four embedded PNG textures measure 4096 × 4096 each. |
| Rig | 38 joints, including ten individual finger bones and two shoulder launchers. The [helmet view](../../src/steelHands.ts) retains the skinned forearms and fingers and uses the two palm markers for beam origins. |
| Motion | 19 named clips cover ground movement, takeoff, hover, flight, boost, braking, impacts, recovery, landings, left and right firing and `DualFire`. The [mixer](../../src/suitMotion.ts) requires `Idle`, `Hover` and `Fly`. The preview menu reads all available clip names. |
| Runtime limits | The game uses a single source model detail level and a shared pilot collision shape. The animated limbs have no separate physics bodies. First-person finger flex and spread are procedural around the supplied pivots. |
| Validation | The local glTF checker reported zero errors and 26 warnings. One concerns generated tangents and 25 concern skinned meshes under parents. Recheck directional lighting, joint clearances and boot contact after each export. |

Use the [local export and Blender tools](../../tools/asset-pipeline/README.md) for inspection and [private browser QA](../../tests/local_suit.py) for the integration check. The Blender nozzle is a standalone test fixture. Its generated models, previews and compressed maps stay in ignored working storage.

## City assets generated at runtime

The project's original modeling code uses [Apache 2.0](../../LICENSE). The geographic data and third-party materials retain their own terms. The city generators share materials, geometry and instance buffers. Their visible counts vary with camera position, detail settings, map input and damage. The linked studies describe individual development passes.

| Content | Sources and limits |
| --- | --- |
| Needle and Seattle Center | [Campus models](campus.md), [Memorial Stadium construction](stadium.md), [Needle survey extraction](../../tools/geography/needle.py) and [static collision coverage](landmark-collision.md). The crown, frame, pavilion and visitor terrace have changed since the original campus counts. |
| Shopfronts, wall finishes and glass | [Street architecture, lighting and measured views](architecture.md) |
| Historic districts | [Pike Place and Post Alley](pike-place.md), [Ballard Avenue and Market Street](ballard-historic.md), and [Lumen Field and T-Mobile Park](stadium-district.md). |
| Downtown and nearby blocks | [Ten downtown towers](skyline.md), [Belltown profiles](belltown.md), [KOMO Plaza](plaza.md) and [roof fixtures](roofscape.md). Architectural photos informed the original geometry. Upper profiles and equipment placement include estimates. [Raised equipment tests](../../tests/roof-contact.test.mjs) cover newer collision support. |
| Waterfront | [Pier 57, Pier 58 and Great Wheel](waterfront.md). The 42 cabins move independently of the static support collision mesh. |
| Streets and people | [Pavement and street furniture](streets.md), [outlying roads](distant-streets.md), [updated sedan and utility models](commuter-cars.md) and [pedestrian variation](pedestrians.md). Street widths, lane markings, signals and walking routes include assumptions. |
| Interbay and Ballard | [District sources](../north-geography.md), [Interbay sports grounds](interbay.md), [Ballard Bridge](ballard.md), [Ballard Commons Park](commons.md) and [Ballard Locks](locks.md) |
| Vegetation and terrain | [Crown estimates, foliage and distance levels](../vegetation/README.md) and [terrain detail](../performance/terrain.md). Plant species and individual tree positions are estimates. |

## Update and check

Use Node 24 and `npm ci`. Register a public file with its source, creator, rights, status, collision and detail information before refreshing measurements. For Poly Haven files record the provider's MD5 from the source metadata. The checker compares that value separately from the generated SHA-256 digest. Run the write commands only when updating the corresponding records.

```sh
node tools/validation/assets.mjs --write
node tools/validation/notices.mjs --write
npm run build
node tools/validation/assets.mjs --dist
node tools/validation/notices.mjs
```

Without options both tools check local files without writing. The asset checker reads JPEG and RGBE dimensions. A null count or resolution indicates an inapplicable field. The `--dist` check compares separately emitted binary files and notices against the inventory. Vite bundles JSON into scripts, so the checker verifies JSON hashes at source. The notices tool uses lockfile-matched dependencies, including the fonts and the decoder embedded in Three.js.

## Distribution review on 2026-12-24

- [Poly Haven licenses its assets under CC0](https://polyhaven.com/license). The sky, turf, five road material files and six [architectural maps](architecture.md#building-finishes) were checked individually against the [Belfast Sunset](https://polyhaven.com/a/belfast_sunset_puresky), [Leafy Grass](https://polyhaven.com/a/leafy_grass), [Asphalt 02](https://polyhaven.com/a/asphalt_02), [Red Brick 03](https://polyhaven.com/a/red_brick_03), [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02), [Concrete Wall 001](https://polyhaven.com/a/concrete_wall_001), [Weathered Plank Siding](https://polyhaven.com/a/weathered_plank_siding) and [Grey Roof 01](https://polyhaven.com/a/grey_roof_01) records. The sky is lighting artwork photographed outside Seattle. The manifest records contributors and file fingerprints.
- [USGS 3DEP](https://www.usgs.gov/3d-elevation-program/) and [USDA NAIP](https://www.usda.gov/sites/default/files/documents/3_10_10_Coppess_Admin_FSA_House_Ag.pdf#page=11) permit unrestricted reuse of these public mapping products. The [USGS NAIP catalog](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip) describes the image products. The [source log](../../data/terrain-sources.json) pins the imagery and terrain requests. The crown estimates use these products and USGS point clouds. Derived roof heights are indexed to OSM outlines and accompany them under ODbL.
- Preserve [OpenStreetMap attribution](https://www.openstreetmap.org/copyright), the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) terms and machine-readable downloads for the derived databases, including [building finishes](../../data/SOURCES.md#building-finishes). The [OpenMapTiles schema](https://github.com/openmaptiles/openmaptiles/blob/master/LICENSE.md) has a separate CC BY 4.0 credit. Keep the map caption and linked credits. See [map sources](../../data/SOURCES.md) for snapshot dates, transformations and source archives.
- The [Seattle Streets listing](https://data.seattle.gov/dataset/Seattle-Streets/w3hh-bqt5) gives an accuracy disclaimer. The [city policy](https://www.seattle.gov/documents/Departments/Tech/OpenData/COS_OpenDataPolicy.pdf#page=4) supports reuse of open datasets. [Portal terms](https://data.seattle.gov/stories/s/Data-Policy/6ukr-wvup/) restrict commercial use of lists of people. This subset contains street names, widths and coordinates only. Confirm the [intermediate filtered dataset's terms](https://github.com/zwake313/seattle-walkability/tree/382cb05a31555935b06ee1954ae4a939db84dc25) before a public package. Both [user-supplied archives](../geographic-controls.md) stay local.
- Include [the bundled notices](../../public/licensing/notices.txt) in distributions. An upstream exception deserves review before a public release. The optional Proj4 reader depends on [mgrs 1.0.0](https://www.npmjs.com/package/mgrs/v/1.0.0), whose installed readme mentions an earlier LGPL port and additional OpenMap terms. The notices retain that disclosure and the OpenMap agreement. Review source distribution requirements for the minified importer before publishing. The inventory checks file contents and metadata, and cannot authorize redistribution.
