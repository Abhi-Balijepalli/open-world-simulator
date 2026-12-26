# Slate Apartments & Lofts

The [property's address](https://slateliving.com/faqs/) is 3040 17th Ave W in Seattle’s Interbay neighborhood. The building appears in the street scene without a map marker. From 17th, look east toward the corner entrance south of W Dravus Street. The alley runs along the north side of the lobby.

The model follows the 19 corners and 21.4 m height in `data/north-buildings.json` row 12560. [The map source notes](../../data/SOURCES.md) describe the northern layer. The outline turns back around the interior court and extends uphill to 16th Ave W. The apartment bays share one floor grid, with different numbers of exposed rows on the uphill and downhill streets. The neighboring parcel on 17th stays separate.

[Unico's development case study](https://unicoprop.com/wp-content/uploads/2018/02/CaseStudy_Development_Slate.pdf) informed the red lap siding, white and graphite panels, buff stone base, paired aluminum windows and round lobby sign. [Page 3 of Seattle's design review for 3046 17th Ave W](https://www.seattle.gov/dpd/AppDocs/GroupMeetings/DRProposal3020381AgendaID5525.pdf#page=3) shows the entrance, canopy, alley planting and courtyard from the street. The model uses original geometry and the game's existing room and glazing materials. No reference photographs ship with the game.

The letters use the game's shared typeface. Bay spacing, signs, finish colors, light fixtures, planting, roof equipment and room layouts are visual approximations. The lobby and retail glass give views into simulated rooms. Building collision follows the exterior outline. The canopy lights clear the sloped ground by over 2.4 m, and planters stay within 0.44 m of the wall.

Run `node --experimental-strip-types --test tests/slate-apartments.test.mjs` to check the damage span, roof winding and area, downhill foundation, long-distance wall layer, lobby glazing and pedestrian clearance.
