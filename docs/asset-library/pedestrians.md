# Seattle Center pedestrians

The four original procedural outfits share one street material. The cap, bob, curls and bun silhouettes use distinct coats and widths. A companion takes one of two alternate looks with different trousers and footwear. Their gait phase includes an offset so they can walk together without matching every step. Shoulder joints inherit the torso lean and twist. The leg solver and sidewalk routes are unchanged.

The near torso includes a shaped jaw, cheeks and nose, eyes or glasses, and garment details. The far torso omits fine features and bags. The existing street preset distances switch the torso at 26, 44, 63 or 92 m. All geometry is generated at startup with no extra texture requests. The faces remain stylized at portrait distance and do not animate.

## Browser check

At the second viewpoint, sampling the sidewalk at simulation time 8 s with the default graphics selection, the sum of index counts divided by three times active instance counts across visitor torsos, sleeves, legs and shoes fell from 112,392 to 86,728 triangles. The close camera looked from (-94.96, 41.52, 127.64) at (-97.19, 41.107, 128.32). Front, side and rear views were inspected for shoulder separation, stride and visible gaps.

A separate live Chromium check with ANGLE Metal at 1440 × 900 recorded 60 animation frame intervals per view. At x −121 m, z 111 m, yaw 0 and pitch −0.08 rad the interval p95 was 8.5 ms with 366 render calls in the final sample. This brief measurement includes other city rendering and does not isolate the GPU cost of pedestrians.

Run `npm test` for wardrobe, seam, mesh budget and gait checks.
