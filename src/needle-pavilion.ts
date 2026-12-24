import { Quaternion, Shape, ShapeGeometry, Vector2 } from 'three'
import { ground, terrainHeight } from './world.ts'
import { Fabric, V, polar, tau, enamel, graphite, glass, metal, stone } from './campus-kit.ts'

type Finish = NonNullable<Parameters<Fabric['skin']>[4]>
const trim = 0x384248
const lamp = 0xffd49e
const bays = 60
const angle = (t: number) => (t - 1 / 6) * tau
const side = (a: number, r: number, y: number, offset: number) =>
  polar(a, r, y).add(polar(a + Math.PI / 2, offset, 0))

// Sections through the 2021 survey in metres. Follow the outer eave clockwise
// from the return at the northeast, including the widening at the south leg.
const radii = [
  24.6, 24.25, 24.05, 23.96, 23.82, 23.67, 23.43, 23, 22.22, 21.43, 20.84, 20.83, 20.93, 21.2,
  21.44, 21.46, 21.35, 21.19, 21.15,
]
function rim(t: number) {
  const k = t * (radii.length - 1)
  const i = Math.min(Math.floor(k), radii.length - 2)
  return radii[i] + (radii[i + 1] - radii[i]) * (k - i)
}

// The ramp climbs around the recessed shop. Its soffit, clerestory and
// roof return share the same stations to avoid cracks when seen from below.
function spiral(g: Fabric) {
  const section = (t: number) => {
    const r = rim(t)
    const h = 4.35 + 5.7 * t
    const roof = 4.8 + 4.72 * t
    return [
      [11.1, h - 4.44],
      [r - 0.38, h - 4.44],
      [r - 0.37, h - 4.29],
      [r - 0.38, h - 4.24],
      [r - 0.45, h - 4.07],
      [r - 0.55, h - 4.07],
      [r - 0.15, h],
      [r, h + 0.02],
      [r, h + 0.25],
      [r + 0.04, h + 0.35],
      [17.3, roof + 0.25],
      [17.14, roof],
      [11.1, roof],
      [11.1, h - 4.44],
    ]
  }
  const faces: [number, Finish][] = [
    [0xd6d2cb, 'wash'],
    [trim, 'alloy'],
    [0x161f24, 'paint'],
    [trim, 'alloy'],
    [graphite, 'alloy'],
    [glass, 'interior'],
    [0x202b30, 'alloy'],
    [trim, 'alloy'],
    [0x4f585a, 'alloy'],
    [0xb2b3ae, 'paint'],
    [metal, 'alloy'],
    [0xc7c5bc, 'paint'],
    [0x4d565a, 'alloy'],
  ]
  for (const [i, [c, finish]] of faces.entries()) {
    g.skin(
      c,
      bays,
      1,
      (t, v) => {
        const [r, y] = section(t)[i + v]
        return polar(angle(t), r, y)
      },
      finish,
    )
  }
  // End walls close each turn separately. The low end is the start of the
  // ramp. The upper end opens toward it one floor above.
  for (const t of [0, 1]) {
    const stations = section(t)
    const edge = (k: number) => polar(angle(t), stations[k][0], stations[k][1])
    // Mirror both the section and the wall normal on the starting face.
    const outline = new Shape(stations.map(([r, h]) => new Vector2(t ? r : -r, h)))
    const turn = new Quaternion().setFromAxisAngle(V(0, 1, 0), (t ? 0 : Math.PI) - angle(t))
    g.place(new ShapeGeometry(outline), 0x53616a, V(0, 0, 0), 'alloy', turn)
    for (let k = 9; k < 12; k++) g.beam(trim, edge(k), edge(k + 1), 0.14, 'alloy', 0.14)
    for (let i = 1; i < 5; i++) {
      const p = edge(0).lerp(edge(1), i / 5)
      const q = edge(12).lerp(edge(9), i / 5)
      const r = Math.hypot(q.x, q.z)
      q.y = r < 17.2 ? edge(12).y : edge(10).lerp(edge(9), (r - 17.3) / (rim(t) + 0.04 - 17.3)).y
      g.beam(trim, p, q, 0.09, 'alloy', 0.13)
    }
  }

  // Narrow gunmetal mullions with deep cover plates at every fourth joint,
  // an intermediate handrail and a few dark standing seams on the roof.
  const front = (t: number, v: number) =>
    polar(angle(t), rim(t) - 0.52 + 0.4 * v, 0.28 + 5.7 * t + 4.07 * v)
  for (let i = 0; i <= bays * 2; i++) {
    const t = i / (bays * 2)
    const primary = i % 4 === 0
    g.beam(
      primary ? 0x252f37 : trim,
      front(t, 0),
      front(t, 1),
      primary ? 0.16 : 0.059,
      'alloy',
      primary ? 0.14 : 0.052,
    )
    if (primary) {
      const [[r1, y1], [r2, y2]] = section(t).slice(9, 11)
      g.beam(metal, polar(angle(t), r1, y1), polar(angle(t), r2, y2), 0.034, 'alloy', 0.038)
    }
  }
  for (const v of [0.16, 0.245]) {
    g.skin(trim, bays, 1, (t, j) => front(t, v + 0.012 * j), 'alloy')
  }
}

// The eastern plaza climbs over two metres from the site datum. Sample the
// terrain on that side only so the two western entry landings stay level.
function plaza(g: Fabric) {
  const courses = [
    [24.35, -0.45],
    [24.35, 0.36],
    [23.9, 0.36],
    [23.9, 0.49],
    [22.6, 0.49],
    [22.6, 0.56],
    [21.96, 0.56],
    [21.83, 0.56],
    [18.7, 0.56],
    [18.58, 0.56],
    [11.9, 0.56],
  ]
  const shades = [
    0x96938e, 0xa7a294, 0x8a8982, 0xafa99e, 0x86827b, 0xb5b2aa, 0x787975, 0xbcb8af, 0x85837c,
    0xa7a69f,
  ]
  const rise = (t: number) => Math.min(1, Math.max(0, 8 * (Math.cos(angle(t)) - 0.35)))
  const course = (t: number, i: number) => {
    const [radius, height] = courses[i]
    const slope = rise(t)
    const r = radius + (radius >= 23.9 ? 0.65 * slope : 0)
    if (!slope || !i) return polar(angle(t), r, height)
    // Campus frame to the rotated downtown grid.
    const { x, z } = polar(angle(t) + Math.PI / 6, r, 0)
    const lift = Math.max(0, terrainHeight(x, z) - ground - 0.17)
    return polar(angle(t), r, height + slope * lift)
  }
  for (const [i, c] of shades.entries()) {
    g.skin(c, bays, 1, (t, v) => course(t, i + v), 'paint')
  }
  // Flush expansion joints on the level courses.
  for (let i = 0; i < bays; i++) {
    if (rise(i / bays) > 0) continue
    g.skin(
      0x8e8c87,
      1,
      1,
      (u, v) => polar(angle(i / bays) + 0.0017 * u, v ? 12.3 : 22.58, 0.565),
      'paint',
    )
  }
}

function lobby(g: Fabric) {
  // Cut back the shop between the feet of each pair of legs.
  const wall = (t: number) =>
    12.25 + 5.15 * Math.min(1, Math.max(0, 1.6 * Math.cos(3 * (angle(t) - Math.PI / 6)) + 0.52))
  g.skin(stone, bays, 1, (t, v) => polar(angle(t), wall(t) + 0.14, -0.4 + v), 'paint')
  g.skin(trim, bays, 1, (t, v) => polar(angle(t), wall(t) + 0.15, 0.48 + 0.14 * v), 'alloy')
  g.skin(
    0x46636b,
    bays,
    1,
    (t, v) => polar(angle(t), wall(t) + 0.38 * v, 0.6 + 4.45 * v),
    'interior',
  )
  g.skin(trim, bays, 1, (t, v) => polar(angle(t), wall(t) + 0.45, 4.86 + 0.24 * v), 'alloy')
  g.skin(0xaba89e, bays, 1, (t, v) => polar(angle(t), v ? 6.45 : wall(t) + 0.45, 5.1), 'paint')
  g.skin(graphite, bays, 1, (t, v) => polar(angle(t), 6.45, 5.1 - 5.2 * v), 'alloy')
  for (let i = 0; i < bays; i++) {
    const t = i / bays
    const r = wall(t)
    g.beam(trim, polar(angle(t), r + 0.02, 0.59), polar(angle(t), r + 0.41, 5), 0.1, 'alloy', 0.086)
  }
  for (const h of [1.4, 3.32]) {
    g.skin(trim, bays, 1, (t, v) => polar(angle(t), wall(t) + 0.09 * h, h + 0.07 * v), 'alloy')
  }

  for (let j = 0; j < 3; j++) {
    const a = (j * tau) / 3 - Math.PI / 6
    for (const s of [-1, 1]) {
      const p = side(a, 15.3, 0, s * 2.85)
      g.box(0x797875, p.x, 0.24, p.z, 2.55, 1.3, 2.18, 'paint', -a)
      g.box(0x4b5051, p.x, 0.96, p.z, 2.24, 0.17, 1.97, 'alloy', -a)
      g.box(graphite, p.x, 1.32, p.z, 1.83, 0.62, 1.53, 'alloy', -a)
      for (const k of [-1, 1]) {
        const bolt = side(a, 16.32, 0, s * 2.85 + k * 0.7)
        g.box(metal, bolt.x, 1.11, bolt.z, 0.11, 0.15, 0.11, 'alloy', -a)
      }
    }
  }
}

function entrances(g: Fabric) {
  // Level thresholds on the north plaza and southwest shop entrance.
  for (const a of [-Math.PI / 2, (5 * Math.PI) / 6]) {
    const panel = (
      c: number,
      r: number,
      y: number,
      s: number,
      d: number,
      h: number,
      w: number,
      finish: Finish = 'alloy',
    ) => {
      const p = side(a, r, y, s)
      g.box(c, p.x, y, p.z, d, h, w, finish, -a)
    }
    // The projecting awning fits beneath the descending southwest ramp.
    const head = a < 0 ? 3.47 : 2.85
    const center = (head + 0.73) / 2
    panel(0xaca99e, 19.73, 0.36, 0, 6.1, 0.74, 10.25, 'paint')
    panel(stone, 23.22, 0.31, 0, 0.98, 0.57, 10.25, 'paint')
    panel(0xa6a597, 23.97, 0.2, 0, 0.58, 0.52, 10.25, 'paint')
    panel(graphite, 18.75, 0.74, 0, 1.32, 0.025, 6.42)
    panel(0x345059, 17.83, center, 0, 0.23, head - 0.73, 7.82, 'interior')
    for (let i = -4; i <= 4; i++) panel(trim, 18, center, i * 0.97, 0.18, head - 0.73, 0.1)
    for (const y of [0.79, head - 0.1]) panel(trim, 18, y, 0, 0.21, 0.16, 7.95)
    for (const s of [-1, 1]) {
      for (const k of [-1, 1]) panel(metal, 18.17, 1.73, s * 1.94 + k * 0.15, 0.15, 0.68, 0.044)
      panel(trim, 17.42, center, s * 3.91, 1.18, head - 0.73, 0.12)
      if (a < 0)
        g.beam(
          metal,
          side(a, 17.65, 4.79, 3.6 * s),
          side(a, 20.04, head, 3.6 * s),
          0.048,
          'alloy',
          0.05,
        )
      g.beam(
        trim,
        side(a, 21.1, 0.55, s * 4.29),
        side(a, 21.1, 1.75, s * 4.29),
        0.05,
        'alloy',
        0.05,
      )
      g.beam(
        trim,
        side(a, 24.14, 0.38, s * 4.29),
        side(a, 24.14, 1.48, s * 4.29),
        0.05,
        'alloy',
        0.05,
      )
      g.beam(
        metal,
        side(a, 21.1, 1.75, s * 4.29),
        side(a, 24.14, 1.48, s * 4.29),
        0.06,
        'alloy',
        0.06,
      )
    }
    panel(0x232e33, 18.65, head, 0, 3.08, 0.16, 9.2)
    panel(metal, 18.66, head + 0.11, 0, 3.13, 0.056, 9.27)
    for (const s of [-3, -1, 1, 3]) panel(lamp, 19.54, head - 0.09, s, 0.11, 0.036, 1.3, 'light')
  }
}

// The 100-foot Skyline level has three long window walls. The recessed
// corners leave the outer faces of the sloping legs visible. A continuous
// open well keeps the double-deck cars clear of both floor and roof.
function skyline(g: Fabric) {
  const corner = 5.15 * Math.sqrt(3)
  const plan = [
    [5.15, -corner],
    [7.1, -9.55],
    [8.8, -8.1],
    [11.6, -7.95],
    ...Array.from({ length: 11 }, (_, i) => [14.4, (i - 5) * 1.56]),
    [11.6, 7.95],
    [8.8, 8.1],
    [7.1, 9.55],
    [5.15, corner],
  ]
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 6 + (i * tau) / 3
    const station = (k: number, scale: number, h: number) => {
      const [r, s] = plan[k]
      return side(a, r * scale, h, s * scale)
    }
    const well = (k: number, h: number) => polar(a + Math.atan2(plan[k][1], plan[k][0]), 6.45, h)
    for (let k = 0; k < plan.length - 1; k++) {
      const front = k >= 4 && k < 14
      const edge = (scale: number, h: number) => (u: number) => station(k + u, scale, h)
      const inner = (h: number) => (u: number) => well(k + u, h)
      type Line = ReturnType<typeof edge>
      const strip = (color: number, bottom: Line, top: Line, finish: Finish = 'paint') =>
        g.skin(color, 1, 1, (u, v) => (v ? top(u) : bottom(u)), finish)
      strip(0xadaea6, inner(28.72), edge(0.91, 29.68))
      strip(enamel, edge(0.91, 29.68), edge(0.97, 30.21), 'wash')
      strip(0x787c7b, edge(0.97, 30.21), edge(0.97, 30.43), 'alloy')
      strip(enamel, edge(0.97, 30.43), edge(0.954, 30.6))
      strip(glass, edge(0.954, 30.6), edge(0.987, 34.15), 'interior')
      strip(trim, edge(0.987, 34.15), edge(1, 34.16), 'alloy')
      strip(enamel, edge(1, 34.16), edge(1, 34.47), 'wash')
      strip(0xbdbdb6, edge(1, 34.47), inner(36.65))
      strip(graphite, inner(36.65), inner(28.72), 'alloy')
      g.beam(enamel, station(k, 0.955, 30.55), station(k, 0.988, 34.19), 0.11, 'wash', 0.09)
      if (front) {
        g.beam(0x969c9b, station(k, 1, 34.47), well(k, 36.65), 0.044, 'alloy', 0.04)
        g.beam(0xd5d4ce, station(k, 0.91, 29.68), well(k, 28.72), 0.16, 'wash', 0.13)
      }
    }
    for (const h of [31.38, 33.45]) {
      const scale = 0.956 + ((h - 30.6) * 0.033) / 3.55
      g.beam(trim, station(4, scale, h), station(14, scale, h), 0.07, 'alloy', 0.08)
    }
  }
}

export function pavilion(g: Fabric) {
  plaza(g)
  lobby(g)
  entrances(g)
  spiral(g)
  skyline(g)
}
