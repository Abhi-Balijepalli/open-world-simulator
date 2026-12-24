# Kestrel flight suit

Kestrel is an original powered airframe for one adult pilot. A smoked wraparound visor retracts over a sealed optical assembly. The cooling apertures on the back align with the two pivoting nacelles. The cyan, amber and blue strips indicate the selected tool. Exposed titanium stays on moving shafts and sacrificial edges. Large painted volumes keep the figure legible at chase distance.

## Geometry and rendering

Modify the loft profiles, rings, blades and panels in `src/armor-model.ts`. Their dimensions use millimetres. The builder in `src/armor-mesh.ts` converts to metres before storing joint transforms and vertices. Local +Y is up and −Z is forward. The neutral sole is about 1.02 m below the pelvis. Each named moving assembly owns a single rigid plate mesh with indexed PBR finishes. The first-person forearms use the same hand and gauntlet profiles.

`armor(camera).model` exposes the neutral third-person hierarchy before the first update. Keep rigid pivot names when converting through Blender. The game generates the plated body from these profiles, loads the two articulated iris engines from a shared GLB, and drives them with the same lift state as the exhaust. The wrist computer is a dynamic 512 × 384 texture in helmet view.

UV0 indexes the finish strip, which packs clear coat, roughness and metallic factors in RGB. A second strip controls energy emission. The browser adds a 512 × 512 detail texture generated with a fixed seed. Its four channels vary roughness, surface scratches, chipped paint and water droplets. Projection in joint space keeps wear attached during animation. Set `wear` to 0 for factory, 1 for operational and 2 for battle damage. These are cosmetic presets. The wet mask recedes after resurfacing. The shader detail and wrist readout are runtime effects.

## Pose checks

- On level ground, inspect the heel, toe roll, hip bend, canopy clearance and deployed tool. Walk, run, crouch, take off and land.
- Bank at speed, coast into freefall and brake. Check nozzle axis, rotor deployment, gait blending and plume shutdown.
- Enter water with the canopy open. Verify that it closes, the jets dim, and the suit dries after leaving the water.
- Compare both cameras across all tools. The left display should match energy and selection. Test a narrow viewport too.

The current motion controller blends rigid-joint poses. Foot placement still needs terrain-aware inverse kinematics for stairs and steep slopes. The opening shield reveals instrumentation. No pilot face is included.
