# District traffic and parked cars

[Sportback and SUV](../../src/urbanVehicles.ts) are original Emerald City models under Apache-2.0. Both use the existing vehicle material and sky reflections. There are no new image, audio or model downloads. Plates encode fictitious digits per paint variant. These repeat across the fleet.

Near bodies combine stamped rear panels, a recessed plate surround, curved running lights, exterior mirrors, a glazed cabin and separate window frames into one draw per prototype. With the red paint variant the sedan uses 8,952 triangles and the SUV 9,504. The number of plate glyph segments varies slightly by paint. Both distant bodies use 216 triangles. Shared wheel and braking meshes are separate. Traffic simulation, placement, suspension and collision behavior are unchanged.

[Regression tests](../../tests/vehicleBodies.test.mjs) load actual merged traffic meshes through Vite and check geometry bounds, unit normals, light channels, rear glass and mirror position. In browser QA the red SUV is parked at grid (−85.748, 120.903) beside Broad Street. To inspect the rear three-quarter view, set yaw to −1.244, pitch to −0.084 and the camera height to 1.26 m above grade from 4.91 m back. Stationary vehicles have reflective lenses with running lights disabled.
