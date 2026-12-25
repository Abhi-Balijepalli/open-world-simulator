import * as T from 'three'
import { Fabric, V, tau, lettering } from './campus-kit.ts'
import { sites, mainland, terrainHeight, type Point } from './world.ts'
import { reflectionLayer } from './reflections.ts'
import type { Building } from './buildings.ts'

const count = 42,
  step = tau / count,
  radius = 25.38,
  axisY = 33.22,
  yaw = -0.10865
const white = 0xf4f2e8,
  ink = 0x243039,
  steel = 0x89949a,
  timber = 0x5c4031,
  brass = 0xe1be87
const pin = (a: number, z: number, r = radius) => V(Math.cos(a) * r, Math.sin(a) * r, z)

let animate: ((elapsed: number) => void) | undefined
export function tickWaterfront(elapsed: number) {
  animate?.(elapsed)
}

// Only stationary structures belong to the landmark collision index. The
// rotating trusses and suspended cars also appear in the water reflection.
function visibleDetail(group: T.Group) {
  for (const item of group.children) {
    item.userData.campusSolid = false
    item.layers.enable(reflectionLayer)
  }
  return group
}

function gondolas(parent: T.Group) {
  // A single clipped-corner, glazed cabin with framing around the two doors.
  // The pivot at the top of the suspension yoke stays on the rim.
  const model = new Fabric(new T.Group())
  const body = (y: number, h: number, w: number, d: number, c: number, glass = false) => {
    const cut = 0.24
    const points = [
      [-w + cut, -d],
      [w - cut, -d],
      [w, -d + cut],
      [w, d - cut],
      [w - cut, d],
      [-w + cut, d],
      [-w, d - cut],
      [-w, -d + cut],
    ]
    const shape = new T.Shape(points.map(([a, b]) => new T.Vector2(a, b)))
    const g = new T.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false })
    g.rotateX(-Math.PI / 2)
    model.place(g, c, V(0, y, 0), glass ? 'pane' : 'paint')
  }
  body(-2.47, 0.27, 1.03, 1.07, ink)
  body(-2.2, 1.53, 1.03, 1.07, 0x63889d, true)
  body(-0.67, 0.15, 1.07, 1.11, white)
  body(-0.52, 0.14, 0.83, 0.93, steel)
  for (const s of [-1, 1]) {
    model.beam(steel, V(0, 0, 1.35 * s), V(0, -0.57, s), 0.08)
    model.box(white, 0, -2.15, s * 1.074, 1.6, 0.08, 0.04)
    model.box(white, 0, -1.36, s * 1.074, 0.042, 1.55, 0.052)
    model.box(0xffdda3, 0, -0.715, s * 1.075, 1.35, 0.045, 0.03, 'light')
    for (const k of [-1, 1]) {
      model.box(ink, s * 0.788, -1.408, k * 1.066, 0.064, 1.59, 0.075)
      model.box(ink, s * 1.03, -1.408, k * 0.83, 0.057, 1.59, 0.07)
    }
  }
  const groups = model.finish().children.map((mesh) => {
    const part = mesh as T.Mesh
    const copies = new T.InstancedMesh(part.geometry, part.material, count)
    copies.name = 'Great Wheel gondolas ' + (part.material as T.Material).type
    copies.instanceMatrix.setUsage(T.DynamicDrawUsage)
    copies.boundingSphere = new T.Sphere(V(0, -1.25, 0), radius + 2)
    copies.layers.enable(reflectionLayer)
    parent.add(copies)
    return copies
  })
  const m = new T.Matrix4()
  return (phase: number) => {
    for (let i = 0; i < count; i++) {
      const a = phase + i * step
      m.makeTranslation(Math.cos(a) * radius, Math.sin(a) * radius, 0)
      for (const group of groups) group.setMatrixAt(i, m)
    }
    for (const group of groups) group.instanceMatrix.needsUpdate = true
  }
}

function rotor(parent: T.Group) {
  const wheel = new Fabric(parent)
  wheel.root.name = 'Great Wheel rotating trusses'
  for (let i = 0; i < count; i++) {
    const a = i * step
    wheel.beam(white, pin(a, -1.56), pin(a, 1.56), 0.112)
    for (const s of [-1, 1]) {
      const out = 1.51 * s
      wheel.beam(white, pin(a, out), pin(a + step, out), 0.153)
      wheel.beam(0xffedcc, pin(a, 1.63 * s), pin(a + step, 1.63 * s), 0.046, 'light')
      wheel.beam(steel, pin(a, out, 24.96), pin(a + step, out, 24.96), 0.051)
      wheel.beam(white, pin(a, out, 24.96), pin(a + step, out), 0.047)
    }
    // Alternate spaces between the cars carry a radial lattice girder.
    if (i % 2) continue
    const angle = a + step / 2
    for (const s of [-1, 1]) {
      wheel.beam(white, pin(angle, s * 1.47, 1.3), pin(angle, s * 1.47), 0.099)
      wheel.beam(white, pin(angle, s * 1.47, 23.6), pin(angle + (s * step) / 2, s * 1.47), 0.076)
      wheel.beam(steel, pin(angle, s * 1.47, 13), pin(angle + step * 2, s * 1.47, 13), 0.026)
    }
    for (let k = 0; k < 9; k++) {
      const z = k % 2 ? 1.47 : -1.47
      wheel.beam(
        white,
        pin(angle, z, 1.65 + k * 2.62),
        pin(angle, -z, 1.65 + (k + 1) * 2.62),
        0.067,
      )
    }
  }
  const assembly = visibleDetail(wheel.finish())
  const levelCars = gondolas(parent)
  return (elapsed: number) => {
    const phase = ((elapsed % 210) * tau) / 210
    assembly.rotation.z = phase
    levelCars(phase)
  }
}

function greatWheel(parent: T.Group) {
  const frame = new Fabric(parent)
  frame.root.name = 'Seattle Great Wheel'
  frame.root.rotation.y = yaw
  const station = sites[3]
  frame.root.position.set(station.x, 0, station.z)
  const axle = new T.Group()
  axle.position.y = axisY
  frame.root.add(axle)
  animate = rotor(axle)
  animate(0)
  frame.beam(white, V(0, axisY, -2.6), V(0, axisY, 2.6), 1.55)
  for (const s of [-1, 1]) {
    frame.place(
      new T.SphereGeometry(1, 24, 12),
      white,
      V(0, axisY, s * 2.55),
      'paint',
      new T.Quaternion(),
      V(1.95, 1.95, 0.94),
    )
    for (const k of [-1, 1]) {
      for (const outer of [false, true]) {
        const foot = V((outer ? 9.3 : 4.2) * k, 5.11, (outer ? 6.5 : 8) * s)
        const head = V(0.23 * k, axisY - 1, 2.34 * s)
        frame.beam(white, foot, head, outer ? 0.48 : 0.35)
        frame.beam(steel, foot, foot.clone().lerp(head, 0.044), outer ? 0.56 : 0.44)
        frame.box(ink, foot.x, 5.2, foot.z, 1.68, 0.48, 1.55)
        frame.box(0xffca76, foot.x, 5.47, foot.z, 1.46, 0.085, 1.31, 'light')
      }
    }
  }

  // Glass barrel canopy over the queue, clear of the low point of the cars.
  const vault = (u: number, v: number) =>
    V((u - 0.5) * 19, 10.45 + 1.73 * Math.sin(u * Math.PI), -13.3 + v * 10.3)
  frame.skin(0x5a888b, 20, 5, vault, 'pane')
  frame.skin(0x628889, 20, 1, (u, v) => vault(u, 1 - v), 'pane')
  for (let i = 0; i <= 4; i++) {
    const v = i / 4
    const pts = Array.from({ length: 9 }, (_, j) => vault(j / 8, v))
    frame.tube(white, pts, 0.15, 18)
    for (const s of [-1, 1]) {
      const end = vault((s + 1) / 2, v)
      frame.beam(white, V(end.x, 4.72, end.z), end, 0.172)
      frame.beam(white, V(end.x, 8.15, end.z), vault(s < 0 ? 0.114 : 0.886, v), 0.084)
    }
  }
  for (let i = 0; i <= 12; i++)
    frame.beam(i % 2 ? ink : white, vault(i / 12, 0), vault(i / 12, 1), 0.064)
  frame.box(timber, 0, 4.82, -2.15, 20.4, 0.69, 22.4)
  frame.box(ink, 0, 6.72, -10.8, 8, 3.1, 4)
  frame.box(0x567074, 0, 7.16, -10.9, 8.33, 1.46, 4.22, 'pane')
  frame.box(white, 0, 8.22, -10.8, 8.64, 0.29, 4.58)
  frame.box(0xffcc79, 0, 8.01, -13.04, 8.24, 0.095, 0.06, 'light')
  frame.box(ink, 0, 9.89, -13.19, 13.1, 1.21, 0.26)
  for (const sign of [-1, 1]) {
    frame.beam(steel, V(5.81 * sign, 10.32, -13.22), V(5.81 * sign, 11.41, -13.22), 0.072)
    frame.box(0xe3ab61, 0, 9.89 + sign * 0.61, -13.3, 13.1, 0.05, 0.08, 'light')
    for (let j = 0; j < 4; j++)
      frame.box(steel, sign * (0.54 + j * 1.09), 7.1, -13.04, 0.056, 1.62, 0.07)
    for (let n = 0; n < 3; n++) {
      const z = -4.2 - n * 1.64
      frame.beam(steel, V(sign * 2, 6.09, z), V(sign * 8.1, 6.09, z), 0.045)
      for (const x of [2, 5.05, 8.1])
        frame.beam(ink, V(sign * x, 5.13, z), V(sign * x, 6.09, z), 0.052)
    }
  }
  if (typeof document !== 'undefined')
    lettering(frame.root, 'SEATTLE GREAT WHEEL', 0, 9.89, -13.37, 12.6, 1.37, Math.PI, '#ffe0a3')
  frame.finish().traverse((item) => {
    if (item instanceof T.Mesh) item.layers.enable(reflectionLayer)
  })
}

// The 11 m station outline in the bundled data fills the open boarding bay.
export function wheelStation(x: number, z: number, w: number, d: number, h: number) {
  return (
    h === 11 &&
    Math.abs(x + 355.3) < 1 &&
    Math.abs(z - 1634.9) < 1 &&
    Math.abs(w - 19.9) < 1 &&
    Math.abs(d - 21.2) < 1
  )
}

function pier(parent: T.Group) {
  const deck = new Fabric(parent),
    fittings = new Fabric(parent)
  deck.root.name = 'Pier 57'
  fittings.root.name = 'Pier fenders'
  // The shore layer wraps the old timber piers. Extend fenders just outside
  // the wall, following its mapped jogs instead of using a rectangular wharf.
  function edge(a: Point, b: Point, top: number, lamps: boolean) {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      len = Math.hypot(dx, dz)
    if (len < 2) return
    const along = (t: number, off: number, y: number) =>
      V(a.x + dx * t - (dz * off) / len, y, a.z + dz * t + (dx * off) / len)
    const n = Math.ceil(len / 2.38)
    for (let i = 0; i < n; i++) {
      const t = i / n,
        p = along(t, 0.48, 0)
      fittings.beam(i % 3 ? 0x493627 : 0x362820, p, along(t, 0.48, top + 0.22), 0.26)
      fittings.beam(ink, along(t, 0.48, top - 0.48), along(t, 0.48, top - 0.32), 0.282)
      fittings.beam(steel, along(t, 0.48, top + 0.16), along(t, 0.48, top + 0.31), 0.277)
      fittings.beam(timber, along(t, 0.23, 1.2), along((i + 1) / n, 0.23, top - 0.6), 0.148)
      fittings.beam(ink, along(t, -0.16, top), along(t, -0.16, top + 1.08), 0.044)
      if (lamps && i % 5 === 0) {
        const pole = along(t, -0.48, top + 2.72)
        fittings.beam(ink, along(t, -0.48, top), pole, 0.081)
        fittings.place(new T.SphereGeometry(0.22, 9, 6), 0xffdb91, pole, 'light')
      }
    }
    fittings.beam(
      timber,
      along(0, 0.12, top - 0.32),
      along(1, 0.12, top - 0.32),
      0.63,
      'paint',
      0.7,
    )
    for (const h of [0.35, 0.7, 1.07])
      fittings.beam(ink, along(0, -0.16, top + h), along(1, -0.16, top + h), h > 1 ? 0.052 : 0.021)
    if (lamps)
      fittings.beam(0xffb85e, along(0, 0.52, top - 0.2), along(1, 0.52, top - 0.2), 0.039, 'light')
  }
  const start = mainland.findIndex((p) => Math.hypot(p.x + 368.4, p.z - 1608.9) < 1)
  if (start >= 2) {
    for (let i = start - 2; i < start + 4; i++) edge(mainland[i], mainland[i + 1], 5.08, true)
    edge(mainland[start - 7], mainland[start - 6], 5.42, true)
  }

  deck.root.position.set(-300, 0, 1683)
  deck.root.rotation.y = -0.528
  const floor = new Fabric(deck.root)
  floor.root.name = 'Miner’s Landing boardwalk'
  // The pier's west and east ends are oblique to its longitudinal girders.
  // Lay the planks along the shed and keep the historic stepped SE corner.
  const left = (z: number) => -96.5 + (z + 29.5) * 0.478
  const right = (z: number) => 45.8 + (z + 29.5) * 0.656
  for (let i = 0; i < 100; i++) {
    const z = -29.5 + i * 0.468
    const x0 = left(z),
      x1 = right(z)
    floor.box(
      [0x845847, 0x855f4c, 0x885848, 0x956950, 0x875d4a][i % 5],
      (x0 + x1) / 2,
      4.87,
      z + 0.234,
      x1 - x0,
      0.42,
      0.462,
    )
  }
  floor.box(0x875d4a, 55.8, 4.87, 19.58, 40.2, 0.42, 4.94)
  visibleDetail(floor.finish())
  deck.skin(
    timber,
    1,
    1,
    (u, v) => {
      const z = -29.5 + 46.8 * v
      return V(left(z) * (1 - u) + right(z) * u, 5.072, z)
    },
    'paint',
  )
  deck.box(timber, 55.8, 4.72, 19.58, 40.2, 0.7, 4.94)
  deck.finish()
  visibleDetail(fittings.finish())
}

function shed(parent: T.Group, buildings: Building[]) {
  const main = buildings.find(
    (b) =>
      Math.hypot(b.x + 299.9, b.z - 1683.3) < 1 &&
      Math.abs(b.w - 107) < 1 &&
      Math.abs(b.h - 11.3) < 0.2,
  )
  if (!main) return
  const facade = new Fabric(parent)
  facade.root.name = 'Miner’s Landing'
  facade.root.position.set(-300, 0, 1683)
  facade.root.rotation.y = -0.528
  const red = 0x943828,
    roof = 0x504641,
    shade = 0x612b20
  // Retain the damageable nested shed. The outer fascia, shop awnings,
  // clerestory windows and raised roof monitor share a single visibility switch.
  for (const sign of [-1, 1]) {
    const side = sign === 1 ? 11.58 : -20.08
    const length = sign === 1 ? 71.5 : 103.8
    const mid = -55.8 + length / 2
    facade.box(red, mid, 10.93, side, length, 11.63, 0.55)
    facade.box(roof, mid, 16.94, side, length + 0.45, 0.43, 1)
    const bays = Math.floor(length / 3.6)
    for (let i = 0; i < bays; i++) {
      const u = -55.8 + (length * (i + 0.5)) / bays
      facade.box(shade, u, 10.63, side + sign * 0.34, 3.16, 10.8, 0.15)
      facade.box(ink, u, 12.89, side + sign * 0.46, 2.43, 2.68, 0.18)
      facade.box(0x52646a, u, 12.89, side + sign * 0.56, 2.19, 2.44, 0.13, 'pane')
      facade.box(ink, u, 12.89, side + sign * 0.65, 0.097, 2.51, 0.099)
      facade.box(0x455561, u, 7.34, side + sign * 0.48, 2.87, 3.94, 0.26, 'pane')
      facade.box(brass, u, 9, side + sign * 0.67, 2.77, 0.15, 0.072, 'light')
      facade.box(0xf5b96d, u, 8.36, side + sign * 0.68, 2.73, 0.37, 0.07, 'light')
      facade.box(ink, u, 7.32, side + sign * 0.73, 0.11, 3.82, 0.14)
      if (i % 5 === 2)
        facade.box(0xdba25b, u - 0.61, 12.87, side + sign * 0.67, 1, 2.13, 0.057, 'light')
      facade.box(
        i % 6 < 4 ? 0xc3833e : 0x8d4a2f,
        u,
        9.69,
        side + sign * 1.63,
        length / bays - 0.03,
        0.157,
        2.73,
        'paint',
        0,
        0.288 * sign,
      )
    }
    // The monitor runs above the middle of the historic transit shed.
    facade.box(roof, -2.3, 20.26, -4.18 + sign * 3.97, 95.4, 0.42, 8.12, 'paint', 0, 0.095 * sign)
    facade.box(red, -2.3, 18.42, -4.18 + sign * 7.83, 95.4, 3.19, 0.26)
    for (let i = 0; i < 39; i++) {
      facade.box(ink, -48.5 + 2.42 * i, 18.63, -4.18 + sign * 8.01, 2.07, 1.15, 0.18, 'pane')
    }
  }
  facade.box(red, -56.4, 10.79, -4.16, 0.62, 11.93, 31.16)
  facade.box(roof, -56.6, 16.9, -4.16, 1.32, 0.5, 31.45)
  for (let i = 0; i < 9; i++)
    facade.box(0x39464e, -56.8, 9.75, -17.96 + 3.48 * i, 0.52, 6.4, 3, 'pane')
  // The street end faces Alaskan Way, at an angle to the vessel berths.
  const entry = new Fabric(facade.root)
  entry.root.position.set(60.44, 0, -0.95)
  entry.root.rotation.y = 0.55
  entry.box(red, 0, 10.98, 0, 1.84, 12.04, 45.2)
  entry.box(roof, 0, 17.21, 0, 2.16, 0.52, 45.46)
  for (let i = -5; i <= 5; i++) {
    const z = 3.91 * i
    entry.box(ink, 1, 12.22, z, 0.35, 2.54, 2.8)
    entry.box(0x5b6c72, 1.21, 12.22, z, 0.22, 2.24, 2.47, 'pane')
    entry.box(ink, 1.41, 12.22, z, 0.14, 2.38, 0.091)
    entry.box(0x505d65, 1.16, 7.68, z, 0.43, 4.52, 3.4, 'pane')
    entry.box(0xffbd64, 1.52, 9.41, z, 0.18, 0.22, 3.65, 'light')
    entry.box(i % 3 ? 0xeeab65 : 0xffd49a, 1.46, 8.13, z, 0.08, 1.33, 3.24, 'light')
    for (const s of [-1, 0, 1]) entry.box(ink, 1.53, 7.43, z + s * 1.41, 0.132, 4.25, 0.084)
    entry.box(brass, 1.56, 6.55, z, 0.15, 0.12, 3.33)
    entry.box(0xd4934c, 2.37, 9.76, z, 3.07, 0.17, 3.79, 'paint', 0, 0, -0.27)
  }
  if (typeof document !== 'undefined') {
    lettering(entry.root, 'MINERS LANDING', 1.23, 15.17, 0, 30, 3.12, Math.PI / 2, '#ffd996')
    lettering(facade.root, 'PIER 57', -56.88, 14.72, -4, 13, 2.74, -Math.PI / 2, '#ffd996')
  }
  visibleDetail(entry.finish())
  const group = visibleDetail(facade.finish())
  const paint = main.paint.bind(main)
  main.paint = (hp) => {
    paint(hp)
    group.visible = hp > 0
  }
}

export function waterfront(scene: T.Scene, buildings: Building[]) {
  const root = new T.Group()
  root.name = 'Central waterfront'
  scene.add(root)
  pier(root)
  promenade(root)
  greatWheel(root)
  shed(root, buildings)
  return root
}

// Alaskan Way forecourt between the Pier 59 lobby and Pier 58. Follow
// the slight fall to the south. The stairs and street remain unobstructed.
function aquariumPlaza(court: Fabric) {
  const place = (u: number, v: number, dy = 0) => {
    const x = -270.84 + 9.02 * v + u * (37 - 4 * v)
    const z = 1511.58 + 31.14 * v + u * (0.3 - 1.1 * v)
    return V(x, terrainHeight(x, z) + 0.035 + dy, z)
  }
  // A band of contrasting stone runs along the doors and the public walk.
  const cut = [0, 0.09, 0.12, 0.66, 0.69, 0.97, 1]
  for (let i = 1; i < cut.length; i++) {
    const a = cut[i - 1],
      b = cut[i]
    court.skin(
      i % 2 ? 0xbdb7ab : 0x797976,
      Math.ceil((b - a) * 24),
      24,
      (u, v) => place(a + u * (b - a), v),
      'paint',
    )
  }
  for (const v of [0.12, 0.85]) {
    const { x, y, z } = place(0.52, v)
    court.ring(0x696e74, y + 0.22, 1.41, 1.35, 0.64, 'paint', x, z, 18)
    court.ring(0x475e3e, y + 0.57, 1.32, 1.31, 0.33, 'paint', x, z, 18)
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6
      court.ring(
        0x677a45,
        y + 0.87,
        0.12,
        0.56,
        0.65,
        'paint',
        x + 0.72 * Math.sin(a),
        z + 0.72 * Math.cos(a),
        7,
      )
    }
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++)
        court.box(0xa47951, x + s * (1.62 + i * 0.13), y + 0.47, z, 0.115, 0.095, 2.9)
      for (const t of [-1, 1]) court.box(ink, x + s * 1.8, y + 0.21, z + t, 0.36, 0.5, 0.12)
    }
  }
  for (let i = 0; i < 11; i++) {
    const { x, y, z } = place(0.93, (i + 0.55) / 11)
    court.ring(ink, y + 0.47, 0.092, 0.113, 1.05, 'paint', x, z, 8)
    court.ring(0xffdea4, y + 0.93, 0.095, 0.095, 0.07, 'light', x, z, 8)
  }
}

// Pier 58's public apron follows the mapped diagonal shoreline. The survey
// predates its reopening, so approximate decking over the old low returns.
function promenade(parent: T.Group) {
  const apron = new Fabric(parent)
  apron.root.name = 'Pier 58 promenade'
  const a = mainland.findIndex((p) => Math.hypot(p.x + 311.8, p.z - 1630.8) < 0.3)
  if (a < 1) return
  const p = mainland[a - 1],
    q = mainland[a]
  const walk = (u: number, v: number) => {
    const x = p.x + v * (q.x - p.x),
      z = p.z + v * (q.z - p.z)
    return V(x + u * (-224 - x), 5.42 - 0.38 * u, z)
  }
  apron.skin(0xb2ada5, 7, 8, walk, 'paint')
  apron.skin(0x69584a, 1, 1, (u, v) => walk(0, u).add(V(0, -(1 - v) * 3.3, 0)), 'paint')
  apron.box(0xb2ada5, -273.4, 4.67, 1640, 81.8, 0.76, 19)
  apron.box(0xafa79b, -242, 4.8, 1664, 19, 0.51, 30)
  apron.skin(
    0xb2ada5,
    1,
    1,
    (u, v) => V(-301 + 54 * u, 5.05, 1649.5 + v * (0.8 + 31.4 * u)),
    'paint',
  )
  const trim = new Fabric(apron.root)
  trim.root.name = 'Pier 58 amenities'
  aquariumPlaza(trim)
  for (let i = 1; i < 28; i++) {
    const v = i / 28
    trim.beam(steel, walk(0, v), walk(1, v), 0.022)
  }
  const center = walk(0.5, 0.55)
  apron.ring(0xe2dbc9, center.y + 0.26, 16, 16, 0.55, 'paint', center.x, center.z, 36)
  apron.ring(0x5b703d, center.y + 0.58, 15.4, 15.4, 0.13, 'paint', center.x, center.z, 36)
  for (let i = 0; i < 11; i++) {
    const a = (tau * i) / 11
    const p = V(center.x + 16.4 * Math.cos(a), center.y + 0.56, center.z + 16.4 * Math.sin(a))
    trim.box(0x895732, p.x, p.y, p.z, 0.72, 0.15, 4.35, 'paint', -a)
    for (const sign of [-1, 1]) {
      trim.box(
        ink,
        p.x + sign * 1.65 * Math.sin(a),
        p.y - 0.36,
        p.z - sign * 1.65 * Math.cos(a),
        0.45,
        0.6,
        0.24,
        'paint',
        -a,
      )
    }
  }
  // Shade frames along the southeast edge, small cast-iron bollard lights.
  for (const z of [1561, 1577, 1626]) {
    for (const s of [-1, 1])
      for (const k of [-1, 1])
        trim.beam(ink, V(-235 + 2.6 * s, 5, z + 4 * k), V(-235 + 2.6 * s, 8.65, z + 4 * k), 0.096)
    for (const s of [-1, 1]) trim.box(ink, -235 + s * 2.6, 8.59, z, 0.25, 0.26, 9.2)
    for (let j = -11; j <= 11; j++) trim.box(0x916148, -235, 8.83, z + 0.41 * j, 6.7, 0.25, 0.16)
  }
  for (let i = 0; i < 9; i++) {
    const p = walk(i % 2 ? 0.18 : 0.8, 0.055 + i * 0.11)
    trim.beam(ink, p, p.clone().add(V(0, 1, 0)), 0.105)
    trim.ring(0xffbf7a, p.y + 0.94, 0.13, 0.13, 0.17, 'light', p.x, p.z, 8)
  }
  visibleDetail(trim.finish())
  apron.finish()
}
