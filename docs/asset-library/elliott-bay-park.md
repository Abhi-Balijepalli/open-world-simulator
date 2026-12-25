# Elliott Bay parks

The park follows Elliott Bay from just north of Olympic Sculpture Park past
the two Myrtle Edwards beach coves to Centennial Park. Its west edge uses
the same waterline as the flight model. This pass leaves the industrial
terminal, rail yards, fishing pier and the northbound trail to Smith Cove
outside the park model.

[Seattle Parks](https://www.seattle.gov/parks/parks/myrtle-edwards-park)
documents the separated trail, expanded beaches, native plants, seating and
pollinator meadows. The city's [shoreline photograph](https://www.seattle.gov/images/Departments/ParksAndRecreation/Parks/MNOP/MyrtleEdwards.png)
informed the rocks, timber, post and rope edges. The
[Port of Seattle](https://www.portseattle.org/places/centennial-park)
describes the connection into Centennial Park.

The cycleway uses the SDOT Elliott Bay Trail line in the game's street data.
The walking route follows the paths from OpenStreetMap contributors in
`data/paths.json`. See [data sources](../../data/SOURCES.md). Short missing
segments are interpolated or follow the bank. The trail widths, furniture,
plant clusters and gravel extents are approximations. The park uses the
existing 3DEP slopes and the game's minimum coastal elevation. Rock facing
softens the vertical water boundary. Decorative props have no separate
collision volumes.

The surfaces split at the same cell boundaries and diagonals as the detailed
terrain. They reuse the grass and concrete textures, with a 24 mm rendering
offset. Shade trees enter the city's existing canopy batches. Six static
draws cover the paths, lawn, riprap, driftwood, furniture and planting.
Run `node --test tests/elliott-bay-park.test.mjs` for placement and culling.

Eight pedestrian routes use the same sampled shoreline bends as the walk.
Their two directional lanes share a turn at each end. Two sections carry
a faster jogging cadence. The normal pedestrian renderer handles clothing,
foot placement, reactions and distance culling. These routes add no vehicles
to the separate bike trail.

The foot and bike paths use smoothed centerlines and shared edge widths.
A narrow turf mask allows short grass beside the trails even in shaded areas
of the aerial image. Each of the 384 planted tufts instances the same mesh
of arching stems and blooms. The beds draw only near the two coves.
