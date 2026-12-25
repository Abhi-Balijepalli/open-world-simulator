# Smith Cove and Terminal 86

The Port of Seattle uses [Terminal 91](https://www.portseattle.org/environment/terminal-91) for cruise, fishing and seafood operations. The [Port's berth map](https://www.portseattle.org/sites/default/files/2023-01/PortGen%20Connection%20NYNO%202023.01.25.pdf#page=18) identifies the western cruise pier and the eastern working pier. The vessels here depict an illustrative day in port. They remain moored.

## Geometry and placement

The local survey origin is 47.635° N, 122.390° W. Coordinates in the model measure metres east and south from this corner. A [USGS NAIP aerial view](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=-122.39,47.622588030544236,-122.36525641537295,47.635&bboxSR=4326&size=1860,1380&imageSR=4326&format=jpg&compressionQuality=92&adjustAspectRatio=false&f=image) informed spacing, loading areas and berth alignments. The external references stay out of the runtime assets.

- The cruise liner occupies the west berth of Pier 91. The existing terminal building and shoreline remain in place.
- The shoreline layer omits the eastern pier. A solid deck restores Pier 90 above the water, with cold storage sheds, cargo units, quays and two trawlers. The underlying water and shoreline queries retain their original values.
- The [Port's Terminal 86 photograph](https://www.portseattle.org/sites/default/files/2025-01/2024%20Maritime%20Industry%20Day%20Slides.pdf#page=13) shows the grain elevator, covered conveyor and offshore loaders. A [1971 account of the terminal](https://archive.ilwu.org/wp-content/uploads/2015/03/19710122.pdf#page=5) gives 68 silos at 130 ft and the headhouse at 232 ft above sea level. The model uses a four-by-seventeen arrangement on core outline 4500 and the reported elevations. It approximates the machinery, tower proportions and vessel designs.

## Runtime

The elevator, gallery and silos share the district's damage and restoration range. The other port structures and vessels use static landmark collision. The shared detail update hides trim by camera distance while keeping the solid meshes visible. No moving port machinery, shipping schedule or interior access is simulated.

Run `node --experimental-strip-types --test tests/smith-cove.test.mjs` to check elevation, fixture containment, district indices, hull and pier collisions, open channels and geometry budgets.
