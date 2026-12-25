# Emerald City • Flight plan

Design for desktop, single player and a present-day Seattle. Realistic is the default. Photorealistic is a user-selectable rendering target requiring calibrated materials, lighting, terrain and source imagery. Higher pixel density alone cannot achieve it. Use local graphics tests, never a browser name alone, to recommend a preset.

## Current scope

The [Seattle Center vertical slice](vertical-slice.md) uses the artist's linked character, dry sunset and optional marine mist. See [measured results](performance/README.md) before choosing a quality preset. The stages below include future work.

## Delivery order

1. **First flight.** Make a small playable approximation around Seattle Center. Support a private rigged GLB, two cameras, visible tools, flight instruments, a navigable city map, settings, pause and recovery. Prove high-altitude travel, a water transition and localized damage early. Test a complete trip from the Needle to the bay and back, including a camera change, dive and reset.
2. **Geographic baseline.** Replace the sample with a dated, reproducible import. Start with Seattle Center, Belltown, Pike Place Market and the rebuilt waterfront including Overlook Walk. Continue through downtown, South Lake Union, Capitol Hill, stadiums, University District and outer neighborhoods. Convert WGS84 coordinates to local east/up/south meters. Reconcile vertical datums before placing streets and piers. Evaluate Seattle Open Data, USGS 3DEP, LiDAR and OSM. Check every layer's license, retain attribution and observe ODbL obligations for derived databases. Record acquisition time, bounds, hashes, source IDs and transformations. Verify at least ten control points per district against independent measurements, aiming for under 3 m horizontal error. Compare street photos only with permission. Publish coverage and measured error with each release.
3. **Flight envelope and armor.** Add articulated walking, rooftop landings, inertial braking, sonic waves, altitude-dependent thrust and pressure limits. Make the helmet show selected emitters, tool cooldown, saturation and seal integrity. Test clearance in confined spaces as the artist updates the rig. Keep external character packs local.
4. **Destructible city.** Expand from individual facade impacts to a support graph and fracture chunks. All material classes including infrastructure and terrain are in scope. Run fixed physics ticks with swept collisions. Derive impact response from relative velocity, mass, angle and material. Budget energy across cracking, motion and heat. Break glass, buckle steel, spall concrete and crater pavement differently. Recompute loads after removing supports. Wake neighboring structures on impact. Cap active fragments, merge settled rubble into collision geometry and store deterministic damage deltas by stable feature ID. Validate with glancing hits, repeated hits, a single failed column, progressive collapse and a falling tower across a tile boundary.
5. **Air and water traffic.** Replace simple traffic loops with scheduled ferries, sailboats, seaplanes, jets and helicopters. Model buoyancy, current, wake, draft, drag and flooding. Plan altitude corridors and avoidance, with coarse updates beyond visible range. Check the cases below before enabling persistent collisions.
6. **Living Seattle.** Route traffic, pedestrians, light rail, monorail, rescue crews and repair vehicles over a shared graph. Closures propagate to route planning. Refine dry sunset reflections, interiors and civilian activities. Save in IndexedDB with schema versions, reset, sandbox and gradual repair options. Add mod documentation and a replay format before considering authoritative multiplayer.
7. **Visual and performance pass.** Stream detailed tiles near the player and coarse terrain to the horizon. Prefetch along velocity, rebase coordinates at altitude and retain colliders while graphics load. Measure 95th-percentile frame times against 16.7 ms and 33.3 ms budgets on named devices. Target under 50 MB to first flight. Add physically based facades, aerial haze, clouds, contact shadows and water reflections with independent quality controls. Compare fixed camera views under matching weather and time of day.

## Cross-system acceptance cases

| Situation | Expected behavior to test |
| --- | --- |
| Dive from above a jet | Predict closest approach, warn in both cameras, sweep through thin geometry and prevent time-step tunneling. Keep airspeed and ground clearance distinct. |
| Enter water slowly vs at boost | Gentle buoyant entry vs speed-dependent spray, deceleration and damage. Use hysteresis at the waterline so the visor stays stable in waves. |
| Lose propulsion underwater | Track hull pressure and battery, offer emergency ascent, detect overhead piers before surfacing. Avoid trapping the player after power failure. |
| Hit a moving ferry | Transfer relative momentum, push floating debris away, recalculate flooding and stability, reroute nearby vessels and dispatch rescue. |
| Collapse a pier or bridge | Stop cars and trains on both approaches, divert vessels, account for submerged rubble and block invalid paths after reload. |
| Crater the shoreline | Recompute water connectivity and shoreline collision. Respect sealed tunnels and below-grade interiors. |
| Fly out of loaded terrain | Preserve momentum, show a coverage warning, retain coarse collision and provide return to Seattle without erasing damage. |
| Change quality or switch camera mid-impact | Preserve simulation and aim. Obstructed chase cameras retract. Keep hands clear of the reticle and make warnings legible without color. |
| Lose focus, GPU context or storage | Pause inputs, discard elapsed time, restore resources or offer reload. Report save failures without overwriting a good snapshot. |
| Update a damaged district | Match stable IDs, migrate compatible changes and quarantine conflicts with an explicit reset option. |
