# Streets beyond Seattle Center

The [street painter](../../src/distantStreets.ts) uses the bundled City of Seattle centerlines and widths. See the [source, attribution and distribution notes](../../data/SOURCES.md) for the Seattle Open Data export, USGS terrain and USDA aerial imagery. Roads with missing widths use the existing street loader's fallback. The Emerald City team created the rendering code under the [project license](../../LICENSE).

The stock map contains 2,042 source links. The detailed campus network owns 206 links. The terrain pass selects another 1,764, excluding named tunnels, ramps, grade-separated links, trails, campus rights of way and links centered offshore. It draws sidewalk aprons, curb edges and asphalt in sequence to keep intersections open. The paint and evening light pools are inferred from the street width, centerline geometry and distance between junctions. Markings, sidewalk extents, lane direction and lighting need field verification. There are no extra collision surfaces, vehicles or physics bodies in this layer.

## Rendering and cost

[Terrain shading](../../src/terrain.ts) reuses the building contact texture on the existing elevation mesh. The painter reverses the 30-degree world rotation and both local metric corrections to match the raster coordinates. The red channel carries ambient visibility, green carries linear pavement reflectance and blue carries road coverage. Inverse alpha supplies the curb-light falloff. The shader sharpens paint and edges near the camera and blends to mip averages in the distance. Existing grass and paving tiles supply ground texture at two scales.

The city map grew from 1,536² to 3,072² pixels, corresponding to roughly 36 MiB more GPU storage for RGBA8 with mipmaps. The corridor map remains 1,536². Browser canvas backing memory is additional. This change adds no meshes, draw calls, samplers or asset downloads. Fine markings can blur close to the ground, particularly outside the detailed district.

## Validation

Run `node --experimental-strip-types --test tests/distant-streets.test.mjs` to check coverage, campus exclusions and representative roads. For the visual review, use the camera coordinates in the [roofscape report](roofscape.md). Lower Queen Anne and the Seattle Center approach show the change most clearly.

The integrated Realistic view at 1440 × 900 in Chromium on Apple M5 Pro via ANGLE Metal measured 119.1 animation callbacks per second over Lower Queen Anne (p95 interval 10.5 ms), 120.3 over the campus approach (9.0 ms) and 120.1 at Seattle Center (9.0 ms). Each stationary sample used 60 callback intervals with the HUD and suit hidden. These short samples measure browser pacing during development.
