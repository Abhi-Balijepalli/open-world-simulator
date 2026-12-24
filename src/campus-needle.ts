import * as T from 'three'
import { Fabric, tau, V, polar, enamel, graphite, glass, metal, stone } from './campus-kit.ts'
import { campus } from './campus-sites.ts'

/** Needle on the local survey origin. Dimensions refer to the plaza datum. */
export function needle(scene: T.Scene) {
  const g = new Fabric(scene, campus.needle)
  // Ground pavilion and lobby. The triple buttresses pass through the roof.
  g.ring(stone, 0.25, 19.2, 19.5, 2)
  g.ring(glass, 3.65, 17.3, 17.3, 5.4, 'interior')
  g.ring(enamel, 6.47, 18.4, 19.2, 0.42)
  g.ring(metal, 6.8, 13.1, 18.5, 0.52, 'alloy')
  for (let i = 0; i < 60; i++) {
    const a = (tau * i) / 60
    g.beam(enamel, polar(a, 17.36, 0.95), polar(a, 17.36, 6.42), 0.115)
  }
  for (const j of [-1, 1]) {
    const m = V(j * 4.4, 0, 20.4)
    g.beam(enamel, m, V(m.x, 5.8, 19), 0.23)
  }
  g.box(enamel, 0, 5.9, 18.1, 11, 0.4, 5)
  // Open core, exposed rails, X bracing and the separate lift cars.
  g.ring(0x282e32, 75, 2.26, 2.4, 150, 'paint', 0, 0, 6)
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3 - 0.54
    for (let n = 0; n < 22; n++) {
      const y = 7 + n * 6.4
      for (const side of [-1, 1])
        g.beam(
          0x667076,
          polar(a + side * 0.46, 3.4, y),
          polar(a - side * 0.46, 3.4, y + 6.4),
          0.145,
          'alloy',
        )
    }
    for (const side of [-1, 1]) {
      g.beam(graphite, polar(a + side * 0.46, 3.4, 5), polar(a + side * 0.46, 3.4, 150), 0.4)
      g.beam(
        metal,
        polar(a + Math.PI + side * 0.4, 3.55, 7),
        polar(a + Math.PI + side * 0.4, 3.55, 150),
        0.19,
        'alloy',
      )
      // Tapered beam webs follow a curved, pinched waist. Two beam pairs
      // split each leg under the saucer and anchor the hexagonal support.
      const section = (t: number) => {
        const lateral = side * (2.55 + 1.45 * t)
        const radial = 5.46 + (t < 0.5 ? 47 : 21) * (t - 0.5) ** 2
        const y = t * 150.21
        return polar(a, radial, y).add(polar(a + Math.PI * 0.5, lateral, 0))
      }
      for (let j = 0; j < 24; j++) {
        const p = section(j / 24),
          q = section((j + 1) / 24)
        // I-beams with flanges and a slightly recessed, darker web.
        const tangent = q.clone().sub(p)
        const tilt = -Math.atan2(tangent.x * Math.cos(a) + tangent.z * Math.sin(a), tangent.y)
        const mid = p.clone().lerp(q, 0.5),
          length = tangent.length() + 0.045
        const width = 1.58 - 0.44 * Math.sin((Math.PI * j) / 24)
        g.box(0xc4c2b9, mid.x, mid.y, mid.z, width, length, 1.26, 'wash', -a, 0, tilt)
        for (const edge of [-0.64, 0.64]) {
          const m = mid.clone().add(polar(a + Math.PI * 0.5, edge, 0))
          g.box(enamel, m.x, m.y, m.z, width + 0.58, length, 0.15, 'wash', -a, 0, tilt)
        }
      }
      for (let n = 0; n < 7; n++) {
        const t = 0.31 + n * 0.065
        g.beam(0xb6b7b5, section(t), polar(a + side * 0.37, 3.44, t * 150.21), 0.19)
      }
    }
    const cab = polar(a + Math.PI, 4.36, [102, 56, 124][i])
    const yaw = -a - Math.PI
    g.box(0xd38f32, cab.x, cab.y, cab.z, 2.97, 5.3, 3.12, 'alloy', yaw)
    for (const dy of [-1.25, 0.81]) {
      const p = polar(a + Math.PI, 4.75, cab.y + dy)
      g.box(0x1d303f, p.x, p.y, p.z, 2.43, 1.16, 3.26, 'interior', yaw)
      g.box(enamel, p.x, p.y + 0.8, p.z, 2.5, 0.18, 3.36, 'paint', yaw)
    }
  }
  // The lower event floor and its downturned perimeter lip.
  g.ring(enamel, 29, 13.9, 7.55, 4)
  g.ring(0x53626e, 31.2, 14.2, 14, 0.65)
  g.ring(glass, 33.45, 14.87, 14, 4, 'interior')
  g.ring(enamel, 35.8, 14.9, 16.05, 1.15)
  g.ring(0xbebdb9, 36.9, 7, 14.9, 1.25)
  for (let i = 0; i < 56; i++) {
    const a = (tau * i) / 56
    g.beam(enamel, polar(a, 14.05, 31.3), polar(a, 14.94, 35.8), 0.066)
  }
  // Inverted saucer. Repeated long exposed structural ribs beneath the
  // Loupe distinguish the rim from the much thinner observation canopy.
  g.ring(0x595855, 147.6, 10.65, 5.4, 2.2)
  g.ring(0x434744, 150.1, 16.55, 10.5, 3)
  g.ring(0xc3c2b9, 151.74, 17.7, 16.55, 0.36)
  g.ring(0x243443, 154.25, 18.3, 16.45, 4.8, 'interior')
  g.ring(0x696c70, 156.78, 18.65, 18.27, 0.25)
  for (let i = 0; i < 72; i++) {
    const a = (tau * i) / 72
    const p = polar(a, 13.19, 149.62)
    g.box(enamel, p.x, p.y, p.z, 10.42, 1.14, 0.23, 'wash', -a, 0, 0.34)
    g.beam(metal, polar(a, 16.5, 151.93), polar(a, 18.4, 156.7), 0.053, 'alloy')
    g.beam(stone, polar(a, 17.9, 155.9), polar(a, 21.35, 157.62), 0.098)
    if (i % 2 === 0) g.beam(enamel, polar(a, 17.88, 156.65), polar(a, 20.03, 161.24), 0.073)
  }
  for (let j = 0; j < 8; j++) {
    const r = 18.3 + 0.43 * j
    g.place(
      new T.TorusGeometry(r, j === 7 ? 0.18 : 0.075, 5, 96).rotateX(Math.PI / 2),
      stone,
      V(0, 156.56 + j * 0.16, 0),
    )
  }
  g.ring(0xe0ded5, 157.22, 20.4, 19, 0.48)
  g.ring(0x3d5361, 159.26, 16.19, 15.87, 3.65, 'interior')
  for (let i = 0; i < 64; i++) {
    const a = (tau * i) / 64
    g.beam(enamel, polar(a, 15.96, 157.36), polar(a, 16.28, 161.1), 0.071)
    const pos = polar(a, 18.91, 158.94)
    // Fine glass guard panel hardware around the outdoor viewing terrace.
    g.box(metal, pos.x, pos.y, pos.z, 0.07, 3.04, 0.072, 'alloy', -a, 0, -0.18)
  }
  for (const y of [157.6, 158.54, 160.38])
    g.place(
      new T.TorusGeometry(18.67 + (y - 157.6) * 0.18, 0.05, 4, 96).rotateX(Math.PI / 2),
      enamel,
      V(0, y, 0),
    )
  g.ring(enamel, 161.23, 17.41, 17.6, 0.42, 'wash')
  g.ring(0xf1eee7, 162.56, 6.72, 17.43, 2.29, 'wash')
  g.ring(enamel, 164.5, 5.14, 6.74, 1.69)
  g.ring(0xdadbd8, 166.03, 7.73, 5, 1.45)
  g.ring(graphite, 167.98, 5.33, 6.07, 2.41, 'interior')
  g.ring(stone, 169.2, 4.96, 5.63, 0.38)
  g.ring(metal, 170.08, 2.15, 2.24, 1.53, 'alloy')
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24
    g.beam(metal, polar(a, 6.12, 166.82), polar(a, 5.34, 169.1), 0.079, 'alloy')
    if (i % 3 === 0) g.beam(0x64696c, polar(a, 3.37, 169), polar(a, 3.37, 170.85), 0.28)
  }
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3
    for (let j = 0; j < 8; j++) {
      const y = 170 + j * 1.7,
        r = 1.32 - j * 0.134
      g.beam(0xb3a28a, polar(a, r, y), polar(a, r - 0.134, y + 1.7), 0.112, 'alloy')
      g.beam(metal, polar(a, r, y), polar(a + tau / 3, r - 0.134, y + 1.7), 0.047)
      g.beam(metal, polar(a, r, y), polar(a + tau / 3, r, y), 0.047)
    }
  }
  g.ring(graphite, 183.66, 0.39, 0.61, 0.33)
  g.ring(0xff4834, 184.1, 0.22, 0.27, 0.6, 'light')
  g.finish()
}
