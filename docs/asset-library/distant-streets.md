# Streets beyond Seattle Center

The [street painter](../../src/distantStreets.ts) uses the bundled City of Seattle centerlines and widths. See the [source, attribution and distribution notes](../../data/SOURCES.md) for the Seattle Open Data export, USGS terrain and USDA aerial imagery. Roads with missing widths use the existing street loader's fallback. The Emerald City team created the rendering code under the [project license](../../LICENSE).

The stock map contains 2,042 source links. The detailed campus network owns 206 links. The terrain pass selects another 1,764, excluding named tunnels, ramps, grade-separated links, trails, campus rights of way and links centered offshore. It draws sidewalk aprons, curb edges and asphalt in sequence to keep intersections open. The paint and evening light pools are inferred from the street width, centerline geometry and distance between junctions. Markings, sidewalk extents, lane direction and lighting need field verification. There are no extra collision surfaces, vehicles or physics bodies in this layer.

## Rendering and cost

Near the camera, the [street shader](../../src/streetInk.ts) evaluates paint, sidewalks and asphalt at screen resolution on the elevation mesh. It uses the same [asphalt and concrete scans](../../src/streetTextures.ts) as the campus streets. Curbs and utility covers are flat shading details. Centerlines omit traffic direction, so a one-way street may show two-way striping.

The [spatial index](../../src/streetProfiles.ts) bins road segments into 16 m squares. It simplifies render copies of dense curves to a tolerance of 4 cm and preserves junctions. The two lookup textures total 2.39 MiB for the bundled map. A pixel checks at most 25 candidate segments. This pass adds shader work without additional draw calls or geometry.

[Terrain shading](../../src/terrain.ts) fades to the overview map by 185 m on Performance, 390 m on Balanced and 760 m on Realistic and Ultra. The painter reverses the 30-degree world rotation and both local metric corrections to match the raster coordinates. The city texture is 3,072² and the corridor texture is 1,536². Red stores ambient visibility, green stores linear pavement reflectance, blue stores road coverage and inverse alpha supplies curb lighting.

## Validation

Run `node --experimental-strip-types --test tests/distant-streets.test.mjs tests/street-profiles.test.mjs` to check coverage, exclusions, centerline error, intersection setbacks and storage. For a close visual check, look down Fourth Avenue from world coordinates (245, 1380), 13 m above the terrain, with yaw −0.03 and pitch −0.48 radians.

The shader shares one mip level across three rotated samples of the asphalt scan. A 120-frame Fourth Avenue flyby at 2160 × 1350 on Balanced measured 57.6 FPS with the original per-sample filtering and 63.7 FPS with shared filtering. Both runs showed a 25 ms 95th-percentile frame interval. Repeated Realistic runs varied enough to obscure the difference. These isolated development measurements used Chromium 145 on Apple M5 Pro via ANGLE Metal with the HUD and pilot hidden.
