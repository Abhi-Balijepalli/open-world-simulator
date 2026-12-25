# SIFF Cinema Uptown

The [theater at 511 Queen Anne Avenue N](https://www.siff.net/cinema/cinema-venues/siff-cinema-uptown) sits in Lower Queen Anne. Its [daytime exterior](https://www.siff.net/media/blog/photo-galleries/siff-2018-daily-recap-may-21) and [evening marquee](https://www.siff.net/media/blog/photo-galleries/cinema-italian-style) informed the stepped crown, blue enamel, two angled reader boards, bulbs, horizontal neon, window surrounds, concession booth and four poster cases. [The model](../../src/anneLandmark.ts) uses original geometry, abstract landscape prints and a festival announcement. No reference images or film artwork ship with it.

The 27-corner lot is core building 3165. Its southeast corner is at 47.623373° N, 122.356866° W. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and © [OpenMapTiles](https://openmaptiles.org/). See [map sources](../../data/SOURCES.md) for attribution, ODbL terms and the roof survey.

Near the avenue, [2021 King County USGS 3DEP returns](https://usgs-lidar-public.s3.amazonaws.com/WA_KingCo_1_2021/ept.json) put the raised parapet near 50.6 m NAVD88, roughly 23–31 m north of the south corner. The projecting marquee centers 27 m up the frontage. The main hall roof and northern shops appear near 49.3 m and 47.3 m respectively. The model keeps the bundled 9.2 m height and a common roof deck 0.76 m below the crown. This simplifies the stepped roofs under the existing single collision volume. The canopy has no separate collider. Neighboring shops inside the same outline use generic interiors and names.

The district batch shares the existing brick, roof, metal, lit trim and storefront materials. The eight doors and concession panes feed the sidewalk lighting mask. This lot generates 7,671 triangles and 11,209 vertices, about 585 kB of indexed geometry including normals and 32-bit indices. All parts stay in one destruction and repair range. [Regression tests](../../tests/anne-landmark.test.mjs) check the parcel, triangle budget, roof winding, elevation bounds, marquee placement and lobby light mask.

## Inspection views

Positions are in game meters. Yaw and pitch are in radians.

| View | x | z | Height above grade | Yaw | Pitch |
| --- | ---: | ---: | ---: | ---: | ---: |
| Across the avenue | -304.61 | -575.89 | 1.81 | 2.094 | 0.14 |
| From the south | -310.61 | -565.50 | 1.84 | 2.803 | 0.12 |
| From the north | -296.11 | -590.61 | 1.88 | 1.212 | 0.11 |
