# Seattle Center street detail

The game projects the [City of Seattle](https://data.seattle.gov/) centerlines and street widths documented in [map sources](../../data/SOURCES.md) directly onto the 3DEP mesh. Its 206 open-air SDOT line records around campus and along Broad Street cover approximately 20 km of centerlines. A downtown block includes many more surface meters than its geographic extent. Underground ramps and internal Seattle Center paths are excluded from vehicular surfacing. SDOT zero-width records use the same nine-meter fallback as the chart. Existing municipal distribution terms still apply.

Roads, profile edges, grade changes, sidewalk ramps, stripes and tactile warnings are original geometry and shaders under Apache-2.0. They reconstruct plausible street details rather than a survey of individual markings. Grade comes from the bare-earth terrain, with no overrides for decks or excavation. Each polygon is clipped on the DEM cell edges and diagonals. The surfaces receive shadows. The underlying DEM is the collision model, so the 12 cm curb relief is visual.

## PBR maps

These original 1024² JPEGs by Rob Tuytel downloaded on 2026-12-24 are [CC0](https://polyhaven.com/license). Attribution is optional. The links include the full download metadata and file checksums. Every texture here uses mipmaps with anisotropic sampling. No collisions or mesh levels apply to the maps.

| Asset | Source | File in assets/infrastructure/roads | Bytes |
| --- | --- | --- | ---: |
| Asphalt 02 albedo | [Poly Haven](https://polyhaven.com/a/asphalt_02) | asphalt_02_diff_1k.jpg | 731707 |
| Asphalt 02 normal | [OpenGL](https://api.polyhaven.com/files/asphalt_02) | asphalt_02_nor_gl_1k.jpg | 1240122 |
| Asphalt 02 roughness | [Packed ARM](https://api.polyhaven.com/files/asphalt_02) | asphalt_02_arm_1k.jpg | 296770 |
| Concrete Floor 02 albedo | [Poly Haven](https://polyhaven.com/a/concrete_floor_02) | concrete_floor_02_diff_1k.jpg | 776097 |
| Concrete Floor 02 normal | [OpenGL](https://api.polyhaven.com/files/concrete_floor_02) | concrete_floor_02_nor_gl_1k.jpg | 192757 |

Use the albedo and normal fields at a three-meter repeat on the asphalt and two meters on the sidewalk. A weather uniform modulates local roughness and darkening. Local lane paint, expansion joints and wear use continuously interpolated arc-length coordinates. No downloading is required at runtime beyond the bundled files.
