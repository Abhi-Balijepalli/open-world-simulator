# Interbay sports grounds

Choose **Interbay** from the M menu and look left of 15th Avenue W. Follow the fairways north past the driving range to the soccer field and two ball diamonds. The [Interbay Golf Center](https://www.seattlegolf.com/interbay/) describes the nine-hole course and covered range. [Seattle Pacific Athletics](https://spufalcons.com/sports/2023/4/4/interbay-soccer-stadium.aspx) documents the soccer stadium, turf and lighting.

## Position and construction

The hand-drawn shapes in [interbay.ts](../../src/interbay.ts) follow a [USDA NAIP aerial view via USGS](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage?bbox=-122.382633333,47.639384892,-122.374633333,47.651974820&bboxSR=4326&size=1200,2800&imageSR=4326&format=jpg&compressionQuality=92&adjustAspectRatio=false&f=image). Pixel coordinates in the 1200 × 2800 north-up reference start at nominal east −2500 m and south −3500 m from Seattle Center. Each pixel spans 0.5 nominal meters before the game's map scale and 30° rotation. The game generates the artwork locally and ships no additional aerial photo.

[interbaySports.ts](../../src/interbaySports.ts) replaces three generic building exteriors in the existing district batch. The five long edges of north outline 12525 describe the arc of the range. The [golf center](https://www.seattlegolf.com/interbay/) lists 80 covered stalls with tracking monitors and the [Interbay Golf Club](https://www.interbaygolf.club/about-us/) describes two decks. Each deck has 40 mats, dividers, overhead lights and screens under the red roof visible from above.

The recessed entry on outline 12549 anchors the bleachers. [SPU's sideline photo](https://spufalcons.com/images/2023/4/4/5L0A9233.jpg) informed the teal gabled press box, burgundy panels and aluminum terraces. The [view along the benches](https://spufalcons.com/images/2023/4/4/5L0A8826_lF68J.jpg) informed the aisles and rails. The small separate building to the west on outline 12548 is modeled as a kiosk.

One translucent mesh follows the north elevation grid at 10 m intervals, retaining its triangle diagonals and the grass texture underneath. The flags, range supports, light poles, goals, diamond backstops and dugouts share an instanced mesh. A third mesh draws the nets using a repeating, locally generated grid. These three meshes disappear at the coarse terrain transition.

## Limits

Green and bunker outlines, paths, mowing patterns, pole heights, signs, finishes and individual building components are estimates. The model widens field markings for visibility from the air. The buildings retain their original solid collision volumes and damage IDs, so the open bays and stepped seating are visual details. Players can land on the normal terrain. The fittings have no collision or sports interactions.
