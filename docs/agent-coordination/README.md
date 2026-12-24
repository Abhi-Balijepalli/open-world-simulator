# Seattle Center production log

All work stays on `feat/photorealistic-seattle-center`. Four concurrent slots are available, including the integration lead. Specialists work on disjoint files and use separate browser profiles. The lead reviews integration, test results and matching camera views.

| Responsibility | Ownership | Dependencies | Acceptance | Progress and integration |
| --- | --- | --- | --- | --- |
| Direction, geographic rendering, flight and integration | world, terrain, scenery, buildings, main, navigation, tools/geography | 3DEP, NAIP, physics, armor | Same elevations for collision and terrain, two cameras, ground to 18 km | Baseline captured, terrain processing underway |
| Art direction, mechanical modeling, rig, materials and movement | armor modules, docs/art-direction | Blender nozzle, camera pose | Articulated original suit and cockpit at real scale | Resuming prior mesh work |
| Blender, materials, asset delivery and optimization | tools/blender, tools/asset-pipeline, tools/validation, assets/characters, pipeline loader | Rig nodes and Khronos tools | Repeatable Blender render, GLB validation and in-game round trip | Tools being configured |
| Structural damage, water impacts and particles | damage, particles, effects, structure, physics tests | Building bases, velocity, 1.02 m sole offset | Sweep, localized strikes, collapse, bounded debris, reset | Sweep and support tests passed, visible effects in progress |
| Local geography and attribution | outlines, heights, local, archive, control point report | Two Downloads originals | No source overwrite, compare names, apply, reload, restore | Initial archive audit and transfer prototype |
| Architecture, street assets and vegetation | Campus and district modules | Elevation sampler, measured locations | Distinct landmarks, planted streets and street furniture | Awaiting elevation integration |
| Lighting, atmosphere, water and shader work | atmosphere, climate, graphics settings | Sky probe and time | Preset differences visible in matched views | HDR source identified |
| Instruments and interaction | HUD, visor, menus | Camera and flight state | Usable at desktop sizes, settings and unobstructed capture | Existing HUD audited |
| Performance, QA and release audit | tests, docs/performance, asset catalog | Integrated build | GPU and browser identified, tests and reference captures | Baseline at d8afd1f recorded |

## Integration contracts

The character origin is 1.02 m above the soles. World axes are local meters with positive Y up. Terrain, foundations, camera clearance and particle contacts share an elevation sampler. The city and character render in one Three.js scene. Historic map files and full editable production caches stay outside version control.
