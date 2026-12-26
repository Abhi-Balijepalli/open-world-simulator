# Seattle from the street to the stadiums

[Run the local game](../../README.md#run-locally), press **M** and choose **Start from → Pike Place Market → Go there**. Turn down the brick street toward the clock. To get to the other side of the block, search **Pike Place Chowder** and select **Fly here**. Press **Y** to look around without the instruments.

## Same camera, two builds

These are gameplay captures in Chromium on WebGPU with Ultra enabled. Each pair uses the same position and heading, or the same map viewport. Traffic and pedestrians move independently.

| Before | After |
| --- | --- |
| ![Generic façades at the end of Pike Street](city-tour/market-before.jpg) | ![Pike Place Market clock, arcade and Farmers Market sign](city-tour/market.jpg) |
| ![Bare brick side wall in Post Alley](city-tour/alley-before.jpg) | ![Chowder counter, striped awning and overhead Post Alley sign](city-tour/alley.jpg) |
| ![Windowless stadium blocks in SoDo](city-tour/lumen-before.jpg) | ![Lumen Field with the two roof arches and the ballpark beyond](city-tour/lumen.jpg) |
| ![Brick wall with generic shops on Ballard Avenue](city-tour/hotel-before.jpg) | ![Hotel Ballard and Stoneburner with balconies over the pavement](city-tour/hotel.jpg) |
| ![Pier 59 before the waterfront changes](city-tour/pier-before.jpg) | ![Pier 59 entrance and people crossing the new plaza](city-tour/pier.jpg) |
| ![Street lookup and flat city overview](city-tour/map-before.jpg) | ![Raised city map, scale and searchable business directory](city-tour/map.jpg) |

## Find a business

Open **M → Businesses**. Search **KAVU** for Ballard Avenue or **Starbucks** to compare branches by street and distance. Select a result, then **Track** to keep flying or **Fly here** to approach it. **Overview** clears the selection. Use **Start from → First Starbucks** for the 1912 Pike Place storefront.

| Post Alley | Stadium District |
| --- | --- |
| ![Shop labels around the selected Pike Place Chowder pin](city-tour/post-alley-map.jpg) | ![Lumen Field and T-Mobile Park with field diagrams and nearby shops](city-tour/lumen-map.jpg) |

The [directory](../../data/SOURCES.md#building-context-and-storefronts) has 2,733 mapped businesses. Of those, 2,213 match a single building. A shop needs a suitable street-facing window bay for a sign. Some entries appear only on the map. The data is a snapshot and can include businesses that have moved.

## Places to land

| [First Starbucks](pike-place.md) | [Aquarium entrance](aquarium.md) |
| --- | --- |
| ![1912 Pike Place and the brick street](city-tour/coffee.jpg) | ![Ocean Pavilion marquee and waterfront plaza](city-tour/pavilion.jpg) |
| **[T-Mobile Park](stadium-district.md)** | **[Broad Street](architecture.md)** |
| ![Baseball field under the open stadium roof](city-tour/ballpark.jpg) | ![Stone aggregate, worn paint, utility cover and repaired asphalt](city-tour/pavement.jpg) |

Both stadiums have landing surfaces. The structures are static and the ballpark roof stays open. The [Ballard](ballard-historic.md) and [Market](pike-place.md) façades follow their buildings through damage and repair. Most wall colors, shop layouts, window lighting and pavement wear are estimates. The visual references include [SDOT photographs](https://www.flickr.com/photos/sdot_photos/albums/72157687161757993/), the [Ballard Avenue corridor survey](https://www.seattle.gov/documents/Departments/Neighborhoods/HistoricPreservation/HistoricDistricts/BallardAvenue/2023/BLD070623SDOTPP.pdf#page=21) and [Pike Place Chowder’s storefront](https://www.pikeplacechowder.com/pikeplacemarketlocation).

## Weather and performance

Press **T** to cycle through Puget Sound sunset, Marine mist and Aurora dusk. The last is a stylized night sky. The game saves the setting on this device.

| Marine mist at Seattle Center | Aurora dusk from Kerry Park |
| --- | --- |
| ![Mist around the Needle and downtown towers](city-tour/marine-mist.jpg) | ![Green and violet aurora above the Seattle skyline](city-tour/aurora.jpg) |

The [browser checks](../realism.md) used Chromium 145 on an Apple M5 Pro. The Realistic preset rendered at 1440 × 900. The test sampled 1.1 seconds per view with the pilot hidden. These measurements describe short scenes. Flight, loading, combat and display resolution can all change frame rates.

| Renderer | Views | Median FPS | Lowest view average |
| --- | ---: | ---: | ---: |
| WebGPU | 35 | 120.0 | 86.4 |
| WebGL 2 | 35 | 110.4 | 51.3 |

In a separate Ultra pass at 1920 × 1290, 32-frame samples averaged 52.6 FPS in Post Alley, 72.5 at the Aquarium entrance and 120.0 at the Market approach. Press **K** to inspect frame times, foot and tire contact, and particle bounces during play.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and [OpenMapTiles](https://openmaptiles.org/), with City of Seattle streets, USGS elevation and USDA NAIP imagery. See [sources and licenses](../../data/SOURCES.md).
