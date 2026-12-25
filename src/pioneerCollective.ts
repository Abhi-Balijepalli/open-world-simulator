import { Color } from 'three'
import { lettering } from './lettering.ts'
import type { RoofBatch } from './roofBrick.ts'
import type { RoofFixture } from './roofscape.ts'
import type { Point } from './world.ts'

type XYZ = Point & { y: number }
const metal = 0x25282d,
  rail = 0x565961,
  concrete = 0x938e86,
  timber = 0x56463b
const boards = [0x614e40, 0x514237, 0x735e4c, 0x635147, 0x594738, 0x685448, 0x4d3e35]

// Only the penthouse reaches the surveyed high point. Use the terrace for
// the host prism and attach the taller parts to its existing damage ID.
export function pioneerDeck(height: number) {
  return height - 4.1
}

// The Tommer ring starts at the SE corner. Work in meters along each
// street with positive relief towards the sidewalk. Every surface, including
// the signs and furniture, belongs to the same repairable district lot.
export function pioneerCollective(
  g: RoofBatch,
  ring: Point[],
  base: number,
  h: number,
  bottom: number,
  fixtures: RoofFixture[],
) {
  const [se, sw, nw] = ring
  const width = Math.hypot(se.x - sw.x, se.z - sw.z)
  const depth = Math.hypot(nw.x - sw.x, nw.z - sw.z)
  const plinth = bottom - base
  const lobby = 4.1,
    deck = pioneerDeck(h)
  const office = (deck - lobby) / 2
  const roofWidth = width - 6.7,
    roofDepth = depth - 6.1
  const east = { x: (se.x - sw.x) / width, z: (se.z - sw.z) / width }
  const north = { x: (nw.x - sw.x) / depth, z: (nw.z - sw.z) / depth }
  const rgb = new Color()

  function quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: number, mat = 5, uv = [0, 0, 1, 1]) {
    const k = g.positions.length / 3
    rgb.setHex(color)
    // Material 4 carries a grey membrane texture. Compensate its albedo on
    // solids so the long-range silhouette matches the close timber finish.
    if (mat === 4) rgb.multiplyScalar(3.8)
    for (const p of [a, b, c, d]) {
      g.positions.push(p.x, p.y, p.z)
      g.colors.push(rgb.r, rgb.g, rgb.b)
    }
    const [u, v, s, t] = uv
    g.uv.push(u, v, s, v, s, t, u, t)
    g.faces[mat].push(k, k + 1, k + 2, k, k + 2, k + 3)
  }

  function wall(origin: Point, along: Point) {
    const normal = { x: -along.z, z: along.x }
    const limits = ring.map((v) => (v.x - origin.x) * along.x + (v.z - origin.z) * along.z)
    const start = Math.min(...limits) + 0.002,
      end = Math.max(...limits) - 0.002
    function p(u: number, y: number, r = 0) {
      return {
        x: origin.x + along.x * u + normal.x * r,
        y: y + base,
        z: origin.z + along.z * u + normal.z * r,
      }
    }
    function face(
      a: number,
      b: number,
      lo: number,
      hi: number,
      r: number,
      color: number,
      mat = 5,
      uv?: number[],
    ) {
      quad(p(a, lo, r), p(b, lo, r), p(b, hi, r), p(a, hi, r), color, mat, uv ?? [a, lo, b, hi])
    }
    function box(
      a: number,
      b: number,
      lo: number,
      hi: number,
      back: number,
      front: number,
      color: number,
      mat = 5,
    ) {
      face(a, b, lo, hi, front, color, mat)
      face(b, a, lo, hi, back, color, mat)
      for (const [u, r, s] of [
        [a, back, front],
        [b, front, back],
      ])
        quad(p(u, lo, r), p(u, lo, s), p(u, hi, s), p(u, hi, r), color, mat, [r, lo, s, hi])
      for (const [y, r, s] of [
        [hi, front, back],
        [lo, back, front],
      ])
        quad(p(a, y, r), p(b, y, r), p(b, y, s), p(a, y, s), color, mat, [a, r, b, s])
    }
    // The collision grid only visits the host footprint. Clip projecting
    // eaves to the wall and leave free headroom under the two canopies.
    function contact(a: number, b: number, lo: number, hi: number, back: number, front: number) {
      a = Math.max(a, start)
      b = Math.min(b, end)
      front = Math.min(front, -0.002)
      lo = Math.max(lo, deck)
      if (b <= a || front <= back || hi <= lo) return
      fixtures.push({
        base: base + lo,
        h: hi - lo,
        ring: [p(a, lo, front), p(b, lo, front), p(b, lo, back), p(a, lo, back)],
      })
    }
    function roofBox(
      a: number,
      b: number,
      lo: number,
      hi: number,
      back: number,
      front: number,
      color: number,
      mat = 5,
    ) {
      box(a, b, lo, hi, back, front, color, mat)
      contact(a, b, lo, hi, back, front)
    }
    function sign(
      text: string,
      mid: number,
      y: number,
      r: number,
      w: number,
      height: number,
      color = 0xffedcf,
    ) {
      lettering(g, text, p(mid, y, r), normal, w, height, color)
    }
    function railing(a: number, b: number, lo: number, r: number) {
      if (lo === deck) contact(a, b, lo, lo + 1.114, r - 0.04, r + 0.04)
      for (let j = 0; j < 6; j++) {
        const y = lo + 0.15 + j * 0.18
        box(a, b, y, y + (j === 5 ? 0.064 : 0.029), r - 0.025, r + 0.025, rail)
      }
      const n = Math.ceil((b - a) / 2.3)
      for (let j = 0; j <= n; j++) {
        const x = a + ((b - a) * j) / n
        box(x - 0.029, x + 0.029, lo, lo + 1.08, r - 0.04, r + 0.04, rail)
      }
    }
    function cedar(a: number, b: number, lo: number, hi: number) {
      const n = Math.ceil((b - a) / 0.145)
      for (let j = 0; j < n; j++) {
        const tone = boards[(j * 3 + Math.floor(j / 4) + Math.floor(a * 53)) % boards.length]
        face(a + (j * (b - a)) / n, a + ((j + 1) * (b - a)) / n - 0.011, lo, hi, 0.035, tone)
      }
    }
    function window(a: number, b: number, lo: number, hi: number, count: number, r = 0.048) {
      // Crop to the glass atlas aperture. Keep room state and reflected
      // sky on the panes, and physical black reveals around the ribbon.
      const u = Math.floor(a + lo) * 1.6,
        v = Math.round(lo / 4) * 4
      face(a, b, lo, hi, r, 0xd1edff, 0, [u + 0.055, v + 0.89, u + count * 1.6 - 0.055, v + 3.48])
      for (let j = 0; j <= count; j++) {
        const x = a + (j * (b - a)) / count
        box(x - 0.044, x + 0.044, lo, hi, r - 0.095, r + 0.091, metal)
      }
      for (const y of [lo, hi])
        box(a - 0.04, b + 0.04, y - 0.047, y + 0.047, r - 0.095, r + 0.1, metal)
      const sash = Math.floor(count / 2)
      if (count > 3)
        box(
          a + (sash * (b - a)) / count,
          a + ((sash + 1) * (b - a)) / count,
          hi - 0.8,
          hi - 0.74,
          r,
          r + 0.067,
          metal,
        )
    }
    function offices(end: number, bays: number[][]) {
      let start = 0
      for (const [a, b, count] of bays) {
        if (a > start) cedar(start, a, lobby, deck)
        for (let j = 0; j < 2; j++) {
          const sill = lobby + office * j
          cedar(a, b, sill, sill + 0.74)
          window(a, b, sill + 0.74, sill + office - 0.72, count)
          cedar(a, b, sill + office - 0.72, sill + office)
        }
        start = b
      }
      cedar(start, end, lobby, deck)
      box(0, end, deck - 0.14, deck, -0.16, 0.095, metal)
      railing(0, end, deck, -0.13)
    }
    // Adjacent panes with the same room share one continuous interior.
    // Keep each pane in its own quad for the sidewalk light spill pass.
    function storefront(a: number, b: number, rooms: number[], door = -1) {
      const n = rooms.length
      window(a, b, 0.08, lobby - 0.13, n)
      for (let j = 0; j < n; j++) {
        const u = a + (j * (b - a)) / n
        const tile = rooms[j]
        const start = j > 0 && tile === rooms[j - 1] ? 0.51 : 0.026
        const end = tile === rooms[j + 1] ? 0.49 : 0.974
        // Omit the generic house number at the top of the door tile.
        face(u + 0.05, u + (b - a) / n - 0.05, 0.09, 3.09, 0.075, 0xffffff, 7, [
          (tile + start) / 8,
          j === door ? 0.381 : 0.694,
          (tile + end) / 8,
          j === door ? 0.627 : 0.998,
        ])
      }
      box(a, b, 3.08, 3.17, 0.06, 0.13, metal)
      if (door >= 0) {
        const x = a + ((door + 1) * (b - a)) / n
        box(x - 0.18, x - 0.142, 0.91, 1.61, 0.085, 0.206, 0xb2aaa0)
      }
    }
    return { p, face, box, roofBox, sign, railing, window, offices, storefront, cedar }
  }
  const south = wall(sw, east),
    side = wall(se, north)
  const stair = depth - 5.75
  // Concrete party wall, dark podium and three-storey timber envelope.
  south.box(0, width, plinth, 0, -depth, 0, concrete, 4)
  south.box(0, width, 0, lobby, -stair, 0, metal, 4)
  south.box(0, width - 3.15, 0, lobby, -depth, -stair, metal, 4)
  south.box(0, width, lobby, deck, -stair, 0, timber, 4)
  south.box(0, width - 3.15, lobby, deck, -depth, -stair, timber, 4)
  south.roofBox(0, roofWidth, deck, h, -roofDepth, -2.38, 0x443f3c, 4)
  south.roofBox(0, roofWidth, h - 0.25, h, -2.38, 0.24, metal, 4)
  south.box(-0.08, 0, plinth, h, -roofDepth, 0.02, concrete, 4)
  south.box(-0.13, 0.18, h - 0.12, h, -roofDepth, 0.05, 0xaaa79d)
  south.offices(width, [
    [3.62, 9.85, 4],
    [11.12, 18.24, 5],
    [19.51, width - 0.14, 6],
  ])
  side.offices(stair, [
    [0.15, 3.17, 2],
    [4.54, 8.87, 3],
    [10.1, 17.43, 5],
    [18.66, stair - 0.26, 2],
  ])
  for (const x of [0.2, 2.79, 10.13, 17.41, roofWidth - 0.14]) {
    south.roofBox(x - 0.08, x + 0.08, deck, h - 0.2, -0.27, -0.095, metal)
    if (x === 2.79 || x === 10.13) south.cedar(x - 0.4, x + 0.42, deck, h - 0.2)
  }
  south.window(2, roofWidth - 0.57, deck + 0.15, h - 0.54, 12, -2.335)
  side.window(2.65, roofDepth - 0.48, deck + 0.12, h - 0.44, 11, roofWidth - width + 0.06)
  const back = wall(ring[2], { x: -east.x, z: -east.z })
  // Set off the rear mechanical terrace from the public roof deck.
  back.railing(-width + 3.25, -0.24, deck, -0.18)
  for (const a of [-19.8, -13.2, -6.6]) {
    back.window(a, a + 5, deck + 0.74, h - 0.6, 4, roofDepth - depth + 0.052)
    back.roofBox(a, a + 2.4, deck, deck + 0.22, -4.88, -3.24, metal)
    back.roofBox(a + 0.16, a + 2.24, deck + 0.22, deck + 1.33, -4.73, -3.39, 0x9f9d97)
    for (let i = 0; i < 8; i++) {
      const y = deck + 0.33 + i * 0.12
      back.face(a + 0.33, a + 2.07, y, y + 0.072, -3.38, metal)
    }
  }
  // Recessed west-end balconies and the steel entry screen on NW 51st.
  for (let j = 0; j < 2; j++) {
    const y = lobby + office * j + 0.32
    south.face(0.1, 2.84, y, y + office - 0.63, 0.052, 0x201f20)
    south.railing(0.13, 2.83, y, 0.13)
  }
  south.box(0.18, 3.65, 0, lobby, -0.04, 0.09, rail)
  for (let i = 0; i < 37; i++)
    south.face(0.21 + i * 0.092, 0.244 + i * 0.092, 0, lobby, 0.103, 0x848788)
  south.box(0.19, 3.63, 0.53, 1.87, 0.11, 0.15, 0x99562f)
  south.sign('TOMMER', 1.91, 1.2, 0.17, 2.97, 0.46, 0xe2a279)
  south.storefront(3.93, 9.72, [5, 7, 1, 1], 1)
  south.storefront(11, 18.18, [7, 7, 2, 2, 4])
  south.storefront(19.29, width - 0.14, [3, 3, 0, 5, 5, 2], 2)
  south.box(3.72, 10.05, 3.18, 3.94, 0.15, 0.25, metal)
  south.sign('THE PIONEER COLLECTIVE', 6.88, 3.58, 0.27, 5.79, 0.33)
  south.box(5.52, 6.68, 2.54, 2.96, 0.081, 0.143, metal)
  south.sign('5101', 6.1, 2.75, 0.16, 0.69, 0.2)
  south.sign('101', 22.85, 3.52, 0.16, 0.61, 0.2)
  for (const [x, steps] of [
    [6.1, 2],
    [22.85, 4],
  ]) {
    for (let i = 0; i < steps; i++) {
      const r = i * 0.34
      south.box(x - 1.77, x + 1.77, -1, 0.07 - i * 0.155, r, r + 0.34, concrete)
    }
  }
  side.storefront(0.14, 8.79, [0, 0, 3, 3, 2, 2])
  side.storefront(9.93, 17.51, [4, 2, 2, 3, 3])
  side.storefront(18.68, stair - 0.14, [0, 5], 0)
  side.box(3.95, 9.42, 3.18, 3.98, 0.15, 0.25, metal)
  side.sign('GREAT NOTION', 6.68, 3.58, 0.27, 4.24, 0.35)
  // Red steel taproom tables on a raised concrete patio.
  side.box(0.1, 17.87, -1.25, 0.04, 0, 2.4, concrete)
  side.railing(0.14, 17.84, 0.04, 2.365)
  for (const x of [1.7, 5.12, 8.51, 11.9, 15.3]) {
    const paint = 0xf24131
    side.box(x - 0.39, x + 0.39, 1.04, 1.11, 0.75, 1.52, paint)
    side.box(x - 0.055, x + 0.055, 0.04, 1.04, 1.08, 1.19, metal)
    side.face(x - 0.39, x + 0.39, 1.084, 1.11, 1.522, 0x992318, 6)
    for (const s of [x - 0.76, x + 0.76]) {
      side.box(s - 0.205, s + 0.205, 0.71, 0.78, 0.93, 1.34, paint)
      const back = s + Math.sign(s - x) * 0.194
      side.box(back - 0.026, back + 0.026, 1.01, 1.26, 0.93, 1.34, paint)
      for (const r of [0.93, 1.3])
        side.box(back - 0.02, back + 0.02, 0.78, 1.01, r, r + 0.04, paint)
      side.face(s - 0.2, s + 0.2, 0.734, 0.772, 1.342, 0x972722, 6)
      for (const a of [-0.15, 0.15])
        for (const z of [0.98, 1.27])
          side.box(s + a - 0.02, s + a + 0.02, 0.04, 0.71, z, z + 0.04, paint)
    }
  }
  // Planters sit inside the patio guard. Fan the leaves from offset
  // clusters so they break up the straight railing without widening the pad.
  const foliage = [0x89a956, 0x608d46, 0xadc16c, 0x487744, 0x96a546]
  for (const x of [0.78, 3.43, 6.8, 10.26, 13.52, 16.97]) {
    side.box(x - 0.56, x + 0.56, 0.04, 0.63, 1.79, 2.26, 0x915034)
    side.box(x - 0.59, x + 0.59, 0.59, 0.66, 1.76, 2.29, 0xb0734c)
    for (let j = 0; j < 25; j++) {
      const angle = j * 2.4 + x
      const u = x + ((j % 5) - 2) * 0.19
      const z = 2.024 + 0.09 * Math.cos(j + x)
      const height = 1.09 + 0.22 * Math.sin(j * 5 + x) + 0.23 * Math.cos(x)
      const dx = 0.25 * Math.sin(angle),
        dz = 0.21 * Math.cos(angle)
      const middle = (height + 0.63) * 0.5
      const a = side.p(u, 0.63, z),
        b = side.p(u + dx * 0.4 + 0.075, middle, z + dz * 0.5),
        c = side.p(u + dx, height, z + dz),
        d = side.p(u + dx * 0.4 - 0.075, middle, z + dz * 0.5)
      const tint = foliage[j % foliage.length]
      quad(a, b, c, d, tint)
      quad(d, c, b, a, tint)
    }
  }
  // Open NE switchback stair. Split each storey into two opposed flights.
  for (const x of [stair, depth - 0.19]) {
    side.roofBox(x, x + 0.16, 0, deck + 0.32, -0.18, 0, metal, 4)
    side.roofBox(x, x + 0.16, lobby, h - 0.76, -3, -2.78, metal, 4)
  }
  for (let i = 0; i < 6; i++) {
    const y = (i * deck) / 6,
      rise = deck / 6,
      left = i % 2 === 0
    const a = left ? stair + 0.02 : depth - 0.04,
      b = left ? stair + 1.31 : depth - 1.33
    const front = left ? -0.25 : -1.59
    side.box(Math.min(a, b), Math.max(a, b), y - 0.17, y, -2.97, -0.19, rail)
    const dx = (left ? 1 : -1) * (depth - stair - 2.64)
    for (let j = 0; j < 12; j++) {
      const u = b + (j * dx) / 12,
        v = u + dx / 12,
        top = y + ((j + 1) * rise) / 12
      side.box(Math.min(u, v), Math.max(u, v), top - 0.12, top, front - 1.21, front, rail)
      side.box(u - 0.018, u + 0.018, top - 0.08, top + 0.96, front, front + 0.045, metal)
    }
    for (const offset of [-0.19, 1]) {
      const lo = y + offset,
        hi = lo + rise
      const z = front + 0.049,
        w = offset < 0 ? 0.27 : 0.075
      const points = [
        side.p(b, lo, z),
        side.p(b + dx, hi, z),
        side.p(b + dx, hi + w, z),
        side.p(b, lo + w, z),
      ] as const
      const [p, q, r, s] = points
      quad(p, q, r, s, metal)
      quad(s, r, q, p, metal)
    }
  }
  side.box(stair, depth, deck - 0.2, deck, -3.18, 0, metal, 4)
  side.roofBox(stair, depth, h - 0.9, h - 0.68, -3.27, 0.27, metal, 4)
}
