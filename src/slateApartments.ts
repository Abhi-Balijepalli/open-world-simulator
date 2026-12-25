import { Color, ShapeUtils, Vector2 } from 'three'
import { wallTint } from './buildingFinishes.ts'
import { lettering } from './lettering.ts'
import { random, terrainHeight, type Point } from './world.ts'

type Geometry = { positions: number[]; uv: number[]; colors: number[]; faces: number[][] }
const oxide = new Color(0xa45039)
const seam = new Color(0x763c2b)
const zinc = new Color(0x65737b)
const reveal = new Color(0x293437)
const porcelain = new Color(0xe3e3da)
const limestone = new Color(0xc9b396)
const mortar = new Color(0x95846f)
const aluminum = new Color(0xc6ccc7)
const clear = new Color(0xffffff)
const brass = new Color(0xf4d29b)
const lamp = new Color(0xffe4b5)
const blades = [0x66833a, 0xa6aa53, 0x435d32, 0x95a25e].map((hex) => new Color(hex))
const shell = [zinc, limestone, oxide, porcelain].map(
  (paint) => new Color(...wallTint('#' + paint.getHexString(), 2)),
)

// The 19 corners follow north outline 12560. Keep the long courtyard open,
// including the narrow returns around the stair core on the east wing.
export function slateApartments(
  g: Geometry,
  ring: Point[],
  base: number,
  h: number,
  bottom: number,
) {
  const top = base + h
  const entry = terrainHeight(ring[8].x, ring[8].z)
  const rand = random(3040)
  const first = g.positions.length / 3
  for (const p of ring) {
    g.positions.push(p.x, top - 0.34, p.z)
    g.uv.push(p.x, p.z)
    g.colors.push(0.78, 0.79, 0.78)
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(
    ring.map((p) => new Vector2(p.x, p.z)),
    [],
  ))
    g.faces[4].push(first + a, first + c, first + b)

  // From left to right when looking at the facade from the street.
  for (let i = 0; i < ring.length; i++) {
    const a = ring[(i + 1) % ring.length],
      b = ring[i]
    const width = Math.hypot(b.x - a.x, b.z - a.z)
    const dx = (b.x - a.x) / width,
      dz = (b.z - a.z) / width
    const normal = { x: -dz, z: dx }
    const point = (u: number, y: number, d: number) => ({
      x: a.x + dx * u - dz * d,
      y,
      z: a.z + dz * u + dx * d,
    })
    function vertex(u: number, y: number, d: number, color: Color, s = 0, t = 0) {
      const p = point(u, y, d)
      g.positions.push(p.x, y, p.z)
      g.colors.push(color.r, color.g, color.b)
      g.uv.push(s, t)
    }
    function panel(
      l: number,
      r: number,
      lo: number,
      hi: number,
      d: number,
      c: Color,
      slot = 5,
      u = 0,
      v = 0,
      w = 1,
      t = 1,
    ) {
      const j = g.positions.length / 3
      vertex(l, lo, d, c, u, v)
      vertex(r, lo, d, c, u + w, v)
      vertex(r, hi, d, c, u + w, v + t)
      vertex(l, hi, d, c, u, v + t)
      g.faces[slot].push(j, j + 1, j + 2, j, j + 2, j + 3)
    }
    // Trim shares vertices on the city's flat-shaded material.
    function block(
      l: number,
      r: number,
      lo: number,
      hi: number,
      back: number,
      front: number,
      c: Color,
    ) {
      const j = g.positions.length / 3
      for (const y of [lo, hi]) {
        vertex(l, y, back, c)
        vertex(r, y, back, c)
        vertex(r, y, front, c)
        vertex(l, y, front, c)
      }
      for (const [a, b, c, d] of [
        [0, 1, 2, 3],
        [7, 6, 5, 4],
        [3, 2, 6, 7],
        [0, 3, 7, 4],
        [2, 1, 5, 6],
        [1, 0, 4, 5],
      ])
        g.faces[5].push(j + a, j + b, j + c, j + a, j + c, j + d)
    }
    const west = i === 7,
      alley = i === 8,
      dravus = i === 3
    const bays = Math.max(1, Math.round(width / 3.52))
    const span = width / bays
    const pitch = 3.12
    const eave = top - 0.42
    block(0, width, top - 0.4, top, -0.28, 0.38, reveal)
    // A stepped foundation lets the lobby sit down on 17th while the
    // uphill shopfronts and the apartments above follow the same slab grid.
    for (let k = 0; k < bays; k++) {
      const l = k * span,
        r = l + span,
        mid = (l + r) / 2
      const p = point(mid, 0, 0)
      const lobby = (west && k < 2) || (alley && k >= bays - 3)
      const grade = lobby ? entry : terrainHeight(p.x, p.z)
      const rows = Math.max(1, Math.floor((eave - grade - 3.1) / pitch))
      const deck = eave - rows * pitch
      const retail = dravus || (i === 4 && k >= bays - 3)
      const dark =
        west ||
        i === 0 ||
        (alley && k > 0) ||
        (i === 6 && k >= bays - 5) ||
        (i === 5 && k < 5) ||
        (i === 4 && k >= bays - 3) ||
        (i === 10 && k < 3)
      const projecting = dark && k % 5 < 2
      const d = projecting ? 0.32 : dark ? 0.11 : 0.075
      const stone = !dark && !retail && (i === 5 || i === 6 || i === 4)
      const sill = stone ? deck + 2 * pitch : deck
      // The trim mesh culls at street-detail range. Retain the colored
      // silhouette at flight distance using bare precast from the wall atlas.
      panel(l, r, bottom, sill, 0, shell[stone ? 1 : 0], 2, 0.26, 0.32, 1.45, 0.34)
      panel(l, r, sill, top - 0.2, 0, shell[dark ? 2 : 3], 2, 0.26, 0.32, 1.45, 0.34)
      block(l + 0.005, r - 0.005, bottom, sill, 0, stone ? 0.23 : 0.055, stone ? limestone : zinc)
      block(l + 0.005, r - 0.005, sill, top - 0.39, 0, d, dark ? oxide : porcelain)
      if (stone) {
        for (let y = deck - 3.1; y < sill; y += 0.39) panel(l, r, y, y + 0.013, 0.233, mortar)
        block(l, r, sill - 0.1, sill, 0.23, 0.32, zinc)
      }
      if (dark) {
        for (let n = 0; n < rows * 10; n++) {
          const y = deck + (n * pitch) / 10
          panel(l, r, y, y + 0.027, d + 0.008, seam)
        }
      } else {
        for (let j = 1; j < 4; j++)
          panel(
            l + (j * span) / 4,
            l + (j * span) / 4 + 0.024,
            sill,
            top - 0.41,
            d + 0.008,
            aluminum,
          )
      }
      if (lobby || retail) {
        const door = (west && k === 0) || (dravus && k === 2)
        const tile = west ? (door ? 5 : 7) : alley ? [4, 2, 5][bays - 1 - k] : k % 5
        panel(
          l + 0.09,
          r - 0.09,
          grade - 0.08,
          deck - 0.16,
          0.085,
          clear,
          7,
          (tile + 0.006) / 8,
          0.69,
          0.1235,
          0.307,
        )
        block(l, l + 0.12, bottom, deck, 0.06, 0.18, reveal)
        block(r - 0.12, r, bottom, deck, 0.06, 0.18, reveal)
        const start = west && k === 0 ? -1.65 : l
        block(start, r, deck - 0.38, deck, 0, 1.65, zinc)
        block(start, r, deck - 0.02, deck + 0.06, 0, 1.69, aluminum)
        if (lobby) {
          panel(l + 0.06, r - 0.06, deck - 0.36, deck - 0.33, 1.665, lamp, 6)
          for (const u of [l + 0.32, r - 0.32]) {
            block(u - 0.06, u + 0.06, deck - 0.58, deck - 0.37, 0.43, 0.56, reveal)
            panel(u - 0.055, u + 0.055, deck - 0.58, deck - 0.49, 0.57, lamp, 6)
          }
        }
        if (door) {
          for (const u of [mid - 1.08, mid, mid + 1.08])
            block(u - 0.045, u + 0.045, grade, deck - 0.38, 0.09, 0.13, aluminum)
          block(l, r, grade + 2.49, grade + 2.58, 0.09, 0.145, aluminum)
          block(l, r, grade - 0.14, grade + 0.15, 0.09, 0.145, zinc)
          for (const x of [mid - 0.14, mid + 0.14])
            block(x - 0.022, x + 0.022, grade + 0.85, grade + 1.52, 0.09, 0.21, brass)
        }
        if (west && k === 0)
          lettering(g, '3040 17th AVE W', point(mid, deck - 0.17, 1.67), normal, 3.27, 0.228)
        if (west && k === 1) {
          // Brushed metal roundel beside the recessed lobby glazing.
          block(l, l + 1.56, bottom, deck - 0.32, 0.09, 0.24, zinc)
          for (const [radius, depth, c] of [
            [0.695, 0.255, reveal],
            [0.65, 0.27, brass],
          ] as const) {
            const j = g.positions.length / 3
            vertex(l + 0.78, grade + 1.85, depth, c)
            for (let n = 0; n < 32; n++) {
              const angle = (n * Math.PI) / 16
              vertex(
                l + 0.78 + radius * Math.cos(angle),
                grade + 1.85 + radius * Math.sin(angle),
                depth,
                c,
              )
              g.faces[5].push(j, j + 1 + n, j + 1 + ((n + 1) % 32))
            }
          }
          lettering(g, 'Slate', point(l + 0.78, grade + 1.94, 0.29), normal, 0.99, 0.35)
          lettering(
            g,
            'APARTMENTS',
            point(l + 0.78, grade + 1.61, 0.29),
            normal,
            0.85,
            0.09,
            0xffedcb,
          )
        }
      }
      if ((west && (k === 1 || k === 2 || k === 5 || k === 8)) || (alley && k === bays - 2)) {
        // Recess low concrete troughs into the skirting beside the doors.
        const y = grade + 0.37
        block(l + 0.18, r - 0.18, grade - 0.26, y, 0.06, 0.41, limestone)
        block(l + 0.16, r - 0.16, y - 0.04, y + 0.05, 0.05, 0.43, aluminum)
        block(l + 0.22, r - 0.22, y + 0.05, y + 0.065, 0.13, 0.36, reveal)
        for (let j = 0; j < 24; j++) {
          const root = l + 0.33 + (span - 0.66) * rand()
          const z = 0.17 + 0.16 * rand()
          const tip = y + 0.18 + 0.28 * rand()
          for (let blade = 0; blade < 6; blade++) {
            const color = blades[Math.floor(rand() * blades.length)]
            const v = g.positions.length / 3
            vertex(root - 0.032, y + 0.06, z, color)
            vertex(root + 0.032, y + 0.06, z, color)
            vertex(
              root + 0.37 * (rand() - 0.5),
              tip + 0.14 * rand(),
              z + 0.18 * (rand() - 0.5),
              color,
            )
            g.faces[5].push(v, v + 1, v + 2)
          }
        }
      }
      if (span < 2.5) continue
      const narrow = k % 3 === 1
      const half = narrow ? 0.6 : Math.min(1.24, span * 0.39)
      for (let f = lobby || retail ? 0 : -1; f < rows; f++) {
        const y = f < 0 ? deck - pitch : deck + f * pitch
        const face = f < 0 && !stone ? 0.055 : y < sill ? 0.23 : d
        const lo = y + 0.64,
          hi = y + 2.6
        const left = mid - half,
          right = mid + half
        if (f >= 0 && !narrow && (dark || f < rows - 2))
          panel(left - 0.06, right + 0.06, y, y + pitch, face + 0.016, zinc)
        // Meter coordinates select a distinct apartment and blinds in
        // both renderers, cropping out the atlas's office spandrels.
        panel(left - 0.09, right + 0.09, lo - 0.09, hi + 0.09, face + 0.029, reveal)
        panel(left - 0.055, right + 0.055, lo - 0.055, hi + 0.055, face + 0.04, aluminum)
        panel(
          left,
          right,
          lo,
          hi,
          face + 0.049,
          clear,
          0,
          (i * 23 + k) * 1.6 + 0.1,
          (f + 1) * 4 + 1.01,
          1.4,
          2.34,
        )
        if (!narrow) {
          const divider = left + half * 0.7
          panel(divider - 0.038, divider + 0.038, lo, hi, face + 0.062, aluminum)
          panel(divider, right, lo + 0.48, lo + 0.54, face + 0.064, aluminum)
        }
        if (f < 2)
          block(
            left - 0.08,
            right + 0.08,
            lo - 0.13,
            lo - 0.065,
            face + 0.017,
            face + 0.16,
            aluminum,
          )
      }
    }
    if (i === 6 || i === 5) {
      for (let k = 5; k < width - 4; k += 8) {
        block(k - 1, k + 1, top - 0.34, top - 0.08, -5.7, -4.2, zinc)
        for (let j = 0; j < 5; j++)
          block(
            k - 0.81,
            k + 0.81,
            top - 0.08,
            top - 0.045,
            -5.52 + j * 0.245,
            -5.4 + j * 0.245,
            reveal,
          )
      }
    }
  }
}
