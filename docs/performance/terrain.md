# Terrain detail and visual checks

The [terrain builder](../../src/terrain.ts) keeps the Seattle Center corridor at its full 4 m nominal spacing. The other nested 3DEP grids pack three triangle lists into each tile's index buffer. A change in preset or a 24 m camera move updates the draw range. Gameplay, collisions, UV coordinates and normal generation use the original grids at all times.

The [index generator](../../src/terrainLod.ts) uses steps of one, two or four original cells. At a tile edge or a transition to full detail it connects a center vertex to every original edge sample. Partially cut blocks retain the original triangles so the nested areas can meet along their entire boundaries. The generator preserves coastal crossings on the regional grids, city elevations of 3 m and lower, and high peaks above 1,100 m in render coordinates. Above the city, the lowest tier keeps full detail for every tile whose bounding sphere comes within 760 m of the camera. Realistic extends this to 1,610 m and Ultra to 2,600 m.

## Static browser comparison

On 2026-12-24 Chromium with ANGLE Metal on the Apple M5 Pro rendered four frozen views at 1,440 × 900. I changed only the terrain index ranges between passes with Realistic lighting and froze animation. The counts below come from `renderer.info.render.triangles` immediately after one main scene render. They include visible scenery. They exclude the separate water reflection pass. FFmpeg measured average PSNR between paired quality-95 JPEG screenshots. The images looked continuous along the shoreline and horizon. The comparison tests visual change at four views, not geographic accuracy or sustained frame rate.

| View | Eye in game meters (X, Y, Z) | Yaw and pitch (radians) | Full terrain | Realistic terrain | Image PSNR |
| --- | --- | --- | ---: | ---: | ---: |
| Seattle Center | −139, 188, −302 | −0.016, −0.165 | 3,148,286 | 2,887,876 | 59.03 dB |
| Elliott Bay | −1650, 70, 850 | −1.43, −0.09 | 2,309,941 | 1,965,409 | 61.51 dB |
| West toward the sunset | −610, 78, 120 | 1.46, −0.08 | 1,631,712 | 1,457,440 | 61.49 dB |
| Flight ceiling | 0, 18000, 0 | 0, −1.41 | 2,339,458 | 1,865,024 | 46.85 dB |

Across all tiles before frustum culling, the Seattle Center camera selected 924,398 terrain triangles in Performance, 965,320 in Balanced, 1,121,364 in Realistic and 1,540,994 in Ultra. All full-resolution tiles together contain 1,728,704 triangles. Index storage rises from 10,372,224 to 17,367,516 bytes. No additional draw calls or per-frame geometry uploads are required. The CPU still decodes the full DEM and creates the three lists on startup. Changes in distant relief can remain visible at a detail transition.

## Reproduction

1. Run `node --experimental-strip-types --test tests/terrain-lod.test.mjs` to check perimeter edges, cutouts, orientation, projected area, sea level, peaks and near-field selection.
2. Open the Vite dev server with `?qa`, choose Realistic and allow the environment to load. Hide the HUD and character in the test view. Use `sim.renderer.setAnimationLoop(null)` to freeze the scene in a disposable tab.
3. Set `sim.camera.position` from the table and call `sim.camera.rotation.set(pitch, Math.PI-yaw, 0, 'YXZ')`. For each object with an `updateTerrain` callback, call `object.userData.updateTerrain(object.geometry.boundingSphere.center, 3)` for the full grid, then `object.userData.updateTerrain(sim.camera.position, 2)` for Realistic. After each whole-scene selection, call `sim.renderer.render(sim.scene, sim.camera)`, read the triangle count and capture a screenshot. A reload restores play.
4. Compare each image pair using `ffmpeg -i full.jpg -i realistic.jpg -filter_complex psnr -f null -`. Scene updates and changing vehicle visibility affect total counts across runs.
