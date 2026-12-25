# District roofscape

[Envelope details](../../src/envelope.ts) call the [roof generator](../../src/roofscape.ts) for eligible houses across the map, generic flat roofs within 1,700 m of the Space Needle, designated commercial streets, and buildings at least 48 m tall farther afield. Bespoke landmark, Belltown and tower models retain their own roof treatment. The ground plan and the roof elevation come from the building layer [described in the map sources](../../data/SOURCES.md). Rooftop layouts and materials are artistic estimates. They do not identify actual mechanical systems on specific properties.

The longest wall defines a local frame. Aerial [roof color estimates](../../data/SOURCES.md#building-finishes) set the membrane or shingle tint where available. A seeded palette supplies missing tints. The seed also controls seam pitch and orientation. Each roof can carry at most four equipment pads. A center containment test and segment intersections keep the pads inside concave footprints with 0.76 m clearance. A 0.61 m band of darkened membrane gives the equipment a contact shadow. Adjacent pads keep 1.25 m separation. Individual roof fixtures share the district's damage and repair buffers. The flat roof remains a base collision surface. Roof housings, skylights and planter beds have additional contact volumes. Fine trim and antennas are decorative.

| Original asset | Details | Triangle budget |
| --- | --- | --- |
| Mechanical penthouse | Louver, door, roof cap, optional upper housing and antenna | 100 or fewer including curb shading |
| Cooling unit | 1–5 exhaust fans, raised housing, return duct, collars and shared curb | 128 or fewer including curb shading |
| Roof monitor | Sloping glass, aluminium mullions and ridge cap | 64 or fewer including curb shading |
| Amenity deck | Planted beds, raised seating and decking joints | 136 or fewer including curb shading |

The Emerald City team authored these generators under [Apache 2.0](../../LICENSE). The equipment uses the existing district groups and vertex colors. Level roofs retain the 768 × 768 membrane texture. Slopes use a 1024 × 1024 [Grey Roof 01](https://polyhaven.com/a/grey_roof_01) color map with an 8 m repeat along the eaves. Both share the same roof draw group. Within 740 m, the fans use 12 sides and carry hubs and grilles, the louvers gain crossbars, and the deck gains joints. Other roofs use eight-sided fans and simpler trim.

## Houses and brick storefronts

[House roofs](../../src/houseRoof.ts) use low gables, hipped ends, contrasting rake boards and occasional chimneys. Reference images include [Queen Anne Craftsman houses, figures 14–15](https://www.seattle.gov/documents/Departments/Neighborhoods/HistoricPreservation/Landmarks/CurrentNominations/2025/LPBWildeStreatfieldHouseNOM.pdf#page=45) and the [city's Fremont survey](https://seattle.gov/documents/departments/neighborhoods/historicpreservation/historicresourcessurvey/context-fremont.pdf#page=20). Selected brick storefronts receive a street-facing stepped parapet with flared coping, informed by [Seattle's record of the Theisen Block](https://web.seattle.gov/DPD/HistoricalSite/QueryResult.aspx?ID=2147015874). All geometry is original. Individual roof styles, pitch, vents and chimney locations are estimates.

The generator looks for a clear rectangular span covering at least 63% of a 39–220 m² residential outline. Smaller wings retain their existing surface. The mapped building height remains the wall top and damage key. A ridge can rise an additional 2.16 m and the chimney can project above it. Two to five nested contact volumes approximate a slope for landings, camera clearance and projectile hits. Expect steps of up to 47 cm. Overhanging eaves and decorative trim have no separate contact surface. On fracture, the standard damaged shell replaces the intact roof and removes those contacts. Repair restores both.

Each pitched roof uses at most 46 vertices and 46 triangles, including trim. Six silhouette triangles stay visible when the renderer culls detail. Parapets use two or three 18-triangle tiers. To check the roofline in game, use these poses in local meters above ground and radians.

| View | x | z | Height | Yaw | Pitch |
| --- | ---: | ---: | ---: | ---: | ---: |
| 6th Avenue W gable | −144.898 | −2099.914 | 1.02 | −1.2583 | 0.22 |
| Queen Anne low flight | 74.471 | −2203.707 | 17 | −0.5 | −0.38 |
| NW Vernon Place parapet | 293.676 | −5687.787 | 5.836 | 2.4569 | 0.103 |

## Validation

Run `node --experimental-strip-types --test tests/roof*.test.mjs`. The tests cover both windings, concave spans, rotated footprints, host buffer boundaries and a triangle budget across 70 equipment layouts and 100 house samples. They also verify landing, fracture and repair contacts.

The original flat-roof review at 1440 × 900 in Chromium on Apple M5 Pro via ANGLE Metal used the Realistic preset with HUD and suit hidden. Across 35 districts the integrated building buffers changed from 1,872,327 to 1,943,545 triangles and from 1,549,597 to 1,711,713 vertices. The underlying building count also changed from 6,458 to 6,457 buildings during parallel development. These totals represent the scene at capture time.

For repeatable visual comparisons, use local x, z, height above ground in meters, yaw and pitch in radians. Each sample covered 60 animation callback intervals.

| View | x | z | Height | Yaw | Pitch | Before / after p95 interval |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lower Queen Anne | −597 | −1050 | 76 | −0.24 | −0.59 | 9.3 / 9.7 ms |
| Seattle Center approach | 387 | −502 | 93 | 0.34 | −0.59 | 9.3 / 8.6 ms |
| High skyline | −590 | −1145 | 130 | −0.146 | −0.102 | 9.0 / 17.0 ms |

The skyline sample slowed while several scene systems were changing. Browser callback pacing includes the whole frame. Isolating the roof cost would require identical builds with the roof generator switched independently.
