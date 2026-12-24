# Seattle Center landing and clearance

The static campus meshes marked `campusSolid` support landing, walking, takeoff, chase-camera clearance and survey scans. The scanner identifies the nearest landmark and reports its range. If a pulse or impact wave strikes a landmark first, the landmark shields buildings behind it. For this milestone these shells are protected. Mapped buildings outside the campus still use the separate footprint, fracture and repair simulation.

## Geometry and limits

[The index](../../src/landmarkCollision.ts) transforms the rendered triangles into world coordinates once, grouping them in 8 m cubic cells. The initial 33 solid meshes contain 128,936 triangles. Their coordinate and query-stamp buffers use 5,157,440 bytes plus the cell and name tables. The index requires rebuilding after changes to a static transform or mesh.

Each movement sweeps an upright box with a 0.34 m horizontal half-width and a 1.02 m vertical half-height. The chase camera sweeps a 0.17 m half-width cube. Continuous interval tests along the box axes, triangle normal and edge cross products allow thin surfaces to block high-speed motion from either side. Contacts preserve tangential motion. A 6 cm probe follows shallow roof slopes after touchdown. The shape intentionally stays upright during banking and prone flight. It can stop short of narrow corners or allow a long limb to clip. Surface contacts do not resolve initial interpenetration after teleportation.

These collisions cover static exterior geometry. Moving train cars, lights, spray, text, furniture, vegetation and secondary fragments are outside this index. The game does not yet simulate structural failure of the custom landmarks.

## Reproduce

Run `node --experimental-strip-types --test tests/landmark-collision.test.mjs` with Node 24. The tests include the actual Needle and 5th Avenue monorail, thin synthetic panels, open spaces, slanted triangles, competing contacts, landing, walking, and thrust release.

A browser check in Chromium 145 on Apple M5 Pro Metal used the development server with `?qa`. In a fresh profile, set the pilot position to x = 0, z = 0, y = 275 m over the Needle. Hold Shift and Q until touchdown, release both and confirm a stable pilot center near 226.445 m. Ascend with Space. At y = 121.6 m, fly south in game coordinates from x = 12, z = −35, yaw = 0 and pitch = 0. The open span allows the pilot to reach z = 35. Repeat from x = 0 and the central frame stops the pilot before z = 0. The scanner at the latter approach identifies the Space Needle.
