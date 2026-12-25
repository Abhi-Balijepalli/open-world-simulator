# Ballard Bridge

The procedural bridge carries 15th Avenue between Interbay and Ballard. Its two bascule leaves stay closed so road traffic can pass. A pilot can land on the deck, walk across the joint, fly below the steelwork or strike a pier. The deck, piers, upper and lower chords and operator house share the game's triangle collision index. Small decorative fasteners, moving cars and their shadows have no collision bodies.

## Survey and construction

The [Seattle Department of Transportation's 2023 construction plans, sheet 92](https://www.seattle.gov/documents/departments/sdot/maintenanceprogram/15th%20ave%20wnw%20and%20ballard%20bridge%20paving/15thavewnw_fullprojectdesigns_rc0481andtrc0087_100percentsubmittal_07.13.23.pdf#page=92) show the joint stations, the approach widening and a 42 ft roadway. The movable section sits between stations 19+76.44 and 22+69.11. The simulated center lock is at 47.659812° N, 122.376219° W, with a 6.4 m paved half width and a 33.22 m half span to each trunnion.

For the vertical profile I sampled the [USGS King County 2021 public LiDAR archive](https://usgs-lidar-public.s3.amazonaws.com/WA_KingCo_1_2021/ept.json) using the same projection as [the terrain tools](../../tools/geography/lidar.py). The query included all overlapping nodes through depth 10 between 0 and 55 m NAVD88, in a box centered at 47.65944° N, 122.37611° W extending 0.0054° north and south and 0.001° east and west. Of 1,330,189 returns in the plan extent, 145,211 were classified as bridge deck (17). Project XY back to WGS84 and apply the game's local scale, retaining the source Z in meters. Around the intended centerline use 14 m station windows, 6 m on either side of the axis, and take the median deck height. The model interpolates a simplified profile through these samples, with separate slopes to the lock.

| South of center (m) | Surveyed deck (m NAVD88) |
| ---: | ---: |
| −275 | 15.63 |
| −125 | 19.73 |
| 0 | 21.28 |
| 175 | 20.61 |
| 400 | 19.68 |
| 575 | 18.79 |

The highest returns on the green operator house roof were about 28.9 m. The tender cabin, angular timber fenders, framing, gates and signal colors are modeled by eye from [the aerial photographs](https://marinas.com/view/bridge/l6uee9_Ballard_Bridge_Magnolia_Bluff_WA_United_States), [the water-level view](https://www.seattlepi.com/local/transportation/article/Ballard-and-magnolia-bridge-repair-or-replace-15747904.php) and [the sidewalk view](https://www.westsideseattle.com/robinson-papers/2010/06/07/large-ballard-crossing-bridge). The source photographs and plans are reference only. The game reuses its asphalt and concrete textures and generates the steel grating in memory.

## Play checks and limits

The submerged piles and the lower ends of the timber fenders are modeled to meet the simulated canal bed. Their spacing and depth are approximate. The pilot, camera and scanner use the same solid triangles as the underwater view. Run `node --experimental-strip-types --test tests/submerged.test.mjs` to check the footings and the open channel.

Run `node --test tests/ballard-bridge.test.mjs` for deck heights, chamber and underside collision, landing, walking and lift-off. The end ramps blend into the coarser terrain model. The game flattens inland water to zero while surveyed water near the bridge was approximately 5.6 m. This increases visible clearance relative to [SDOT's 44 ft figure](https://www.seattle.gov/transportation/projects-and-programs/programs/bridges-stairs-and-other-structures/bridges). The simulated lanes repeat at the ends of the approaches. Bridge opening sequences and individual drawbridge machinery are outside this fixed configuration.
