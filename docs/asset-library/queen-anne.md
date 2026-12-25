# Queen Anne broadcast towers

The three towers follow the ridge from west to east. The registered frame and
tip heights below are in meters above the ground at each center. The playing
surface supplies the ground height. The real slope remains intact under each
set of independently stepped concrete piers.

| Tower and antenna registration                                                                   |  Latitude |   Longitude | Frame |   Tip | Plan     | Base side |
| ------------------------------------------------------------------------------------------------ | --------: | ----------: | ----: | ----: | -------- | --------: |
| [KIRO-TV 1011408](https://fccinfo.com/CMDProASRLookup.php?sASR=1011408&tabSearchType=ASR+Search) | 47.633008 | -122.356578 | 161.5 | 185.3 | Triangle |   15.25 m |
| [KOMO-TV 1032456](https://www.fcc.report/ASR/1032456)                                            | 47.632148 | -122.353963 | 142.0 | 171.9 | Triangle |    13.1 m |
| [KING-TV 1032128](https://fccinfo.com/CMDProASRLookup.php?sASR=1032128&tabSearchType=ASR+Search) | 47.631853 | -122.351043 | 133.7 | 173.7 | Square   |    14.9 m |

## Survey

Centers, orientations and taper come from the [USGS 2021 King County point
cloud](https://usgs-lidar-public.s3.amazonaws.com/WA_KingCo_1_2021/ept.json).
We projected the returns into local east and south coordinates, selected points
within 16 m of each center and fit a linearly tapering polygon to the steelwork
between 156 and 260 m NAVD88. A robust second fit excluded points with side
length residuals over 1.5 m. The triangular towers each have a south-facing leg.
The square tower has east-west and north-south faces. The models round the
bearing to the nearest cardinal axis. The narrow upper antennas have few
returns, so the registrations determine their total heights.

## Appearance and flight

The [view from the Space Needle](https://commons.wikimedia.org/wiki/File:Queen_Anne_hill_from_Space_Needle_-_Seattle.JPG)
informed the paint bands, cross-bracing and dish placement. The
[Queen Anne Hill tower photographs](https://commons.wikimedia.org/wiki/Category:Queen_Anne_Hill_TV_towers)
provide further views. The game ships original geometry. Brace thickness,
service platforms, antenna elements and dishes are approximations. The red
obstruction lights use small steady surfaces without dynamic lighting or a
simulation of aviation flash timing.

Each tower uses one solid painted mesh and one lamp mesh. A small depth-tested glow keeps the tip visible at a distance. The campus collision
index sweeps the actual steelwork, including gaps between braces. The lamps
are decorative. Run `node --test tests/queen-anne.test.mjs` to check placement,
tip height, draw and triangle budgets, fast flight and scanner hits.

## Terrain and viewing positions

In **M → Start from**, choose **Queen Anne Hill** to look uphill at the
three masts, **Queen Anne climb** for the Counterbalance above Prospect
Street, or **Kerry Park** for the [view across Seattle Center](https://www.seattle.gov/parks/parks/kerry-park).
Press **Y** to enter scenic view and **]** to zoom in.

The following checks use the median of ground-classified points within
5 m of each sample in the [King County survey](https://www.fisheries.noaa.gov/inport/item/78465).
Heights are metres above NAVD88. They describe the bare ground beneath the
pavement. The 10 m grid and the point samples come from the same survey.

| Location | Latitude | Longitude | Ground returns | Terrain |
| --- | ---: | ---: | ---: | ---: |
| Roy Street | 47.6254523 | -122.3567040 | 45.23 | 45.21 |
| Prospect Street | 47.6287113 | -122.3566827 | 91.00 | 91.27 |
| Highland Drive | 47.6295710 | -122.3566240 | 106.04 | 106.14 |
| West Galer Street | 47.6323147 | -122.3567787 | 122.85 | 122.80 |
| Kerry Park | 47.6294658 | -122.3599000 | 103.83 | 103.73 |
| Hilltop sample | 47.6308417 | -122.3547667 | 143.25 | 143.20 |

In the 40 m stretch immediately north of Prospect Street the fitted ground
slope was 18.2%. The terrain rises 7.43 m over those 40 m, about 18.6%.
The flight model, foundations and roads use these elevations at their original
scale. At a distance the renderer retains the fine mesh in cells where
simplification would lose a crest more than 75 cm above the highest corner.
Elevated city tiles cast shadows in the cached directional shadow map.

The south leg of KIRO crosses an apparent extension of the equipment hut in
the bundled outline. Ground returns at about 123 m surround the leg, and
the main roof at about 128 m begins farther south. The built-in layer keeps
the main rectangle, preserving record 3258 for material and damage lookups.
Local replacement layers keep their own outlines. The canopy also excludes
inferred trunks within each frame so the steelwork stays clear for flight.
