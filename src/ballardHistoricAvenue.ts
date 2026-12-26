import { lettering } from './lettering.ts'
import type { Front } from './ballardHistoricFront.ts'
import type { RoofBatch } from './roofBrick.ts'
import type { RoofFixture } from './roofscape.ts'

const iron = 0x29282b,
  oak = 0x805135,
  ivory = 0xffe2ac

// A hanging sign has two readable faces. The setback allows for the
// depth of the perpendicular lettering even at the edge of the sidewalk.
function blade(g: RoofBatch, f: Front, u: number, y: number, ink: number, lines: string[]) {
  const { box, pos, normal } = f
  box(u, y + 0.558, 0.063, 0.07, 0, 1.637, iron)
  for (const d of [0.32, 1.43]) box(u, y + 0.344, 0.051, 0.24, d - 0.022, d + 0.022, iron)
  box(u, y - 0.337, 0.116, 0.712, 0.193, 1.588, ink)
  for (const h of [y - 0.294, y + 0.329]) box(u, h, 0.134, 0.027, 0.25, 1.543, 0xdab16d)
  for (const s of [-1, 1])
    for (const [i, txt] of lines.entries()) {
      const p = pos(u + s * 0.077, y + 0.25 * ((lines.length - 1) * 0.5 - i), 0.89)
      lettering(
        g,
        txt,
        p,
        { x: s * normal.z, z: -s * normal.x },
        Math.min(1.23, 0.164 * txt.length),
        0.189,
        ivory,
      )
    }
}

export function hotelBallard(g: RoofBatch, f: Front, deck: number, fixtures: RoofFixture[]) {
  const { w, box, window, quad, face, sign, pos } = f
  const pitch = w / 8
  for (let j = 0; j < 8; j++) {
    const u = pitch * (j + 0.5)
    const bay = j === 0 || j === 3 || j === 4 || j === 7
    const d = bay ? 0.599 : 0.082
    if (bay) box(u, 4.43, pitch - 0.035, deck - 4.48, -0.014, 0.547, 0xe2c296)
    box(u, deck - 0.29, pitch + 0.042, 0.228, -0.1, d + 0.723, 0x755137)
    box(u, deck - 0.097, pitch + 0.076, 0.108, -0.1, d + 0.812, 0x483631)
    for (let k = 0; k < 3; k++) {
      const y = 4.915 + k * 3.66
      window(u, y, 2.325, 2.617, d, 2, iron)
      box(u, y + 1.483, 2.326, 0.052, d + 0.034, d + 0.143, iron)
      if (bay) {
        for (const dx of [-0.62, 0.62]) box(u + dx, y - 0.653, 1.176, 0.46, 0.524, 0.579, 0xd6b68e)
        continue
      }
      // Bowed wrought iron balconies. Connect the top and bottom rails
      // along the same arc as the spindles. Gaps reveal occupied rooms.
      const at = (i: number) => {
        const t = i / 14
        return { u: u + 2.537 * (t - 0.5), d: 0.361 + 0.524 * Math.sin(t * Math.PI) }
      }
      for (let i = 0; i <= 14; i++) {
        const a = at(i)
        box(a.u, y - 0.11, 0.034, 1.172, a.d - 0.016, a.d + 0.016, iron)
        if (i % 2 === 0) box(a.u, y + 0.559, 0.059, 0.144, a.d - 0.029, a.d + 0.029, iron)
        if (i === 14) continue
        const b = at(i + 1)
        for (const off of [-0.116, 0.011, 0.811, 1.006]) {
          const lo = y + off,
            hi = lo + (off < 0 ? 0.101 : 0.047)
          quad(
            [
              [a.u, lo, a.d],
              [b.u, lo, b.d],
              [b.u, hi, b.d],
              [a.u, hi, a.d],
            ],
            iron,
          )
          quad(
            [
              [a.u, hi, a.d],
              [b.u, hi, b.d],
              [b.u, hi, b.d - 0.042],
              [a.u, hi, a.d - 0.042],
            ],
            iron,
          )
        }
        box(a.u, y - 0.102, 0.053, 0.065, 0.017, a.d, iron)
      }
    }
  }
  // Rusticated podium with a scalloped black and gold arrival canopy.
  const mid = pitch * 0.5,
    grade = f.at(mid)
  for (let j = 0; j < 9; j++) {
    const u = j === 0 ? 0.21 : j === 8 ? w - 0.21 : j * pitch
    box(u, grade - 0.74, 0.42, 5.192 - grade, 0, 0.21, 0xd2ad83)
    for (let k = 0; k < 10; k++) face(u, grade + k * 0.5, 0.425, 0.022, 0.229, 0x71533f)
    if (j < 2) {
      box(u, grade + 1.805, 0.166, 0.37, 0.257, 0.477, 0xffdda0, 6)
      for (const y of [1.743, 2.169]) box(u, grade + y, 0.214, 0.061, 0.152, 0.516, iron)
    }
  }
  f.display(0.458, pitch - 0.252, grade, 3.634, 7, 0x4b352b)
  box(mid, grade - 0.12, 2.43, 2.673, 0.133, 0.255, 0x543428)
  for (let i = 0; i < 4; i++) {
    const u = mid + (i - 1.5) * 0.448
    for (let j = 0; j < 3; j++) face(u, grade + 1.123 + j * 0.442, 0.384, 0.412, 0.267, 0xf8b264, 6)
  }
  box(mid, 2.805, 3.826, 0.984, 0.018, 1.838, 0x222733)
  for (const y of [2.811, 3.722]) {
    box(mid, y, 3.85, 0.062, 0.028, 1.865, 0xb09457)
    for (let j = 0; j < 11; j++) {
      const u = mid + (j - 5) * 0.346
      face(u, y - 0.061, 0.162, 0.105, 1.874, 0xe0b66e)
    }
  }
  sign('Hotel Ballard', mid, 3.285, 1.872, 2.925, 0.409, 0xf4c986)
  sign('5216', 0.234, grade + 1.55, 0.254, 0.31, 0.12)
  for (let i = 1; i < 8; i++) {
    const u = (i + 0.5) * pitch
    f.display(
      i * pitch + 0.21,
      (i + 1) * pitch - 0.21,
      f.at(u),
      3.411,
      [0, 2, 0, 3, 3, 4, 0, 2][i],
      iron,
      i === 4,
    )
    const shade = 3.53 + (i > 3 ? -0.08 : 0.135)
    box(u, shade, pitch, 0.192, 0, 1.42, iron)
    for (let j = 0; j < 5; j++)
      box(u + (j - 2) * 0.685, shade - 0.069, 0.061, 0.132, 0.039, 1.432, iron)
  }
  blade(g, f, pitch + 0.026, 2.94, 0x54342a, ['STONEBURNER'])
  sign('STONEBURNER', 4 * pitch, 3.994, 0.242, 5.64, 0.415)
  // Raised event space on the far side of the roof and a terrace in front.
  const a = 4.71,
    b = w - 4.71,
    lo = deck,
    hi = deck + 3.145,
    depth = -8.865,
    rear = -24.96
  const plan = [pos(a, lo, depth), pos(b, lo, depth), pos(b, lo, rear), pos(a, lo, rear)]
  fixtures.push({ base: plan[0].y, h: hi - lo, ring: plan.map(({ x, z }) => ({ x, z })) })
  box((a + b) / 2, lo, b - a, hi - lo - 0.023, rear, depth, 0xc3ab8d)
  window((a + b) / 2, lo + 0.103, b - a - 0.34, 2.616, depth + 0.091, 11)
  quad(
    [
      [a, hi, depth],
      [b, hi, depth],
      [b, hi, rear],
      [a, hi, rear],
    ],
    0xe4d2b2,
    4,
    [0, 0, b - a, depth - rear],
  )
  box(w / 2, deck, w - 0.39, 0.768, -0.366, -0.059, 0xe0c9a2)
  fixtures.push({
    base: plan[0].y,
    h: 0.768,
    ring: [
      pos(0.2, lo, -0.059),
      pos(w - 0.2, lo, -0.059),
      pos(w - 0.2, lo, -0.366),
      pos(0.2, lo, -0.366),
    ],
  })
}

export function ballardInn(g: RoofBatch, f: Front, h: number, front: boolean) {
  const { box, w, sign } = f
  f.crown(h, 0x4c3c32)
  const n = front ? 3 : 9
  for (let i = 0; i < n; i++) f.doubleHung(((i + 0.5) * w) / n, 4.961, 1.319, 2.307)
  const count = front ? 1 : 4
  for (let j = 0; j < count; j++)
    f.display(
      (j * w) / count + 0.122,
      ((j + 1) * w) / count - 0.122,
      f.at(((j + 0.5) * w) / count),
      3.599,
      7,
      0xd7cbbb,
      front,
    )
  box(w / 2, 3.688, w, 0.158, -0.05, 0.323, 0x564033)
  if (front) {
    blade(g, f, 1.784, 3.01, 0x472a25, ['BALLARD', 'INN'])
    sign('5300', w / 2, 3.314, 0.259, 1.169, 0.248, 0x332c28)
    for (const s of [-1, 1]) {
      box(w / 2 + s * 2.185, 1.949, 0.149, 0.242, 0.223, 0.361, 0xffc473, 6)
      box(w / 2 + s * 2.185, 2.176, 0.188, 0.067, 0.112, 0.378, iron)
    }
  }
}

export function tractor(g: RoofBatch, f: Front, h: number) {
  const { box, w, shop, sign, face } = f
  f.crown(h, iron)
  const ends = [0, 13.825, 24.536, w]
  for (let i = 0; i < 3; i++) {
    const a = ends[i],
      b = ends[i + 1]
    for (const at of [0.13, 0.33, 0.669, 0.87])
      f.doubleHung(a + (b - a) * at, h - 3.768, 1.247, 2.246, true)
  }
  for (const y of [4.651, 4.823, h - 0.89]) box(w / 2, y, w, 0.141, -0.069, 0.296, 0x57392c)
  shop(0.181, 13.633, 3.586, 'BALLARD PIZZA', 2, 0x653e35, 0x66211c)
  shop(13.923, 24.298, 3.749, 'THE BARN OWL', 1, 0x503d3b)
  shop(24.676, 35.451, 3.952, 'tractor', 3, 0x393333, 0xe5d1aa)
  shop(35.603, w - 0.165, 3.953, '5215', 5, 0x4b3431)
  blade(g, f, 35.687, 3.275, 0x18263b, ['DEEP SEA', 'FISHERMEN'])
  // Framed handbills in the two poster cases beside the club entrance.
  for (const offset of [26.227, 33.9]) {
    box(offset, 0.989, 1.776, 1.139, 0.092, 0.151, iron)
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 2; j++) {
        const u = offset + (i - 2) * 0.322,
          y = 1.036 + j * 0.522
        face(u, y, 0.301, 0.49, 0.162, [0x9f4939, 0xf9dc99, 0xc2d6cc, 0x5591a3][(i + j) % 4])
        for (let k = 0; k < 5; k++) face(u, y + 0.158 + k * 0.058, 0.244, 0.018, 0.17, 0x322525)
      }
  }
  sign('est. 1994', 25.85, 3.671, 1.585, 1.117, 0.19, 0x292729)
}

export function portland(f: Front, h: number, edge: number) {
  const { w, box, shop, doubleHung } = f
  f.crown(h, 0x753c2d)
  const n = edge === 11 ? 5 : 4
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) * w) / n
    for (const dx of [-0.72, 0.72]) doubleHung(u + dx, 5.523, 1.101, 2.006, true)
    for (let j = -4; j <= 4; j++) box(u + j * 0.298, 5.206, 0.186, 0.127, -0.044, 0.177, 0xa44d38)
  }
  if (edge === 11) {
    shop(0.19, 6.546, 3.79, 'MIRO TEA', 3, 0x466558)
    shop(6.784, 13.639, 3.813, '', 0, 0x5f443b)
    shop(13.925, w - 0.232, 3.843, 'CAFFE UMBRIA', 4, 0x3f3832, 0x4a3431)
    for (let i = 0; i < 4; i++) {
      const u = 0.177 + (i * (w - 0.354)) / 3
      box(u, -1.417, 0.29, 6.236, 0.046, 0.243, 0xc59573)
      box(u, 4.607, 0.563, 0.272, 0.046, 0.287, 0xd3b190)
    }
  } else {
    shop(0.304, 13.259, 3.567, '', 4, 0x554338)
    shop(13.583, 25.945, 3.784, '', 1, 0x444441)
    shop(26.16, w - 0.277, 3.897, 'VAIN', 7, 0x343636)
  }
  box(w / 2, 4.874, w, 0.124, -0.059, 0.226, 0xc69a78)
}

export function avenueShops(g: RoofBatch, f: Front, h: number, edge: number) {
  const { w, box, sign, face, shop } = f
  const paint = edge === 17 ? 0x613b2c : edge === 9 ? iron : 0x994e38
  f.crown(h, paint)
  const count = Math.max(1, Math.round(w / 3.42))
  for (let i = 0; i < count; i++) {
    const u = ((i + 0.5) * w) / count
    f.doubleHung(u, 5.736, 1.656, 2.156, edge === 17 || edge === 9)
  }
  box(w / 2, 5.02, w, 0.179, -0.041, 0.275, paint)
  if (edge === 17) {
    shop(0.264, 12.827, 4.057, 'THE BALLARD CUT', 3, 0x303438, 0x2f3238)
    shop(13.021, 22.1, 4.048, '', 5, 0x324c48)
    shop(22.194, 32.04, 3.994, 'LUCKY DRY GOODS', 1, 0x265c64)
    shop(32.38, 41.196, 3.891, '', 5, 0x353839, 0x4c4144)
    const center = w - 5.82
    shop(w - 11.24, w - 0.381, 3.869, '', 3, 0x5e3d30)
    box(center, 3.775, 10.821, 0.886, 0.061, 0.285, oak)
    for (let i = 0; i < 6; i++) face(center, 3.814 + i * 0.149, 10.767, 0.013, 0.291, 0x442e24)
    sign('SALT & STRAW', center, 4.238, 0.302, 4.782, 0.385, 0xffdda8)
    blade(g, f, w - 10.951, 3.234, 0x6e4433, ['SALT & STRAW'])
  } else if (edge === 9) {
    shop(0.26, w - 0.29, 3.783, 'MATADOR', 3, 0x2d302c, iron)
    blade(g, f, 1.022, 2.892, 0x2b2321, ['MATADOR'])
  } else if (edge === 1) {
    shop(0.273, 12.74, 4.162, '', 2, 0x4b4b49)
    shop(13, 21.541, 4.163, 'JUST POKE', 3, 0x456556)
    shop(21.712, w - 0.271, 4.24, 'THE BALLARD CUT', 4, iron, 0x2f3238)
  } else if (edge === 5) {
    shop(0.195, 9.227, 4.517, 'OPTICAL', 7, 0x405e69)
    shop(9.529, 22.277, 4.498, 'SONIC BOOM RECORDS', 1, 0x383a3a)
    // LP sleeves behind the left and right display windows.
    for (const left of [10.023, 17.57])
      for (let row = 0; row < 2; row++)
        for (let i = 0; i < 10; i++) {
          const u = left + i * 0.417,
            y = 2.06 + 0.457 * row
          face(
            u,
            y,
            0.385,
            0.389,
            0.108,
            [0x55778b, 0xa5473b, 0x9c8455, 0x504361, 0xcac5b9, 0x393333, 0x97968c][
              (row * 4 + i) % 7
            ],
          )
          face(u, y + 0.217, 0.245, 0.022, 0.118, 0xddd9ba)
          face(u, y + 0.273, 0.181, 0.022, 0.118, 0xddd9ba)
        }
    shop(22.629, 30.682, 4.232, 'CURATED', 5, 0x634539)
    shop(31.027, w - 0.273, 4.271, 'SECRET SAVORY', 2, 0x5c392d, 0x74534a)
  } else if (edge === 6) {
    shop(0.232, 13.139, 3.511, '', 5, 0x2c474a)
    shop(13.364, 28.129, 3.943, "VERA'S", 2, 0x70483b, 0x703837)
    shop(28.393, w - 0.267, 4.556, 'OPTICAL', 7, 0x405e69)
  } else {
    shop(0.232, 12.726, 3.75, 'MATADOR', 3, iron)
    shop(13.018, w - 0.247, 3.943, '', 4, 0x604134)
  }
}
