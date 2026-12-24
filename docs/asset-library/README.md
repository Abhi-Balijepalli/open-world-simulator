# Seattle Center asset inventory

The [manifest](manifest.json) covers source files bundled from `assets/`, the six playable JSON layers in `data/`, both fallback font formats and the optional SQLite worker binary. Byte counts are per source file. The network transfer depends on compression, font support, caching and which optional features the player opens. The GLB count is for one shared model, before instancing. Null counts and dimensions mean the field does not apply.

## Update and check

Use Node 24 and `npm ci`. The tools use local files only. Register new files in the manifest with their source, rights, status, collision and detail information. Check each source before using `--write` to refresh file sizes, SHA-256, GLB triangle counts and image dimensions. For new Poly Haven files copy the provider's MD5 from its file metadata into `providerMD5`. The checker verifies these separately from the generated digests. The notices tool copies notices from lockfile-matched dependencies, including the fonts and the decoder embedded in Three.js.

```sh
node tools/validation/assets.mjs --write
node tools/validation/notices.mjs --write
npm run build
node tools/validation/assets.mjs --dist
node tools/validation/notices.mjs
```

Without options both tools check the repository without writing. The optional `--dist` check compares the production set of separate binary files and notices with the inventory. Vite bundles the JSON layers into scripts, so their hashes are checked at source. The checker supports the baseline and progressive JPEGs, RGBE sky and single-PNG indexed triangle GLB used in this release. Review the parser when introducing another format.

## Models generated in the browser

Original procedural code and art use [Apache 2.0](../../LICENSE). The model budgets belong in the linked inventories because they share meshes, instances, textures and code. Generated objects have no separate transfer size. Their counts vary with culling, geographic input and damage.

| Content | Inventory and limitations |
| --- | --- |
| Campus architecture, fountain and monorail | [Geometry counts, references and texture sizes](campus.md) |
| Downtown tower profiles | [Setbacks, upper bounds and collision limits](skyline.md) |
| Road surfaces, signals, cars and walkers | [Street details, texture sources, traffic and walking paths](streets.md) |
| Leaf atlas, trees, understory and grates | [Per-level triangles, draw distances and estimation limits](../vegetation/README.md) |
| Mechanical assets | [Runtime nozzle and external editable caches](../../tools/asset-pipeline/README.md) |

## Distribution review on 2026-12-24

- [Poly Haven licenses its assets under CC0](https://polyhaven.com/license). The sky, turf and five road material files were checked individually against the [Belfast Sunset](https://polyhaven.com/a/belfast_sunset_puresky), [Leafy Grass](https://polyhaven.com/a/leafy_grass), [Asphalt 02](https://polyhaven.com/a/asphalt_02) and [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02) records. The sky is lighting artwork photographed outside Seattle. The manifest records contributors and file fingerprints.
- [USGS 3DEP](https://www.usgs.gov/3d-elevation-program/) and [USDA NAIP](https://www.usda.gov/sites/default/files/documents/3_10_10_Coppess_Admin_FSA_House_Ag.pdf#page=11) permit unrestricted reuse of these public mapping products. The [USGS NAIP catalog](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-aerial-photography-national-agriculture-imagery-program-naip) describes the image products. The [source log](../../data/terrain-sources.json) pins the imagery and terrain requests. The crown estimates use these products and USGS point clouds. Derived roof heights are indexed to OSM outlines and accompany them under ODbL.
- Preserve [OpenStreetMap attribution](https://www.openstreetmap.org/copyright), the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) terms and machine-readable downloads for the four derived databases. The [OpenMapTiles schema](https://github.com/openmaptiles/openmaptiles/blob/master/LICENSE.md) has a separate CC BY 4.0 credit. Keep the map caption and linked credits. See [map sources](../../data/SOURCES.md) for snapshot dates, transformations and source archives.
- The [Seattle Streets listing](https://data.seattle.gov/dataset/Seattle-Streets/w3hh-bqt5) gives an accuracy disclaimer. The [city policy](https://www.seattle.gov/documents/Departments/Tech/OpenData/COS_OpenDataPolicy.pdf#page=4) supports reuse of open datasets. [Portal terms](https://data.seattle.gov/stories/s/Data-Policy/6ukr-wvup/) restrict commercial use of lists of people. This subset contains street names, widths and coordinates only. Confirm the [intermediate filtered dataset's terms](https://github.com/zwake313/seattle-walkability/tree/382cb05a31555935b06ee1954ae4a939db84dc25) before a public package. Both [user-supplied archives](../geographic-controls.md) stay local.
- Include [the bundled notices](../../public/licensing/notices.txt) in distributions. An upstream exception deserves review before a public release. The optional Proj4 reader depends on [mgrs 1.0.0](https://www.npmjs.com/package/mgrs/v/1.0.0), whose installed readme mentions an earlier LGPL port and additional OpenMap terms. The notices retain that disclosure and the OpenMap agreement. Review source distribution requirements for the minified importer before publishing. The inventory checks file contents and metadata, and cannot authorize redistribution.
