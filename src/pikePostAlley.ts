import type { Business } from './businesses.ts'
import { marketBatch, type Front } from './pikeFacade.ts'
import { display } from './pikeShops.ts'
import type { RoofBatch } from './roofBrick.ts'
import { terrainHeight, type Point } from './world.ts'

const bronze = 0x332d24,
  trim = 0x1e3f3e,
  red = 0xba3824,
  green = 0x116d63,
  pearl = 0xffecd2

// The narrow pedestrian passage and opposite shop wall leave too little
// curb clearance for a regular storefront. Guard this custom elevation
// with both the OSM tenant and the two ends of core building 4441, edge 3.
export function postAlleyFront(g: RoofBatch, ring: Point[], tenants: Business[]) {
  if (ring.length !== 6 || !tenants.some((t) => t.id === 2397497113)) return
  const a = ring[4],
    b = ring[3]
  if (Math.hypot(a.x + 95.223, a.z - 1353.385, b.x + 94.644, b.z - 1378.24) > 0.01) return
  // Small blade lettering shares the detail budget with the street furniture.
  const { wall } = marketBatch(g, [], 3)
  const f = wall(a, b)
  const { box, face, label, quad, p } = f
  const chalk = 0xe3c391
  box(0, f.w, 35.97, 42.34, 0, 0.106, chalk)
  for (const [l, r, t] of [
    [0.33, 4.92, 2],
    [5.08, 8.25, 3],
    [8.79, 12.35, 4],
    [12.64, 15.35, 1],
    [15.73, 17.63, 2],
    [17.77, 19.45, 2],
    [19.59, 22.19, 0],
    [22.36, 24.52, 2],
  ]) {
    face(l - 0.111, r + 0.111, 36.21, 41.915, 0.128, trim)
    const door = l === 5.08 || l === 17.77
    display(f, l, r, 36.32, door ? 39.43 : 41.78, 0.165, t, door)
    box(l - 0.102, l - 0.013, 36.1, 41.98, 0.091, 0.262, trim)
    box(l, r, 39.432, 39.526, 0.174, 0.25, bronze)
    if (!door) box(l, r, 36.197, 36.994, 0.13, 0.272, trim)
    else
      for (const x of [(l + r) / 2 - 0.15, (l + r) / 2 + 0.15])
        box(x - 0.019, x + 0.019, 37.42, 37.91, 0.244, 0.296, 0xc09758)
  }
  for (const u of [0.03, 8.52, 15.52, f.w - 0.015])
    box(u - 0.165, u + 0.165, 36.014, 42.54, 0.06, 0.347, chalk)
  box(0, f.w, 42.22, 42.47, 0.063, 0.438, 0x9d7450)
  // Rachel's black fascia and the neighboring entrance to the arcade.
  box(0.225, 8.309, 39.58, 40.436, 0.174, 0.318, 0x242729)
  for (const y of [39.612, 40.336]) face(0.239, 8.29, y, y + 0.048, 0.334, pearl)
  label("RACHEL'S GINGER BEER", 4.263, 39.996, 0.359, 5.62, 0.385)
  box(8.738, 15.344, 39.619, 40.64, 0.176, 0.4, trim)
  label('PUBLIC MARKET CENTER', 12.04, 40.166, 0.427, 5.022, 0.347, pearl)
  for (const x of [9.23, 10.57, 11.91, 13.25, 14.59]) {
    box(x - 0.022, x + 0.022, 39.219, 39.557, 0.214, 0.263, bronze)
    face(x - 0.102, x + 0.102, 39.037, 39.223, 0.294, 0xffba64, 6)
  }
  // Folded canvas in broad green panels with narrow contrasting stripes.
  for (let i = 0; i < 22; i++) {
    const l = 15.752 + i * 0.405
    for (const [start, end, ink] of [
      [0, 0.265, green],
      [0.265, 0.312, 0xebc486],
      [0.312, 0.367, red],
      [0.367, 0.405, 0xf8cd95],
    ]) {
      const a = l + start,
        b = l + end
      quad(p(a, 40.632, 0.792), p(b, 40.632, 0.792), p(b, 41.592, 0.333), p(a, 41.592, 0.333), ink)
      face(a, b, 40.49, 40.632, 0.792, ink)
    }
  }
  // Crossbar and illuminated blade along the queue. Both directions
  // read correctly when walking Post Alley, including from Pine Street.
  box(16.244, 16.309, 40.644, 40.714, 0.159, 1.858, trim)
  const inner = f.at(16.277, 0.89),
    outer = f.at(16.277, 1.806)
  const sign = wall(inner, outer)
  sign.box(0, sign.w, 39.496, 40.654, -0.022, 0.022, green)
  for (const blade of [sign, wall(outer, inner)]) {
    blade.face(0.025, blade.w - 0.025, 39.523, 40.59, 0.037, pearl, 6)
    for (const [i, word] of ['PIKE', 'PLACE', 'CHOWDER'].entries())
      blade.label(word, blade.w / 2, 40.379 - 0.31 * i, 0.053, 0.738, 0.147, trim)
  }
  // Cream enamel, dark lettering and red checker trim above the door.
  box(16.803, 20.497, 39.795, 40.511, 0.328, 0.811, trim)
  face(16.83, 20.463, 39.836, 40.474, 0.827, pearl, 6)
  for (const y of [39.844, 40.402])
    for (let x = 16.854; x < 20.389; x += 0.124) face(x, x + 0.062, y, y + 0.061, 0.834, red, 6)
  label('PIKE PLACE CHOWDER', 18.65, 40.154, 0.846, 3.394, 0.296, 0x11554d)
  box(17.734, 19.472, 39.409, 39.736, 0.176, 0.307, trim)
  label('1530', 18.62, 39.566, 0.316, 0.623, 0.169)
  // Small counter and a wall of brass award plates by the right window.
  box(19.68, 24.44, 37.483, 37.587, 0.167, 0.41, bronze)
  for (let i = 0; i < 8; i++) {
    const x = 19.94 + i * 0.562
    const pt = (t: number, r: number, d: number) =>
      p(x + r * Math.cos(t), 38.451 + r * Math.sin(t), d)
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6,
        b = ((j + 1) * Math.PI) / 6
      quad(
        pt(a, 0.142, 0.277),
        pt(a, 0.167, 0.264),
        pt(b, 0.167, 0.264),
        pt(b, 0.142, 0.277),
        j < 6 ? 0xffce6a : 0x6a3b12,
      )
      if (j % 2 === 0)
        quad(
          p(x, 38.451, 0.277),
          pt(a, 0.142, 0.277),
          pt(b, 0.142, 0.277),
          pt(b + Math.PI / 6, 0.142, 0.277),
          0xbc8335,
        )
    }
    label('1', x, 38.485, 0.287, 0.049, 0.119, 0xffecb5)
    face(x - 0.094, x + 0.094, 38.372, 38.401, 0.285, 0x493927)
  }
  patio(f)
  const west = { x: -100.125, z: 1356.05 },
    east = f.at(2.68, 0.31)
  arch(wall(west, east), wall(east, west))
  return { edge: 3, other: tenants.filter((t) => t.id !== 2397497113 && t.id !== 4249290890) }
}

// Leave the entrance and two-way walking lane clear. The alley slopes
// down toward Pike, so each chair foot samples the local street grade.
function patio(f: Front) {
  const { at, box, p, quad } = f
  const iron = 0x292827
  function floor(u: number, d: number) {
    const { x, z } = at(u, d)
    return terrainHeight(x, z)
  }
  const d = 1.245
  for (const [u, left, right] of [
    [20.82, 0xdd6220, 0x63ab8c],
    [22.94, 0xf19c26, 0x20a18a],
  ]) {
    const y = floor(u, d)
    box(u - 0.36, u + 0.36, y + 0.711, y + 0.764, d - 0.39, d + 0.39, 0x4a342b)
    box(u - 0.044, u + 0.044, y - 0.04, y + 0.715, d - 0.044, d + 0.044, iron)
    box(u - 0.24, u + 0.24, y - 0.035, y + 0.042, d - 0.21, d + 0.21, iron)
    for (const s of [-1, 1]) {
      const x = u + 0.638 * s
      const ink = s < 0 ? left : right
      const seat = floor(x, d) + 0.428
      box(x - 0.201, x + 0.201, seat, seat + 0.041, d - 0.206, d + 0.206, ink)
      for (const k of [-1, 1]) {
        const a = x + s * k * 0.173
        for (const b of [d - 0.18, d + 0.18]) {
          box(
            a - 0.014,
            a + 0.014,
            floor(a, b) - 0.018,
            seat + (k > 0 ? 0.439 : 0.01),
            b - 0.016,
            b + 0.016,
            ink,
          )
        }
      }
      const back = x + s * 0.173
      box(back - 0.018, back + 0.018, seat + 0.345, seat + 0.446, d - 0.187, d + 0.187, ink)
    }
  }
  const u = 22.94
  const rim = floor(u, d) + 2.21
  box(u - 0.022, u + 0.022, rim - 1.46, rim + 0.486, d - 0.022, d + 0.022, iron)
  const tip = p(u, rim + 0.452, d)
  const edge = (i: number, drop: number) => {
    const theta = (i * Math.PI) / 8
    const r = i % 2 ? 0.926 : 1.018
    return p(u + r * Math.cos(theta), rim - (i % 2) * 0.018 - drop, d + r * Math.sin(theta))
  }
  for (let i = 0; i < 16; i++) {
    const a = edge(i, 0)
    const b = edge(i + 1, 0)
    quad(b, a, tip, tip, i % 2 ? 0xf64a3f : 0xff5848)
    quad(a, b, tip, tip, i % 2 ? 0xb52420 : 0xd53324)
    quad(a, b, edge(i + 1, 0.055), edge(i, 0.055), 0xd32922)
  }
}

function arch(f: Front, reverse: Front) {
  const { box, w, face } = f
  box(0.01, w - 0.01, 42.715, 42.781, -0.055, 0.029, bronze)
  box(0.72, w - 0.72, 42.621, 43.324, -0.087, 0.082, green)
  box(1.14, w - 1.14, 43.323, 43.91, -0.087, 0.082, green)
  for (const [l, r, y] of [
    [0.72, w - 0.72, 42.657],
    [1.14, w - 1.14, 43.801],
  ])
    face(l, r, y, y + 0.034, 0.097, pearl)
  for (const side of [f, reverse]) {
    side.label('POST', w / 2, 43.555, 0.105, 1.82, 0.369)
    side.label('ALLEY', w / 2, 42.994, 0.105, 2.23, 0.412)
  }
  for (let x = 0.14; x < w - 0.1; x += 0.26) {
    face(x + 0.013, x + 0.034, 42.566, 42.732, 0.033, bronze)
    face(x, x + 0.048, 42.5, 42.566, 0.032, 0xffd592, 6)
  }
}
