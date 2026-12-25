# Interbay freight yard

The **Balmer Yard** flight start looks north between Magnolia Bridge and
West Dravus Street. The existing sports grounds are on the east side.
The [model](../../src/balmerYard.ts) uses the same north-up coordinates as
the [Interbay sports complex](interbay.md).

The track corridors, transfer sheds, truck aprons and parking aisles follow
a [USDA NAIP aerial served by USGS](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=-122.391966667,47.631741007,-122.372633333,47.651525180&bboxSR=4326&size=1450,2200&imageSR=4326&format=jpg&compressionQuality=92&adjustAspectRatio=false&f=image).
The 1450 × 2200 image starts at nominal east −3200 m and south −3450 m
in the local terrain grid, at one nominal meter per pixel. [Yard photographs](https://commons.wikimedia.org/wiki/Category:Balmer_Yard)
guided the hopper colors, double stacks and locomotive profiles.
The game generates its own painted geometry, ground texture and ballast.

Fifteen representative track centerlines fan across the yard. The freight
cuts and trailers are stationary. The yard stops at the mapped crossings.
The two roads are still at grade and there is no through freight service.
The static model uses five draws up close and hides fine details with distance.
Car and trailer bodies have solid contact volumes. The parking rows add
148 cars to the shared city fleet. Their positions are illustrative.

Run `node --test tests/balmer-yard.test.mjs` for rail alignment, contact,
building clearance, vehicle spacing and draw budgets.
