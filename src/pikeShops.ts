import type { Front } from './pikeFacade.ts'
import { random, terrainHeight } from './world.ts'
import { glassTile } from './storefrontAtlas.ts'

const pine = 0x284c44,
  mint = 0x729b87,
  ivory = 0xe6dbbf,
  iron = 0x282826,
  lamp = 0xffd48c

// Nearby displays use the shared storefront atlas. Keep mullions on
// separate planes so mullion depth and the window-light pass agree.
export function display(
  f: Front,
  l: number,
  r: number,
  lo: number,
  hi: number,
  z: number,
  tile: number,
  door = false,
) {
  const [x, y, w, h] = glassTile(tile, door)
  f.face(l, r, lo, hi, z, 0xffecd0, 7, [
    (x + 5) / 2048,
    1 - (y + h - 3) / 1024,
    (x + w - 5) / 2048,
    1 - (y + 4) / 1024,
  ])
  f.face(l, r, hi - 0.86, hi - 0.79, z + 0.076, ivory)
  // The entrance atlas already has a dividing stile and pull handles.
  const parts = door ? 1 : Math.round((r - l) / 0.88)
  for (let i = 1; i < parts; i++) {
    const u = l + ((r - l) * i) / parts
    f.face(u - 0.025, u + 0.025, lo, hi, z + 0.071, mint)
  }
}

// Hanging flower boxes run over both the open arcades and the Pike Street
// canopy. Each cluster has a trailing leaf and a two-tone crown.
export function planters(f: Front, l: number, r: number, y: number, z: number) {
  const { face, p, quad } = f
  const next = random(Math.round(319 * f.w + 53 * l))
  f.box(l, r, y, y + 0.176, z - 0.27, z, 0x486255)
  face(l, r, y + 0.12, y + 0.168, z + 0.012, mint)
  const count = Math.ceil((r - l) / 0.299)
  for (let i = 0; i < count; i++) {
    const x = l + ((r - l) * (i + 0.5)) / count
    const h = 0.19 + next() * 0.21,
      drop = next() > 0.7 ? 0.07 + next() * 0.29 : 0.02
    const d = z + next() * 0.132
    const green = [0x73933f, 0x3a6732, 0x628539, 0x426b2e]
    const leaf = () => green[Math.floor(next() * green.length)]
    // Two folded groups above and below the lip give the foliage volume
    // from a pilot's eye level and break up the silhouette from below.
    const a = p(x - 0.18, y + 0.183, d + 0.038),
      b = p(x + 0.15, y + 0.163, d + 0.047)
    const c = p(x + 0.043, y + h, d - 0.117)
    quad(a, b, p(x + 0.149, y + h + 0.074, d - 0.023), c, leaf())
    quad(a, c, p(x - 0.018, y + h + 0.093, d - 0.202), p(x - 0.17, y + 0.243, d - 0.227), leaf())
    quad(p(x - 0.082, y - drop, d + 0.062), p(x + 0.094, y + 0.102, d + 0.012), b, a, leaf())
    if (next() < 0.14) continue
    const flower = [0xf76e37, 0xf6bb1d, 0xf9cab9, 0xc72b39, 0xde286d][Math.floor(next() * 5)]
    const k = y + h + 0.022
    quad(
      p(x - 0.105, k, d + 0.037),
      p(x - 0.021, k - 0.091, d + 0.054),
      p(x + 0.095, k - 0.008, d + 0.04),
      p(x + 0.01, k + 0.078, d - 0.046),
      flower,
    )
    quad(
      p(x - 0.105, k, d + 0.037),
      p(x + 0.01, k + 0.078, d - 0.046),
      p(x + 0.051, k + 0.091, d - 0.147),
      p(x - 0.069, k + 0.031, d - 0.16),
      ivory,
    )
  }
}

function produce(f: Front, l: number, r: number, y: number, d: number) {
  const { p, face, box, quad } = f
  const count = Math.floor((r - l) / 0.72)
  box(l, r, y + 0.27, y + 0.87, d, d + 0.76, 0x855839)
  for (const t of [0.33, 0.51, 0.72]) face(l, r, y + t, y + t + 0.033, d + 0.776, 0x432d23)
  for (let i = 0; i < count; i++) {
    const a = l + ((r - l) * i) / count,
      b = l + ((r - l) * (i + 1)) / count
    const fruit = [0xd6442c, 0xf0ad34, 0x99ba4c, 0xce4327, 0xd4934d][i % 5]
    const row = (x: number, z: number) => p(x, y + 0.955 + 0.22 * z, d + 0.73 - z * 0.61)
    quad(row(a + 0.02, 0), row(b - 0.02, 0), row(b - 0.02, 1), row(a + 0.02, 1), fruit)
    quad(p(a, y + 0.86, d + 0.76), p(b, y + 0.86, d + 0.76), row(b, 0), row(a, 0), 0xc6965f)
    for (let k = 0; k < 3; k++) {
      const u = a + ((b - a) * (k + 0.5)) / 3
      quad(
        row(u - 0.1, 0.26),
        row(u + 0.104, 0.26),
        p(u + 0.065, y + 1.189, d + 0.43),
        p(u - 0.068, y + 1.216, d + 0.41),
        fruit,
      )
    }
    face(a + 0.21, b - 0.21, y + 0.88, y + 0.979, d + 0.792, 0xffe5aa)
  }
}

export function arcades(
  f: Front,
  y: number,
  offset: number,
  count: number,
  signs?: Record<number, string>,
) {
  const { w, box, at, face } = f
  const n = w / count
  for (let i = 0; i < count; i++) {
    const l = n * i,
      r = l + n,
      x = l + n * 0.5
    const q = at(x, offset + 0.08)
    const base = terrainHeight(q.x, q.z)
    const low = Math.min(base, y - 2.7)
    const cap = Math.min(y - 0.28, low + 4.02)
    face(l, r, low - 1.57, y, offset + 0.02, pine)
    face(l + 0.12, r - 0.12, low - 0.24, cap + 0.1, offset + 0.072, iron)
    display(f, l + 0.19, r - 0.19, low - 0.12, cap, offset + 0.107, [0, 2, 5, 7, 3, 1][i % 6])
    box(l, l + 0.17, low - 0.65, y, offset + 0.03, offset + 0.27, pine)
    box(l + 0.01, l + 0.23, cap - 0.24, cap + 0.05, offset + 0.08, offset + 0.33, mint)
    if (cap < y - 0.8) {
      face(l + 0.11, r - 0.11, cap + 0.26, y - 0.18, offset + 0.11, 0x8d9988)
      const high = y - cap > 0.97 ? y - 0.76 : cap + 0.26
      if (high > cap + 0.28)
        face(l + 0.17, r - 0.14, cap + 0.27, high, offset + 0.135, 0x638185, 0, [
          0.14 + (i % 4) * 2,
          0.89,
          1.58 + (i % 4) * 2,
          3.13,
        ])
      for (let k = 1; k < 6; k++) {
        const a = l + (n * k) / 6
        face(a - 0.025, a + 0.025, cap + 0.2, y - 0.11, offset + 0.15, ivory)
      }
      face(l, r, high - 0.03, high + 0.04, offset + 0.158, ivory)
      face(l, r, cap + 0.16, cap + 0.23, offset + 0.174, 0x598176)
    }
    face(l, r, cap + 0.082, cap + 0.152, offset + 0.146, ivory)
    if (signs) {
      const text = signs[i]
      if (text) {
        face(
          l + 0.24,
          r - 0.18,
          cap - 0.803,
          cap - 0.23,
          offset + 0.23,
          i % 2 ? 0x2d4638 : 0x4d291e,
        )
        f.label(
          text,
          x + 0.03,
          cap - 0.51,
          offset + 0.26,
          Math.min(n - 0.61, text.length * 0.233),
          0.321,
          i % 4 ? 0xffcd75 : 0xff8666,
        )
      } else if (n > 2.8 && i % 3 === 1) produce(f, l + 0.23, r - 0.17, base, offset + 0.14)
    }
    // Pendant stem, flared shade and amber globe.
    const d = offset + 0.46
    face(x - 0.016, x + 0.016, cap - 0.16, y, d, iron)
    f.quad(
      f.p(x - 0.21, cap - 0.23, d),
      f.p(x + 0.21, cap - 0.23, d),
      f.p(x + 0.048, cap - 0.057, d - 0.03),
      f.p(x - 0.048, cap - 0.057, d - 0.03),
      0xbe803b,
    )
    face(x - 0.085, x + 0.085, cap - 0.342, cap - 0.229, d, lamp, 6)
  }
}

export function upper(f: Front, top: number, rows: number, spacing: number, trim: number, d = 0) {
  const { w, face, box } = f
  const cols = Math.max(1, Math.floor(w / spacing))
  const bay = w / cols
  for (let i = 0; i < cols; i++) {
    const x = (i + 0.5) * bay,
      half = Math.min(0.92, bay * 0.33)
    for (let j = 0; j < rows; j++) {
      const hi = top - 1.01 - j * 2.62,
        lo = hi - 1.868
      face(x - half - 0.077, x + half + 0.077, lo - 0.08, hi + 0.106, d + 0.047, trim)
      face(x - half, x + half, lo, hi, d + 0.064, 0xabc1c9, 0, [
        0.143 + (i % 3) * 2,
        1.05,
        1.477 + (i % 3) * 2,
        3.1,
      ])
      face(x - 0.03, x + 0.03, lo, hi, d + 0.11, trim)
      face(x - half, x + half, hi - 0.658, hi - 0.606, d + 0.12, trim)
      face(x - half - 0.115, x + half + 0.115, lo - 0.14, lo - 0.065, d + 0.148, 0xa78f74)
    }
    if (!(i % 2))
      face(i * bay, i * bay + 0.107, top - 0.78 - rows * 2.62, top - 0.32, d + 0.059, 0xb19170)
  }
  box(0, w, top - 0.31, top - 0.18, d, d + 0.21, trim)
  box(-0.16, w + 0.16, top - 0.12, top + 0.13, d - 0.13, d + 0.38, pine)
  face(0, w, top - 0.38, top - 0.31, d + 0.097, ivory)
}

export function farmers(f: Front, deck: number) {
  const { box, face, w, label } = f
  const y = deck - 1.1
  box(-0.17, w + 0.17, y, y + 2.18, -0.44, 0.07, pine)
  box(0.0, w, 41.67, 41.88, -2.85, -0.44, 0x4e5954)
  for (let x = 0.47; x < w; x += 0.94) {
    box(x - 0.046, x + 0.046, 41.48, 41.68, -2.84, -0.42, 0x8f8d75)
    face(x - 0.045, x + 0.045, y - 0.106, y - 0.014, -0.08, lamp, 6)
  }
  face(0.11, w - 0.11, y + 0.15, y + 2.03, 0.098, 0xe2c9a0, 6)
  for (const u of [0, w / 2, w]) {
    const q = f.at(u, 0)
    const low = terrainHeight(q.x, q.z)
    box(u - 0.144, u + 0.144, low - 0.18, y + 0.01, -0.293, 0.012, pine)
    box(u - 0.185, u + 0.185, low, low + 0.33, -0.317, 0.062, mint)
    if (u !== w / 2) {
      box(u - 0.215, u + 0.215, y, y + 2.27, -0.37, 0.145, pine)
      face(u - 0.169, u + 0.169, y + 1.69, y + 2.18, 0.16, 0xc6422e, 6)
    }
  }
  for (const u of [0.27, w - 0.27])
    face(u - 0.023, u + 0.023, y + 0.23, y + 2.01, 0.121, 0xff5d45, 6)
  face(0.26, w - 0.26, y + 1.97, y + 2.01, 0.121, 0xff5d45, 6)
  label('FARMERS  MARKET', w * 0.5, y + 1.14, 0.136, w - 1.12, 0.94, 0xed281a)
  for (const i of [0, 1]) {
    const x = ((i + 0.5) * w) / 2
    face(x - w * 0.217, x + w * 0.217, y - 0.6, y - 0.084, 0, 0x94382c)
    label(i ? 'ESTABLISHED IN 1907' : 'PIKE PLACE MARKET', x, y - 0.335, 0.026, w * 0.4, 0.29)
    for (const s of [-1, 1])
      box(x + s * w * 0.19 - 0.014, x + s * w * 0.19 + 0.014, y - 0.168, y, -0.07, -0.038, iron)
  }
}
