# Interbay sports grounds

Choose **Interbay** from the M menu and look left of 15th Avenue W. Follow the fairways north past the driving range to the soccer field and two ball diamonds. The [Interbay Golf Center](https://www.seattlegolf.com/interbay/) describes the nine-hole course and covered range. [Seattle Pacific Athletics](https://spufalcons.com/sports/2023/4/4/interbay-soccer-stadium.aspx) documents the soccer stadium, turf and lighting.

## Position and construction

The hand-drawn shapes in [interbay.ts](../../src/interbay.ts) follow a [USDA NAIP aerial view via USGS](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=-122.382633333,47.639384892,-122.374633333,47.651974820&bboxSR=4326&size=1200,2800&imageSR=4326&format=jpg&compressionQuality=92&adjustAspectRatio=false&f=image). Pixel coordinates in the 1200 × 2800 north-up reference start at nominal east −2500 m and south −3500 m from Seattle Center. Each pixel spans 0.5 nominal meters before the game's map scale and 30° rotation. The game generates the artwork locally and ships no additional aerial photo.

One translucent mesh follows the north elevation grid at 10 m intervals, retaining its triangle diagonals and the grass texture underneath. A second mesh draws the flags, range supports and cables, light poles and goal frames as instances. Both disappear at the coarse terrain transition.

## Limits

Green and bunker outlines, cart paths, mowing patterns, pole heights and flag positions are estimates. The model widens field markings for visibility from the air. It retains the existing building shells and omits net fabric and individual stalls. Floodlight faces are decorative. Players can land on the normal terrain. The fittings have no collision or sports interactions.
