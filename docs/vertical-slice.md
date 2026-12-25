# Emerald City — Seattle Center vertical slice

## Try the route

Run `npm ci` and `npm run dev` with Node 24 and open the loopback address printed by Vite. Use a hardware-accelerated desktop browser. WebGL 2 is the default. On a compatible device you can select WebGPU on the title screen or in Settings. Click **Play** or press **Enter** to load the city and prepare the first frame. The [performance report](performance/README.md) compares the four WebGL presets and has matching city views from before and after the work.

1. Start above Seattle Center. Look toward the Needle, Pacific Science Center and downtown. **I** turns the camera toward the pilot with the low western sun behind the suit. Use **I** again to return to the chase camera.
2. Use **M**, select **Broad Street sidewalk** under **Start from**, then visit. **WASD** walks, **Shift** runs and **C** crouches. **F** lifts about 2.45 m into hover. **F** again lands, and **Shift + F** requests a heavier touchdown. **Space**, **Q**, **Ctrl**, **G** or **B** resume manual vertical control.
3. Try **V** to see the gauntlets and wrist display. Hold **W** to accelerate, **Shift** for boost, **B** to brake or **G** to coast under gravity. When a wall or the ground blocks the chase camera, the view shifts to **Auto helmet** until the camera clears. Over the bay, use **F** to slow down and settle at the waterline. Press **F** again to lift off. After a dive, hold **Space** to surface. **R** exits scenic flight, resets zoom and returns to Seattle Center while keeping structural damage.
4. **1**, **2** and **3** equip a pulse, impact wave or survey scanner. Drag to aim and hold **Enter** to fire. With the pointer captured, use the primary mouse button. The inspection key is disabled during a beam or pulse windup to keep the shot on target. **J** deploys paired shoulder jets when a compatible pilot is loaded. With the pointer free, clicking a visible shoulder pod also deploys them. Aim at an ordinary building to test progressive damage. **P → Restore buildings & restart** clears the local damage journal.
5. **Y** enters scenic flight. Zoom with the wheel or brackets and use **Y** to return. **U** hides the HUD while retaining the pilot. **T** switches between dry sunset and marine mist. **K** shows frame and street contact measurements. **H** lists controls.

For the northern route, choose **M → Start from → Interbay to Ballard** and hold **W**. Visit [the bridge](asset-library/ballard.md), [the locks](asset-library/locks.md), [Interbay](asset-library/interbay.md) and [Ballard Commons Park](asset-library/commons.md). Read the [flight area notes](north-geography.md) for the new boundary and fog controls.

## Street clutter

Open `?renderer=webgpu&start=broad-street-curb` and press **V**. Look for a blue recycling dumpster with a tied bundle of cardboard, a parcel and an open produce box. Use **M → Start from** to compare **Fifth Avenue shops** downtown and **Ballard curbside** on Leary Avenue NW. The sidewalks, bus stops and storm drains have [procedurally placed clutter](asset-library/streets.md#baskets-and-litter). In normal play there is no cleanup task, marker or score.

Walk into a dumpster to slide along it. Turn the chase camera past the lid and watch it move closer to the pilot. By the curb, use **F** to hover and **Shift + F** to land hard. Loose leaves and paper flutter, bottles roll and packed boxes stay put. Run `python3 tests/street_clutter.py --renderer webgpu` against the development server to check the three starts, contact, scattering and a flight out of range. Use `--renderer webgl` to check WebGL 2.

## Street cleanup

The earlier pickup activity remains available through `?cleanup&start=broad-street-bench` or the original `?start=street-cleanup` bookmark. Walk within 2.55 m of a marked item and press **Z**. The ring moves from the item to a reachable green basket. Press **Z** within 4.65 m of a basket to toss the item in. Tapping twice quickly queues a single throw. **V** switches views while carrying. The count next to the prompt tracks that spot, and the notification gives your total.

**Shift + Z** puts the item back. So does **Z** away from a basket. Taking off or changing locations before release leaves the item where you found it. Cleared spots stay clean when you use **R** or travel by map. Reloading the page restores the litter. **P → Restore buildings & restart** restores the litter **and** clears saved building damage.

Visit **Broad Street bus stop** for a parked municipal truck. Pick up the can and takeout box, then follow the marker toward the cup. The distance cue changes to **Z** when the cup is in reach.

Run `python3 tests/cleanup.py --renderer webgpu` or `python3 tests/cleanup.py --renderer webgl` against the development server. Add `--pilot` to exercise a linked local pilot. The test checks both cameras, rapid taps, pause, takeoff, return visits, a full reset and a ground impact.

## Powered flight

At Mach 1 the edges of the view streak in the direction of travel. The pilot and the center of the helmet view stay sharp. Brake with **B** to watch the effect fade. Turn off **P → Settings → Camera motion** for a steady view, or use **Y** for a clean scenic frame.

Choose **Needle flyby** on the map and hold **Shift + W** at the starting heading. The pilot passes west of the Needle in just over two seconds. Hold **B** as the tower goes by, then release the movement keys before letting go of the brake. Releasing only the movement keys lets the suit coast farther. At 350 m/s in level flight, active braking takes about 0.38 seconds and 64 meters. Give yourself extra space for reaction time.

Try **Bay hover** with the linked pilot. Press **U** to hide the instruments and look at the two rings spreading below the boots. Hold **Space** to clear the spray. Once you have room, hold **G** to cut thrust, then **B** to arrest the fall. **V** shows how the gauntlets move through a turn or a hard stop. Turn off camera motion in Settings for a steady view.

The flight controller budgets thrust for gravity, drag and steering. The pilot shifts weight through the shoulders, spine and knees, then extends the arms as the suit brakes. Each nozzle follows an animated socket. Jet direction and brightness use the current acceleration, and the wake records the path the boots took through the air. Ground contact stirs grit. The water effect simulates spreading foam and droplets on the existing surface. The flight dynamics are tuned for fast play and the pilot still uses a simplified collider.

## Elliott Bay dive

Choose **Elliott Bay dive** on the map or open `?renderer=webgpu&start=elliott-bay-dive`. The pilot starts 7 m below the surface. Look up to see the refracted sunset. Use **V** for the helmet and **W** to swim through a school of herring. Release the controls to hold depth below 1.6 m. Close to the surface the suit floats up. **Q** descends, **B** brakes and **Space** ascends. The depth instrument measures distance below the surface. The map reports distance from the pilot's centre to the bed.

Hold **Q** until the dive light reaches the rippled sand. Jets on a linked pilot stir loose sediment close to the floor. Look up from the bottom to test automatic camera clearance. Hold **Space** to break the surface. To practise entry from above, start at **Bay hover**.

Use **V** for helmet view, select **3** and press **Enter** to measure the distance from the camera to the seabed, shoreline, surface or a bridge support. If a support blocks ascent at Ballard Bridge, release **Space**, face the open channel and move clear with **W** before rising. The light dims near concrete. A steep look near the waterline can switch the camera to **Auto helmet** until there is room behind the suit again.

Use **F** or **Shift+F** above water for an assisted landing at the surface. **Q** still dives through it. **Y** switches to scenic flight and clears the suit's wake. **R** recalls the pilot to Seattle Center and restores the normal camera.

The seabed is an approximation based on distance to the mapped shoreline. Its triangles also determine the collision height. Depths and fish locations are procedural. Rocks, shells and plants are decorative. The water surface remains at zero elevation for contact. Refraction, light patterns, wakes and spray are visual effects.

Run `python3 tests/dive.py http://127.0.0.1:5173/ --webgpu` against the local Vite server. Omit `--webgpu` for WebGL 2, add `--pilot` to exercise the linked character, or add `--captures` to save local screenshots. The timing covers a 2.4-second underwater strafe at 1440 × 900 after loading.

## On foot

The chase camera rises over the right shoulder while standing, walking and running. Near a tree it moves inward to keep the pilot in view. Takeoff eases back to the centered flight view. The helmet keeps its own eye height and aim.

Choose **Broad Street sidewalk** and walk forward with **W**. Face a pedestrian and look for the **E** prompt. Tap **E** to throw a punch or hold it to alternate hands. Three consecutive hits end in a heavy strike. Pedestrians stagger or fall if there is room, then get back up and resume their route. Backing away or strafing overrides the short step into range. Switch to the helmet with **V**. Switching off camera motion also disables the swing around the pilot and the impact shake.

Punches work on nearby facades too. They need a clear path, stop at protected landmarks and are unavailable underwater, during assisted flight, above 16 m/s or while another weapon is firing.

## Tower approach

Choose **M → Start from → Tower approach → Go there**. With the default map, leave the camera facing the tower. Hold **X** for about half a second and release. The pilot braces, the camera moves over one shoulder and the beam cuts into the wall. Use **3** and **Enter** to scan the remaining structure. Switch views with **V** and try a full charge. The ring takes 1.45 seconds to fill. Hold until the release prompt appears, then let go. **B** arrests the recoil in flight.

The suit needs 55% energy to begin charging. A tap spends 17% on release and a full shot spends 55%. Pausing, going underwater or switching away from the game cancels an unfinished charge. The shoulder jets and palm tools remain locked during discharge. Helmet and chase aiming both check for obstructions between the chest and the reticle.

Hits close together widen and deepen the cut. Damage to supports spreads between adjacent floors. The weakest band gives way, the upper floors tilt and drop, and facade panels break away. Heavy debris can damage other buildings or land on a roof and fall again if that roof collapses. The scanner follows the moving exterior and the eventual rubble.

This uses an approximate support model. The pilot still collides with the full footprint of a partially fractured wall and cannot fly through a recess. Protected landmarks intercept the beam and stay standing. **R** leaves rubble and other damage in place. **P → Restore buildings & restart** repairs the whole map.

## Use the latest artist export

The game loads one optional local character. The local development server reads the file through an ignored link and the game can also use the file picker under **Settings → Local character file**. A standard build or missing link starts with working camera flight and no visible character until a compatible file is chosen. The [Firebase edition](firebase-hosting.md) includes the separate DeltaPilot export. A failed replacement leaves the current pilot attached.

On a Mac with the export in Downloads, run the following once in a fresh checkout.

```sh
mkdir -p .tools/local-suits
ln -s "$HOME/Downloads/DeltaPilot.glb" .tools/local-suits/DeltaPilot.glb
```

When the artist overwrites the source at that path, finish the export and choose **Reload linked GLB**. **N** and **Shift + N** cycle through all embedded clips, including new names. Arrow keys orbit the preview. Move to return to flight. See [asset checks and Blender inspection](../tools/asset-pipeline/README.md) and [inventory](asset-library/README.md) for bone names, validation warnings, licensing and export instructions.

The supplied standalone flight demo informed the 224 ms paired discharge, assisted flight switch and 2.3 s shoulder cycle. The game uses the full-resolution GLB. The HTML, its compressed copy of the model and the private source file remain outside version control. The model cites CC BY-NC 4.0 and refers to a separate NOTICE.txt that was absent beside this export. The [release notice](../tools/hosting/NOTICE.txt) records the model author, source, license and modifications from the other supplied files.

## Technical decisions

| Change | Reason and observable limit |
| --- | --- |
| Keep one dry dusk with optional marine mist | Warm light comes from the west. A low band of reflected color sits above the opposite horizon. The HDR cloud source is a licensed panorama from another location. |
| Reflect Seattle on the pilot | WebGL 2 uses the sky shader and simplified district surfaces in a 128 px per face local cube map on Balanced and higher. The clearcoat and rough base sample different mip levels. Captures reuse building buffers and skip fine trim. The cube omits cars, trees, nearby pieces of broken walls and detailed interiors. Performance uses directional fill. WebGPU uses its own analytical sky response. Both renderers use the two nearest lamp positions. |
| Keep the artist’s source unchanged | A runtime material adjustment warms the red pigment and retains mapped surface variation. The pilot and camera-local arms come from one skin. Poses blend on top of flight movement, with aim correction at both elbows. The 19 authored clips remain individually previewable. |
| Use actual contact surfaces | The previous ground clamp used terrain under the raised pavement. Foot support now includes indexed pavement, roof fixtures and static landmark geometry. Descending through a roof while holding Q also required swept support on subsequent ticks. The player collision shape remains simpler than the skin. |
| Keep newer source layers | The historical road file supplied comparison data and aliases. The heightless building file can be selected locally with height transfer and preservation of tower parts. The default uses municipal streets, OSM footprints and 3DEP terrain with a LiDAR height supplement. See [map comparisons](geographic-controls.md) and [source lineage](../data/SOURCES.md). |
| Limit destruction to supported structures | Ordinary shells fracture near the impact, eject debris and can lose support. A journal restores strikes across reloads. Major landmarks block projectiles and remain protected. Roof contact is approximate once an exterior starts falling. |

## Remaining work

- Refine the four geographic control outliers and shoreline transitions, far hills, tree bark, facade variation, street signs and campus interiors. The scene remains a finite reconstruction of Seattle.
- Profile high-speed approaches and impacts, repeated reloads and extended play. Reduce JS parse cost, stream detail, and measure memory again on more devices. The current measurements cover short runs on one Mac.
- Extend traffic routing, moving-object contact, material fracture, water interaction and the helmet instruments. See the [longer roadmap](PLAN.md) for acceptance cases.
- Review redistribution of filtered municipal data and the optional importer dependency notices. Retain private local file handling for the pilot. See the [team log](agent-coordination/README.md) for ownership and follow-up tests.
