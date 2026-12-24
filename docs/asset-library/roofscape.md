# District roofscape

[Envelope details](../../src/envelope.ts) call the [roof generator](../../src/roofscape.ts) for generic buildings within 1,700 m of the Space Needle and buildings at least 48 m tall farther afield. Bespoke landmark, Belltown and tower models retain their own roof treatment. The ground plan and the roof elevation come from the building layer [described in the map sources](../../data/SOURCES.md). Rooftop layouts and materials are artistic estimates. They do not identify actual mechanical systems on specific properties.

The longest wall defines a local frame. A seeded palette varies the membrane tint, seam pitch and orientation. Each roof can carry at most four equipment pads. A center containment test and segment intersections keep the pads inside concave footprints with 0.76 m clearance. A 0.61 m band of darkened membrane gives the equipment a contact shadow. Adjacent pads keep 1.25 m separation. Individual roof fixtures share the district's damage and repair buffers. The existing flat roof remains the collision surface. Small equipment has no independent collision.

| Original asset | Details | Triangle budget |
| --- | --- | --- |
| Mechanical penthouse | Louver, door, roof cap, optional upper housing and antenna | 100 or fewer including curb shading |
| Cooling unit | 1–5 exhaust fans, raised housing, return duct, collars and shared curb | 128 or fewer including curb shading |
| Roof monitor | Sloping glass, aluminium mullions and ridge cap | 64 or fewer including curb shading |
| Amenity deck | Planted beds, raised seating and decking joints | 136 or fewer including curb shading |

The Emerald City team authored these generators under [Apache 2.0](../../LICENSE). They add no binary downloads, scene nodes or materials. They reuse the 768 × 768 membrane texture and vertex colors. Within 740 m, the fans use 12 sides and carry hubs and grilles, the louvers gain crossbars, and the deck gains joints. Other roofs use eight-sided fans and simpler trim.

## Validation

Run `node --experimental-strip-types --test tests/roofscape.test.mjs`. The tests cover both windings, concave spans, rotated footprints, host buffer boundaries and a triangle budget across 70 seeds.

The 1440 × 900 Chromium review on Apple M5 Pro via ANGLE Metal used the Realistic preset with HUD and suit hidden. Across 35 districts the integrated building buffers changed from 1,872,327 to 1,943,545 triangles and from 1,549,597 to 1,711,713 vertices. The underlying building count also changed from 6,458 to 6,457 buildings during parallel development. These totals represent the scene at capture time.

For repeatable visual comparisons, use local x, z, height above ground in meters, yaw and pitch in radians. Each sample covered 60 animation callback intervals.

| View | x | z | Height | Yaw | Pitch | Before / after p95 interval |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lower Queen Anne | −597 | −1050 | 76 | −0.24 | −0.59 | 9.3 / 9.7 ms |
| Seattle Center approach | 387 | −502 | 93 | 0.34 | −0.59 | 9.3 / 8.6 ms |
| High skyline | −590 | −1145 | 130 | −0.146 | −0.102 | 9.0 / 17.0 ms |

The skyline sample slowed while several scene systems were changing. Browser callback pacing includes the whole frame. Isolating the roof cost would require identical builds with the roof generator switched independently.
