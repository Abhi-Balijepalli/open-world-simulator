# Seattle Great Wheel and the central piers

[Waterfront geometry](../../src/waterfront.ts) is original procedural artwork by the Emerald City project under Apache-2.0. The bundles use © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), © [OpenMapTiles](https://www.openmaptiles.org/) and USGS 3DEP King County 2021 elevations as detailed in [map sources](../../data/SOURCES.md). No reference photos, logos or models are distributed.

## Control points and design

- [Dutch Wheels](https://www.dutchwheels.com/en/portfolio/seattle-great-wheel) specifies a 53 m wheel and 42 gondolas. The implementation uses two rim rails, 21 lattice girders, eight supports and three instanced batches for the cabins. Pivot angles advance on a 210-second cycle while cabin floors remain level. The rotation period, lights and construction details are visual approximations.
- The 131 local 3DEP returns above 30 m within 80 m of the wheel span grid x −380.13 to −328.86 m. Fitting z against x gives a hub near (−354.5, 1638.23), a slope near 0.109 and a highest observation at 58.94 m NAVD88. The revised waypoint is 47.606145° N, 122.342487° W. The axle is at 33.22 m and the steel rim reaches 58.75 m. The previous wheel stood almost perpendicular to the measured plane.
- [Seattle’s waterfront pier designation report](https://www.seattle.gov/documents/departments/neighborhoods/historicpreservation/landmarks/relateddocuments/desrptcentral%20waterfront%20piers.pdf#page=12) informed the oblique dock, timber pilings and monitor roof. [Miner’s Landing](https://www.minerslanding.com/) informed the red frontage and projecting awnings. The shed follows the existing overlapping map parts. Trim visibility follows the main damage shell. The station filter matches only outline 5852 in the bundled snapshot, replacing its solid block with an open queue canopy.
- The [Pier 58 project](https://www.seattle.gov/waterfront/projects/pier-58) informed the public apron. The older bare-earth layer predates the park reopening. Paving, benches, shade frames and lawn approximate its use. The playground, sculptural fountain and exact planting plan remain outstanding.

## Runtime and inspection

With the bundled shed, 21 batches submit 56,492 triangles, using 2,320,068 bytes of geometry and instance buffers. Browser lettering adds three 1024 × 128 canvas labels. One geometric detail level uses normal frustum culling. The static collision index includes 4,286 triangles for decks, station and supports. Rotating machinery, gondolas and small accessories have no dynamic collision. The [tests](../../tests/waterfront.test.mjs) cover the station filter, cabin motion, support collision, material batches and shed repair.

Browser QA used accelerated Chromium at 1440 × 900. The full-wheel view uses x −393, z 1530, 24 m above terrain, yaw −0.36 and pitch 0.004. With player and HUD hidden, the before and after shots showed 108 and 120 draw calls respectively. These are whole-scene observations during concurrent development. The upper deck view uses x −397, z 1510, 120 m above terrain, yaw −0.49 and pitch −0.78.
