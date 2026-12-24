# Seattle Memorial Stadium under construction

Emerald City generates the [exterior](../../src/campus-stadium.ts) from original procedural geometry, under Apache-2.0. The scene represents a fall 2026 stage of construction. Compare the browser [view from the west before](stadium-before.jpg) with [the same view after](stadium-after.jpg) or see the [east-end view toward the sunset](stadium-east.jpg). The camera for the comparison uses game coordinates (−11, −302), height 68 m above local terrain, yaw −1.047 and pitch −0.42 radians.

## Reference and limits

- The [city's design presentation, pages 29–30](https://www.seattle.gov/documents/departments/neighborhoods/historicpreservation/landmarks/2025/lpb052125memorialstadiumpp.pdf#page=29) locates the two canopies, press box and open western approach. [Generator Studio's topping-out update](https://www.generatorstudio.com/2026/09/28/topping-out-at-memorial-stadium/) documents removal of the old walls and installation of the new structural steel.
- The [engineers' site visit](https://www.mka.com/mka-engineers-tour-seattle-memorial-stadium-redevelopment-project-site/) shows raked concrete, an exposed frame and construction equipment. The southern canopy extends approximately 14.02 m over the terraces, corresponding to the reported maximum of 46 feet. The arch detailing echoes the Science Center. The protected east wall has simplified surfaces with no invented inscriptions.
- [Seattle Center's construction updates](https://seattlecenter.com/memorial-stadium/memorial-stadium-construction) identify the southwest and northeast access points. Construction screens, openings, machinery, stockpiles and tire tracks are static approximations. Bay counts, dimensions apart from the documented cantilever, and completion of individual roof sections are estimates. No third-party photographs, logos or plan artwork ship in this model.

## Integration

The stadium uses the local 27 m NAVD88 field datum at 41 m west and 256 m north of the Needle. The 175 × 144 m exclusion rectangle removes the old U-shaped footprint at source index 3753. The USGS terrain records the pre-construction bowl. It informs the grading and retaining bank, and cannot establish the new steel elevations. Retain the [geographic source credits](../../data/SOURCES.md), including © OpenStreetMap contributors, © OpenMapTiles and USGS, and the ODbL terms for derived geographic data.

Three indexed meshes use the existing campus collision system and frustum culling. The single detail level uses 43,550 triangles, 2,682,408 bytes of geometry buffers, and a generated 256 × 256 single-channel noise texture. There are no separate runtime asset downloads. The crane and work vehicles are static and solid. [Regression tests](../../tests/campus-stadium.test.mjs) check the superseded footprint, neighboring east structures, field clearance, canopy and memorial wall.
