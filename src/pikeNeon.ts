import type { Front } from './pikeFacade.ts'

// Hand-bent center lines. A ribbon of enamel sits below each narrower
// light tube. The channels are open between strokes from either side.
type XY = [number, number]
const loop = (cx: number, cy: number, r: number, t: number): XY => [
  cx + r * Math.cos(t),
  cy + r * Math.sin(t),
]
const arc = (cx: number, cy: number, rx: number, ry: number, start: number, end: number) =>
  Array.from({ length: 11 }, (_, i): XY => {
    const t = Math.PI * (start + ((end - start) * i) / 10)
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]
  })
const letters: Record<string, XY[][]> = {
  P: [[[0, 0], [0, 1], ...arc(0.15, 0.68, 0.83, 0.32, 0.5, -0.5), [0, 0.36]]],
  U: [[[0, 1], ...arc(0.5, 0.27, 0.5, 0.27, 1, 2), [1, 1]]],
  B: [
    [[0, 0], [0, 1], ...arc(0.31, 0.77, 0.56, 0.23, 0.5, -0.5)],
    [[0, 0.54], ...arc(0.31, 0.27, 0.69, 0.27, 0.5, -0.5), [0, 0]],
  ],
  L: [
    [
      [0, 1],
      [0, 0],
      [1, 0],
    ],
  ],
  I: [
    [
      [0.5, 1],
      [0.5, 0],
    ],
  ],
  C: [arc(1, 0.5, 1, 0.5, 0.5, 1.5)],
  M: [
    [
      [0, 0],
      [0, 1],
      [0.5, 0.36],
      [1, 1],
      [1, 0],
    ],
  ],
  A: [
    [
      [0, 0],
      [0.5, 1],
      [1, 0],
    ],
    [
      [0.18, 0.35],
      [0.82, 0.35],
    ],
  ],
  R: [
    [[0, 0], [0, 1], ...arc(0.12, 0.719, 0.85, 0.281, 0.5, -0.5), [0, 0.438]],
    [
      [0.12, 0.438],
      [1, 0],
    ],
  ],
  K: [
    [
      [0, 1],
      [0, 0],
    ],
    [
      [1, 1],
      [0, 0.46],
      [1, 0],
    ],
  ],
  E: [
    [
      [1, 1],
      [0, 1],
      [0, 0],
      [1, 0],
    ],
    [
      [0, 0.49],
      [0.8, 0.49],
    ],
  ],
  T: [
    [
      [0, 1],
      [1, 1],
    ],
    [
      [0.5, 1],
      [0.5, 0],
    ],
  ],
  N: [
    [
      [0, 0],
      [0, 1],
      [1, 0],
      [1, 1],
    ],
  ],
}

function strip(
  f: Front,
  path: XY[],
  width: number,
  d: number,
  ink: number,
  material: number,
  depth = 0,
) {
  const { p, quad } = f
  const axes = path.slice(1).map(([x, y], i) => {
    const dx = x - path[i][0],
      dy = y - path[i][1]
    const span = Math.hypot(dx, dy)
    return { x: -dy / span, y: dx / span }
  })
  const points = path.map(([x, y], i) => {
    const a = axes[Math.max(0, i - 1)],
      b = axes[Math.min(i, axes.length - 1)]
    const m = (width * 0.5) / (1 + a.x * b.x + a.y * b.y)
    const ox = (a.x + b.x) * m,
      oy = (a.y + b.y) * m
    return (r: number) => [p(x - ox, y - oy, r), p(x + ox, y + oy, r)]
  })
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = points[i](d),
      [c, e] = points[i + 1](d)
    quad(a, c, e, b, ink, material)
    if (depth) {
      const [a0, b0] = points[i](d - depth),
        [c0, e0] = points[i + 1](d - depth)
      quad(a0, b0, e0, c0, 0x512829)
      quad(a, a0, c0, c, 0x842121)
      quad(b, e, e0, b0, 0x963025)
      if (i === 0) quad(a, b, b0, a0, 0x88211f)
      if (i === points.length - 2) quad(c, c0, e0, e, 0x88211f)
    }
  }
}

function line(f: Front, word: string, x: number, y: number, w: number, h: number) {
  const gap = 0.47
  const widths = Array.from(word, (c) =>
    c === 'I' ? 0.03 : c === 'M' ? 1.31 : c === 'E' || c === 'L' ? 0.9 : 1,
  )
  const unit = w / (widths.reduce((a, b) => a + b, 0) + gap * (word.length - 1))
  let left = x - w / 2
  for (let i = 0; i < word.length; i++) {
    const width = widths[i] * unit
    for (const shape of letters[word[i]]) {
      const path = shape.map(([a, b]): XY => [left + a * width, y + (b - 0.5) * h])
      strip(f, path, 0.27, 0.43, 0xfc2416, 6, 0.147)
      strip(f, path, 0.082, 0.443, 0xffca92, 6)
    }
    left += width + unit * gap
  }
}

function clock(f: Front) {
  const { p, label, quad } = f
  const x = 4.68,
    y = 45.95
  // The glazed dial is set into a dark clock case. The minute ticks wrap
  // the cream band, with the lifted numerals between them and the hands.
  for (let i = 0; i < 60; i++) {
    const t = (i * Math.PI) / 30,
      u = ((i + 1) * Math.PI) / 30
    const at = (r: number, a: number, d: number) => p(...loop(x, y, r, a), d)
    const band = (a: number, b: number, d: number, ink: number) =>
      quad(at(a, t, d), at(b, t, d), at(b, u, d), at(a, u, d), ink, 6)
    quad(at(1.85, t, 0.04), at(1.85, u, 0.04), at(1.85, u, 0.47), at(1.85, t, 0.47), 0x5f5a53)
    quad(at(0.004, t, 0.04), at(0.004, u, 0.04), at(1.85, u, 0.04), at(1.85, t, 0.04), 0x6a6b5c)
    band(1.74, 1.85, 0.47, i % 5 === 0 ? 0xf1452b : 0x352c2b)
    band(1.7, 1.74, 0.475, 0xffe3aa)
    band(1.16, 1.7, 0.47, 0xffecd0)
    band(1.12, 1.16, 0.47, 0xc79565)
    band(0.003, 1.12, 0.47, 0xffdfad)
    const tick = i % 5 === 0 ? 0.08 : 0.027
    quad(
      at(1.74, t - tick, 0.48),
      at(1.83, t - tick, 0.48),
      at(1.83, t + tick, 0.48),
      at(1.74, t + tick, 0.48),
      0xffe1ae,
      6,
    )
  }
  for (let i = 1; i <= 12; i++) {
    const [a, b] = loop(x, y, 1.416, ((3 - i) * Math.PI) / 6)
    label(String(i), a, b, 0.492, i > 9 ? 0.39 : 0.22, 0.34, 0xba2319)
  }
  // Fixed evening reading to match the simulator's sunset.
  for (const [angle, length, width, d] of [
    [(7 + 11 / 60) / 12, 0.86, 0.187, 0.521],
    [11 / 60, 1.195, 0.137, 0.56],
  ]) {
    const a = (0.25 - angle) * Math.PI * 2
    const path = [loop(x, y, -0.28, a), loop(x, y, length, a)]
    strip(f, path, width, d, 0xbc1710, 6)
    strip(f, path, width * 0.33, d + 0.01, 0xff7753, 6)
  }
  f.face(x - 0.096, x + 0.096, y - 0.096, y + 0.096, 0.59, 0xc62116, 6)
}

// The grid axes already include the rotation of downtown. This sign faces
// the length of Pike Street, not the diagonal Pike Place right of way.
export function pikeNeon(f: Front, deck: number) {
  const { box, contact } = f
  const steel = 0x302d2d
  for (const x of [-6.19, 0.67, 5.81]) {
    box(x - 0.064, x + 0.064, deck, 49.27, -0.14, 0.096, steel)
    box(x - 0.26, x + 0.26, deck, deck + 0.24, -1.49, 0.23, 0x544e47)
    for (const y of [44.24, 47.56, 49.05])
      box(x - 0.047, x + 0.047, y - 0.041, y + 0.04, -0.16, 0.233, steel)
    // An angled knee braces each post to the rear of the deck.
    for (const s of [-1, 1]) {
      const { p } = f,
        q = x + s * 0.043
      const a = p(q, deck, -1.47),
        b = p(q, deck, -1.36),
        c = p(q, 47.67, -0.03),
        d = p(q, 47.67, -0.14)
      if (s === 1) f.quad(b, a, d, c, steel)
      else f.quad(a, b, c, d, steel)
    }
  }
  for (const [a, b] of [
    [-6.2, 0.67],
    [0.67, 5.81],
  ]) {
    for (const [s, t] of [
      [a, b],
      [b, a],
    ]) {
      strip(
        f,
        [
          [s, deck + 0.17],
          [t, 49],
        ],
        0.054,
        0.03,
        steel,
        5,
      )
    }
  }
  for (const y of [42.65, 44.24, 44.87, 47.08, 47.56, 49.05])
    box(-6.57, 6.08, y - 0.033, y + 0.033, 0.11, 0.214, steel)
  for (const x of [-4.8, -2.54, -0.97, 2.26, 4.49])
    box(x - 0.018, x + 0.018, 42.61, 49.13, 0.225, 0.274, steel)
  line(f, 'PUBLIC', -0.25, 48.48, 8.42, 1.88)
  line(f, 'MARKET', -2.02, 45.96, 9.31, 1.98)
  line(f, 'CENTER', -0.25, 43.45, 9.41, 1.85)
  clock(f)
  contact(-6.59, 6.52, deck, 49.55, -0.16, 0.49)
}
