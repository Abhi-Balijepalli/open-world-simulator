# Seattle Center production log

**Local integration checkpoint · 2026-12-24 · `feat/photorealistic-seattle-center`**

The baseline is `d8afd1f`. This checkpoint covers commits through `693b359` and distinguishes active work in the shared checkout. The lead owns final integration and release checks. Keep the branch local until the owner requests a push.

## Current direction

- Prioritize the map from Seattle Center along Broad Street to Elliott Bay. Compare the Needle, the downtown skyline, mature tree cover and street life with the owner's reference photographs. The playable area has surveyed controls, inferred features and authored scenery. Photo-level fidelity and citywide survey accuracy remain open.
- Keep one dry sunset with amber light, peach clouds, cooler shadows and optional marine mist. This supersedes the original day and night cycle and the early violet grade. Rain and separate night, morning and noon scenes are out of scope for this pass.
- The owner took over new suit art, then supplied a GLB for local animation work. Keep [Kestrel](../art-direction/kestrel.md) as the original public suit. Keep the private GLB, Blender renders, editable caches and local map archives outside Git.

## Current assignments

Four concurrent slots include the lead. The same contributors handled successive assignments. The table tracks file ownership by pass so a later shader or collision change can be reviewed independently.

| Owner and scope | Files and dependencies | Acceptance and status |
| --- | --- | --- |
| Integration lead (`root`) | `main.ts`, `index.html`, `armor.ts`, `localSuit.ts`, `suitMotion.ts`, `vite.config.mjs`, visual and flight tests. Depends on the supplied rig, camera and graphics settings. | Preserve Kestrel startup, optional local selection, both cameras, preview and return to gameplay. Local animation and pack integration committed in `980ee3d`. Final browser and distribution checks pending. |
| Belltown and contact physics (`belltown`) | `belltown.ts`, `campus-roofs.ts`, `campus-stadium.ts`, earlier Needle glazing, `sidewalkContact.ts`, `structure.ts`. Depends on mapped building outlines, pavement triangles and movement sweeps. | Integrated Belltown silhouettes, surveyed hall roofs, stadium construction, sidewalk support and first-contact roof fix. Checked ramp heights, landings and repeated downward thrust. |
| Vegetation and street life (`natural_foliage`) | `vegetation*.ts`, `envelope.ts`, `roofscape.ts`, initial `distantStreets.ts` and terrain pass, pedestrian portions of `urbanTraffic.ts`, `urbanWalkers.ts`, `tools/blender/local_preview.py`. Depends on canopy estimates, SDOT, building rings and street instances. | Integrated mature crowns, contained roof fixtures, distant road coverage and varied walking pairs. Checked matching cameras and geometry budgets. The private Blender study stays local. |
| Local animation QA (`skyline_art`) | `tests/local_suit.py`, `tests/suitMotion.test.mjs`. Browser checks use the owner's private file. Unit fixtures use generated clips. | Browser checks cover both loading paths, previews, movement, wrist display, reload and fallback. Test code committed in `698745e`. Eight motion tests committed in `693b359` and passing. |

## Integrated work across passes

| System | Evidence and acceptance | Remaining limits |
| --- | --- | --- |
| Geography and terrain | [Local archive report](../geographic-controls.md) records both Downloads files, projection, compare, apply, reload and restore. The defaults retain 2026 SDOT streets and 2025 OSM buildings. 3DEP terrain, LiDAR roof estimates and [terrain detail levels](../performance/terrain.md) are integrated. | Twelve of sixteen horizontal controls fell within 3 m. Recheck John Street, Second Avenue, Elliott Avenue and Alaskan Way. Coastal deck heights and many roofs remain estimates. |
| Architecture | [Campus](../asset-library/campus.md), [downtown](../asset-library/skyline.md), [Belltown](../asset-library/belltown.md), [stadium](../asset-library/stadium.md) and [Pier 57](../asset-library/waterfront.md) have custom geometry. Needle glazing, tapered supports and moving lifts landed in `4e9668a` and `e6acf77`. [Roof tests](../asset-library/roofscape.md) check fixture containment, both windings, host buffers and triangle limits. | Rooftop layouts are inferred. Generic buildings retain flat collision roofs. Small equipment has no individual collider. |
| Streets and people | [Paving and traffic](../asset-library/streets.md), [distant streets](../asset-library/distant-streets.md), [canopy](../vegetation/README.md) and [pedestrians](../asset-library/pedestrians.md) are integrated. The walking pair comparison at 8 s used the same camera before and after `63e065f`. Active pedestrian triangles fell from 112,392 to 86,728 with distant detail reduction. | Four procedural outfits repeat. Close faces stay stylized. Distant road paint adds no drivable mesh. Traffic follows authored circuits. |
| Dusk and water | `b846cf5` revised the purple grade. HDR environment light, four presets, window interiors, headlights, Ultra bloom, contact shading and bay reflections are integrated. `tests/browser.py` checks saved sunset settings and mist selection. | Verify the latest dusk tuning against the reference photos. A WebGPU adapter was detected. The game and visual tests use WebGL 2. |
| Character pipeline | [Blender and GLB validation](../../tools/asset-pipeline/README.md) covers the engine asset and an animated whole-suit study. The game builds Kestrel from profiles and uses the shared compressed engine. The supplied GLB has 18 authored clips. The private Blender check rendered front, back, helmet and flight views. | The local pack uses named bones and clips. Check actual joint clearance in both cameras. The private source reports a noncommercial license. Keep it separate from the public asset inventory. |
| Flight, HUD and navigation | Chase inertia, braking, altitude and waterline checks, helmet instruments, wrist display, street search, scenic camera and 16 starting views are available. The local mixer blends gait, takeoff, hover, boosted flight, braking, landings, impacts and firing. | Recheck the uninterrupted Seattle Center to Elliott Bay flight and transitions between bundled and local models after integration. |
| Physics and particles | [Static landmark sweeps](../asset-library/landmark-collision.md), localized facade damage, support failures, saved rubble, debris energy checks and repair are integrated. `4465bb8` and `980ee3d` connect pavement support to walking. `a550eea` catches downward thrust starting on a roof. | Landmark shells remain protected. The pavement index covers rendered supporting triangles in the detailed district. Check new curb layouts and high-speed touchdowns in motion. |

## Verification and handoff

- The pedestrian checkpoint passed 79 Node tests and the production build. After the roof fix, 19 focused physics, sidewalk, roof fixture and pedestrian tests passed. The sidewalk case compares indexed heights with downward rays on real paved geometry, including both ramps and a path. Ten synthetic wrist and movement tests also passed after local pack integration. These counts overlap.
- Chromium 145 used ANGLE Metal on Apple M5 Pro. Matching views and short samples in the linked reports describe individual passes. Recheck sustained frame pacing, memory growth, both cameras, Ultra and the 18 km view on the final revision. Keep generated captures under ignored `test-results/`.
- At this checkpoint, further edits to dusk, facades, pilot lighting, the Needle crown, curb and street profiles, bay traffic, railway scenery, and the corridor and visual browser scripts were present in the shared checkout. Review integration and test results before treating these as delivered.
- The lead will rerun `npm test`, `npm run build`, the browser checks and [asset and notice validation](../asset-library/README.md). Check automatic loopback loading separately from manual file selection. Confirm that the local GLB is absent from Git and the production output. The distribution review still flags the intermediate street dataset and importer notices.

## Shared contracts

World coordinates use local meters with positive Y up. The pilot origin is 1.02 m above the soles. Bare terrain provides the fallback surface. Detailed paving, roofs and static landmark triangles can support the pilot above that surface. Keep visual detail separate from verified collision behavior. The city and pilot share one Three.js scene.
