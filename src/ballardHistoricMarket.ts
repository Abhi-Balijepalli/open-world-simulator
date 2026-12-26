import { lettering } from './lettering.ts'
import type { Front } from './ballardHistoricFront.ts'
import type { RoofBatch } from './roofBrick.ts'
import type { RoofFixture } from './roofscape.ts'

const slate = 0x303338,
  cream = 0xf3debb,
  terraCotta = 0xede0ce,
  bronze = 0xb59156,
  chestnut = 0x613125

// The 200 ft Ballard Building also turns the corner for another 100 ft.
// Projecting cream piers separate each *pair* of metal sash windows.
export function ballardBuilding(f: Front, market: boolean) {
  const { box, face, window, shop, w, sign } = f
  const n = market ? 12 : 6,
    pitch = w / n
  face(w / 2, -5, w, 25, 0.002, [1.16, 1.13, 1.09], 2, [0, 3.84, w, 4.23])
  if (market) {
    shop(0.23, 7.42, 3.24, 'PIE BIRD', 3, 0x394948, 0x6e3940)
    shop(7.53, 13.24, 3.28, 'SECRET GARDEN', 1, 0x395d53, 0x2f514c)
    shop(13.31, 21.4, 3.34, "ANNIE'S", 2, 0x386071)
    shop(21.55, 31.9, 3.37, 'HEALTH CLUB', 4, 0x333739)
    shop(32.04, 38.32, 3.38, 'BALLARD BUILDING', 7, 0x584538)
    shop(38.39, 49.73, 3.49, 'SMAL MARKET', 5, 0x334756, 0x344235)
    shop(49.89, w - 0.25, 3.59, '2200', 3, 0x4b3d36, 0x793831)
  } else
    for (let j = 0; j < 3; j++)
      shop((j * w) / 3 + 0.19, ((j + 1) * w) / 3 - 0.22, 3.67 + j * 0.67, '', j + 4, slate)
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * pitch
    for (const dx of [-1, 1]) {
      const x = u + dx * 1.018
      for (const y of [7.35, 11.48]) {
        window(x, y, 1.505, 2.92, 0.068, 1, 0x514b4a)
        box(x, y + 1.71, 1.52, 0.077, 0.098, 0.163, slate)
        box(x, y - 0.166, 1.97, 0.185, 0.012, 0.236, terraCotta)
      }
    }
    window(u, 5.04, 3.64, 1.17, 0.049, 4)
    for (const y of [7.18, 11.22, 14.73]) box(u, y, 4.23, 0.077, 0.019, 0.144, 0xb89f89)
  }
  for (let i = 0; i <= n; i++) {
    const u = i === 0 ? 0.22 : i === n ? w - 0.22 : i * pitch
    box(
      u,
      Math.min(0, f.at(u) - 0.21),
      0.786,
      15.13 - Math.min(0, f.at(u) - 0.21),
      0.01,
      0.249,
      terraCotta,
    )
    box(u, 6.87, 0.513, 7.87, 0.239, 0.334, 0xe3d1b8)
    for (let j = 0; j < 17; j++) face(u, 7.05 + j * 0.432, 0.52, 0.021, 0.346, 0x94806b)
    // Paired projecting wings and a central keystone echo the Eagles Hall capitals.
    for (const dir of [-1, 1])
      for (let j = 0; j < 3; j++)
        box(u + dir * (0.173 + 0.084 * j), 14.21 + 0.09 * j, 0.165, 0.39, 0.233, 0.391, 0xceac82)
    box(u, 14.29, 0.257, 0.42, 0.328, 0.421, terraCotta)
  }
  for (const y of [4.755, 6.414, 6.816, 15.005, 15.73])
    box(w / 2, y, w + 0.24, 0.22, 0.042, 0.391, terraCotta)
  for (let i = 0; i < n * 9; i++)
    box(((i + 0.5) * w) / (n * 9), 15.19, 0.249, 0.285, 0.143, 0.52, 0xf2e4ce)
  box(w / 2, 15.458, w + 0.82, 0.332, -0.03, 0.631, 0xf0e5d6)
  // Recessed office addition over the ornate cornice.
  window(w / 2, 16.265, w - 0.625, 2.479, 0.078, n * 3)
  box(w / 2, 18.8, w, 1.21, -0.03, 0.203, 0xb7aa94)
  box(w / 2, 19.932, w + 0.19, 0.12, -0.12, 0.267, slate)
  if (market) sign('BALLARD', w / 2, 19.36, 0.218, 5.73, 0.597, 0x584736)
}

// The cinema sits between shorter shops within one OSM row. The taller
// auditorium has an independent walkable contact above the low shop roof.
export function majesticBay(g: RoofBatch, f: Front, deck: number, fixtures: RoofFixture[]) {
  const { w, pos, box, face, quad, brick, window, sign, shop } = f
  const u = 23.85,
    half = 7.58,
    left = u - half,
    right = u + half,
    grade = f.at(u)
  const top = grade + 14.24
  const red = '#a7523c'
  const blue = 0x406dfa
  shop(0.17, 8.29, grade + 3.85, 'DOUGH JOY', 3, 0x4c3638)
  shop(8.38, left - 0.12, grade + 3.85, 'THE INK DRINKER', 1, 0x34534e)
  shop(right + 0.1, 39.48, grade + 3.79, "LIL WOODY'S", 2, 0x2e4942)
  shop(39.58, 47.86, grade + 4.16, 'ZOOMCARE', 6, 0x355e62)
  shop(47.97, 53.2, grade + 4.3, '', 4, 0x504942)
  shop(53.31, w - 0.12, grade + 4.33, 'FITNESS', 7, 0x5b4a3e, 0x893e2c)
  f.crown(deck, 0x42645e, false)
  const depth = 27.84
  const walls = [
    pos(left, deck, -0.025),
    pos(right, deck, -0.025),
    pos(right, deck, -depth),
    pos(left, deck, -depth),
  ]
  fixtures.push({ ring: walls.map(({ x, z }) => ({ x, z })), base: walls[0].y, h: top - deck })
  // The return walls and roof use the membrane material to keep their
  // silhouette at the farthest district LOD.
  quad(
    [
      [left, top, 0],
      [right, top, 0],
      [right, top, -depth],
      [left, top, -depth],
    ],
    0xe3dacb,
    4,
    [0, 0, half * 2, depth],
  )
  quad(
    [
      [right, deck, -depth],
      [left, deck, -depth],
      [left, top, -depth],
      [right, top, -depth],
    ],
    0xcd8b71,
    4,
    [0, 0, half * 2, top - deck],
  )
  for (const [a, b, c] of [
    [left, -depth, 0.432],
    [right, 0.432, -depth],
  ]) {
    quad(
      [
        [a, deck, b],
        [a, deck, c],
        [a, top, c],
        [a, top, b],
      ],
      0xd58a74,
      4,
      [0, 0, depth, top - deck],
    )
  }
  // The rendered front crosses the full-width cornice of the older shops.
  brick(u, grade - 0.8, 2 * half, top, 0.432, red)
  box(u, top - 0.18, 2 * half + 0.03, 0.188, -0.25, 0.55, cream)
  for (const a of [left, right])
    box(a, grade - 0.53, 0.085, top - grade + 0.533, 0, 0.432, 0x8c4334)
  for (let i = -7; i <= 7; i++) {
    box(u + i * 0.98, top - 0.352, 0.081, 0.324, 0.41, 0.542, cream)
    for (let k = 0; k < 11; k++)
      if (Math.abs(i) > 4 || k <= 1)
        face(u + i * 0.98, top - 1.3 - k * 1.02, 0.065, 0.072, 0.445, cream)
  }
  const width = 9.17
  box(u, grade + 0.01, width, 0.97 * 11.42, 0.432, 0.461, 0x2e211e)
  window(u, grade + 6.44, width - 0.066, 4.81, 0.484, 6, slate)
  box(u, grade + 11.35, width + 0.24, 0.63, 0.432, 0.565, cream)
  for (let i = -3; i <= 3; i++)
    box(u + i * 1.297, grade + 11.38, 0.059, 0.53, 0.56, 0.586, 0xa68b65)
  // Mahogany entrance with paired portholes, brass kickplates and a ticket booth.
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      const x = u + s * 3.015 + t * 0.623
      box(x, grade - 0.26, 1.211, 3.44, 0.465, 0.512, chestnut)
      box(x, grade + 0.034, 1.205, 0.182, 0.514, 0.533, bronze)
      const h = grade + 1.727
      for (let j = 0; j < 16; j++) {
        const p = (k: number, r: number): [number, number, number] => [
          x + r * Math.cos((Math.PI * k) / 8),
          h + r * Math.sin((Math.PI * k) / 8),
          0.551,
        ]
        quad([p(j, 0.243), p(j, 0.314), p(j + 1, 0.314), p(j + 1, 0.243)], bronze)
      }
      face(x, h - 0.17, 0.357, 0.34, 0.557, 0x282d35)
      box(x - t * 0.471, grade + 0.964, 0.046, 0.632, 0.534, 0.648, bronze)
    }
    for (const j of [0, 1]) {
      const x = u + s * (5.42 + j * 0.983)
      box(x, grade + 0.609, 0.908, 1.811, 0.413, 0.58, bronze)
      face(x, grade + 0.679, 0.803, 1.651, 0.591, 0xffce9e, 7, [
        (j + 2.17) / 8,
        0.691,
        (j + 2.82) / 8,
        0.994,
      ])
      face(x, grade + 0.706, 0.803, 0.332, 0.612, 0xf0d8a1, 6)
      sign(j ? 'SEATTLE' : 'EMERALD', x, grade + 0.88, 0.628, 0.66, 0.119, 0x433328)
      box(x, grade + 2.42, 0.932, 0.144, 0.426, 0.573, cream)
    }
  }
  box(u, grade - 0.17, 3.29, 3.64, 0.46, 1.32, chestnut)
  box(u, grade, 3.289, 0.236, 1.311, 1.345, bronze)
  window(u, grade + 1.12, 2.83, 1.763, 1.348, 3)
  box(u, grade + 0.98, 3.481, 0.14, 1.3, 1.53, bronze)
  sign('TICKETS', u, grade + 3.154, 1.335, 1.778, 0.217, 0xffedce)
  // The warm downlights read even in deep shadow under the projecting blade.
  for (let j = 0; j < 9; j++) {
    const x = u + (j - 4) * 0.74
    box(x, grade + 3.303, 0.163, 0.038, 0.953, 1.14, 0xffc880, 6)
  }
  // Two illuminated changeable-letter boards meet at the vertical neon blade.
  const lo = grade + 3.48,
    hi = grade + 8.64
  for (const s of [-1, 1]) {
    const d = 3.42,
      length = Math.hypot(4.42, 2.64),
      c = 4.42 / length,
      sn = 2.64 / length
    const point = (t: number, y: number, r: number): [number, number, number] => [
      u + s * (t * c + r * sn),
      y,
      d - t * sn + r * c,
    ]
    const normal = {
      x: f.normal.x * c + f.normal.z * sn * s,
      z: f.normal.z * c - f.normal.x * sn * s,
    }
    function board(y: number, t: number, r: number, ink: number, material = 6) {
      const a = point(0.02, y, r),
        b = point(length, y, r),
        l = point(0.02, t, r),
        m = point(length, t, r)
      quad(s === 1 ? [a, b, m, l] : [b, a, l, m], ink, material)
    }
    board(lo - 0.12, hi + 0.1, -0.013, slate, 5)
    board(lo, hi, 0, 0xfff5d9)
    for (let j = 1; j < 12; j++) {
      const y = lo + ((hi - lo) * j) / 12
      board(y, y + (j % 4 === 0 ? 0.081 : 0.018), 0.019, 0x6b6665)
    }
    for (const [i, title] of ['EMERALD CITY', 'SEATTLE AT DUSK', 'NOW SHOWING'].entries()) {
      const center = point(length * 0.6, lo + 0.86 + i * 1.72, 0.046)
      lettering(g, title, pos(...center), normal, 3.625, 0.431, 0x252025)
    }
    for (const y of [lo - 0.134, hi + 0.11]) {
      const a = point(0.02, y, 0),
        b = point(length, y, 0),
        c = point(length, y, 0)
      c[2] = 0.54
      const e: [number, number, number] = [u, y, 0.54]
      quad((s === 1) === y > lo ? [a, b, c, e] : [e, c, b, a], 0x473431, 5)
    }
  }
  box(u, lo - 0.08, 1.41, 8.48, 2.98, 3.57, 0x1f2950)
  for (let i = 0; i < 8; i++) {
    const y = grade + 11.22 - i * 1.055
    box(u, y - 0.511, 1.497, 1.006, 3.32, 3.681, 0x203567)
    for (const s of [-1, 1]) {
      box(u + s * 0.711, y - 0.443, 0.056, 0.891, 3.657, 3.706, blue, 6)
      face(u, y + s * 0.466, 1.401, 0.032, 3.715, blue, 6)
    }
    sign('MAJESTIC'[i], u, y, 3.72, i === 6 ? 0.199 : 0.821, 0.784, 0x91dcff)
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const p = pos(u + side * 0.72, grade + 11.214 - i * 0.99, 3.276)
      lettering(
        g,
        'BAY'[i],
        p,
        { x: f.normal.z * side, z: -f.normal.x * side },
        0.435,
        0.814,
        0x75bdff,
      )
    }
  }
}
