import { basket } from './basket'
import type { Basket } from './litter'
import { auroraBridge, pavementHeight, pavementKind } from './urbanSurface'
import type { Building } from './buildings'
import { curbFixtures } from './curbFixtures'
import { streetCorners, streetBlades } from './streetBlades.ts'
import * as T from 'three'
import { random, terrainHeight } from './world'
import type { Road } from './urbanNetwork'
import { phaseFor } from './urbanRoutes'
import { emitter } from './lampField'
import { advanceLights, Fleet, StreetKit, dark, steel, ivory, type Frame } from './urbanKit'

const green = 0x265b52,
  painted = 0xc7b682
export function streetLamp() {
  const kit = new StreetKit()
  const cast = 0x48535b,
    aluminum = 0xb1b6b2,
    lens = 0xffebc6
  // Keep the base within the pedestrian clearance radius. A bolted shoe,
  // service hatch and ID plate make the mast readable from the sidewalk.
  kit.pole(dark, 0, -0.018, 0, 0.31, 0.138)
  kit.add(new T.CylinderGeometry(0.113, 0.132, 0.53, 10), cast, 0, 0.313, 0)
  kit.pole(steel, 0, 0.557, 0, 0.247, 0.041)
  kit.box(dark, 0.122, 0.3, 0, 0.025, 0.302, 0.112)
  kit.box(steel, 0.137, 0.3, 0, 0.009, 0.266, 0.084)
  for (const side of [-1, 1]) kit.pole(dark, 0.144, 0.3 + 0.107 * side, 0, 0.018, 0.012, 'x')
  kit.add(new T.CylinderGeometry(0.052, 0.107, 7.44, 10), steel, 0, 4.27, 0)
  kit.box(ivory, 0.102, 1.642, 0, 0.009, 0.123, 0.079)
  kit.box(dark, 0.107, 1.678, 0, 0.005, 0.029, 0.067)
  kit.box(0xc28a2f, 0.107, 1.623, 0, 0.005, 0.032, 0.067)
  kit.pole(cast, 0, 7.88, 0, 0.15, 0.238)
  kit.pole(aluminum, 0, 8.013, 0, 0.168, 0.036)
  // Swept tubular arm with a compression brace, then a sealed optical
  // tray below the cast housing. Both levels share the same emitting face.
  const arm = new T.QuadraticBezierCurve3(
    new T.Vector3(0, 7.88, 0),
    new T.Vector3(-1.12, 8.237, 0),
    new T.Vector3(-2.024, 8.216, 0),
  )
  kit.add(new T.TubeGeometry(arm, 6, 0.048, 7), steel, 0, 0, 0)
  kit.pole(cast, 0, 7.21, 0, 0.154, 0.135)
  kit.add(
    new T.CylinderGeometry(0.028, 0.034, 1.63, 7),
    steel,
    -0.658,
    7.68,
    0,
    1,
    1,
    1,
    0.44,
    0,
    0,
    0,
    0.95,
  )
  const { x, y } = emitter
  kit.pole(cast, x + 0.413, y + 0.093, 0, 0.135, 0.324, 'x')
  kit.oval(steel, x + 0.017, y + 0.139, 0, 0.974, 0.214, 0.495, 0.37)
  kit.pole(dark, x + 0.239, y + 0.238, 0, 0.102, 0.066)
  kit.pole(0x9ba3a7, x + 0.239, y + 0.282, 0, 0.095, 0.026)
  kit.add(new T.CylinderGeometry(0.5, 0.46, 0.07, 12), cast, x, y + 0.069, 0, 0.96, 1, 0.476)
  kit.add(new T.CylinderGeometry(0.5, 0.5, 0.02, 12), aluminum, x, y + 0.027, 0, 0.86, 1, 0.408)
  for (const s of [-1, 1]) {
    kit.box(dark, x, y + 0.016, s * 0.079, 0.603, 0.014, 0.14)
    kit.box(lens, x, y, s * 0.079, 0.573, 0.031, 0.12, 0.3, 1)
  }
  const far = new StreetKit()
  far.box(steel, 0, 3.96, 0, 0.135, 8.08, 0.135)
  far.box(steel, -1.03, 8.047, 0, 2.17, 0.1, 0.1, 0.45, 0, 0, 0, -0.16)
  far.box(cast, x, y + 0.127, 0, 0.94, 0.174, 0.441)
  far.box(lens, x, y, 0, 0.72, 0.08, 0.344, 0.3, 1)
  return new Fleet('Streetlights', kit, 520, true, far)
}

function signal(phase: number) {
  const g = new StreetKit()
  const yellow = 0xeaa536
  g.pole(steel, 0, 0.22, 0, 0.41, 0.59)
  g.pole(steel, 0, 3.58, 0, 0.23, 6.46)
  g.pole(steel, 0, 6.82, 0, 0.31, 0.105)
  for (const y of [3.19, 3.62]) {
    g.pole(dark, 0, y, 0, 0.259, 0.202)
    for (const d of [-0.075, 0.075]) g.pole(steel, 0, y + d, 0, 0.271, 0.035)
  }
  g.pole(steel, -2.88, 6.23, 0, 0.13, 6.08, 'x')
  g.box(steel, -1.48, 5.91, 0, 3.11, 0.09, 0.09, 0.37, 0, 0, 0, -0.21)
  for (const x of [-3.13, -5.57]) {
    g.box(yellow, x, 5.52, 0, 0.52, 1.38, 0.13)
    g.box(dark, x, 5.51, 0.128, 0.46, 1.31, 0.19)
    for (let i = 0; i < 3; i++) {
      const y = 5.51 + (1 - i) * 0.407
      g.pole(0x101017, x, y, 0.217, 0.37, 0.09, 'z')
      g.pole([0xff2007, 0xffac04, 0x0af580][i], x, y, 0.264, 0.294, 0.013, 'z', 3 + i + phase * 3)
      g.box(dark, x, y + 0.184, 0.345, 0.39, 0.033, 0.24)
    }
  }
  g.box(yellow, 0, 2.55, 0.21, 0.49, 0.52, 0.29)
  g.box(0x14151b, 0, 2.55, 0.366, 0.453, 0.46, 0.035)
  for (let i = 0; i < 4; i++)
    g.box(
      0xf26835,
      -0.07 + i * 0.044,
      2.55,
      0.391,
      0.031,
      0.19 + (1 - Math.abs(i - 1.5)) * 0.05,
      0.42,
      2,
    )
  g.box(0xf26835, -0.024, 2.46, 0.391, 0.161, 0.099, 0.009, 0.42, 2)
  g.box(yellow, 0, 1.12, 0.111, 0.195, 0.31, 0.16)
  g.pole(steel, 0, 1.1, 0.216, 0.117, 0.05, 'z')
  return new Fleet('Traffic and pedestrian signals', g, 420, true)
}

function hydrant() {
  const g = new StreetKit()
  const paint = 0xf0ae17
  g.pole(dark, 0, 0.039, 0, 0.38, 0.09)
  g.pole(paint, 0, 0.4, 0, 0.26, 0.71)
  for (const height of [0.21, 0.61, 0.73]) g.pole(paint, 0, height, 0, 0.327, 0.05)
  g.oval(paint, 0, 0.761, 0, 0.274, 0.202, 0.274)
  g.pole(steel, 0, 0.865, 0, 0.07, 0.076)
  g.pole(paint, 0, 0.467, 0, 0.17, 0.47, 'z')
  for (const s of [-1, 1]) g.pole(dark, 0, 0.467, s * 0.24, 0.183, 0.051, 'z')
  g.pole(paint, -0.136, 0.435, 0, 0.23, 0.21, 'x')
  g.pole(steel, -0.25, 0.435, 0, 0.228, 0.055, 'x')
  return new Fleet('Hydrants', g, 172)
}
function bench() {
  const g = new StreetKit()
  for (const s of [-1, 1]) {
    g.box(dark, 0, 0.2, s * 0.65, 0.43, 0.44, 0.075)
    g.box(dark, 0.241, 0.66, s * 0.65, 0.05, 0.6, 0.066, 0.46, 0, 0, 0, -0.145)
    g.box(dark, 0, 0.64, s * 0.65, 0.53, 0.043, 0.064)
    g.box(dark, -0.216, 0.51, s * 0.65, 0.043, 0.26, 0.059)
  }
  for (let i = 0; i < 5; i++)
    g.box(i % 2 ? 0xa06b4a : 0x8c5631, -0.204 + i * 0.098, 0.441, 0, 0.085, 0.058, 1.8)
  for (let i = 0; i < 4; i++)
    g.box(
      i % 2 ? 0x945b36 : 0xaa7344,
      0.216 + i * 0.014,
      0.574 + i * 0.095,
      0,
      0.043,
      0.081,
      1.8,
      0.61,
      0,
      0,
      0,
      -0.145,
    )
  return new Fleet('Wood slat benches', g, 185, true)
}
function bin() {
  const g = new StreetKit()
  basket(g)
  return new Fleet('Litter baskets', g, 163)
}
function shelter() {
  const g = new StreetKit()
  for (const s of [-1, 1]) {
    for (const x of [-0.72, 0.72]) g.box(green, x, 1.204, s * 1.83, 0.082, 2.52, 0.085)
    g.box(0x839eaa, 0.7, 1.42, 0.91 * s, 0.048, 1.88, 1.79, 0.13)
    g.box(0x496a74, 0.1, 1.41, 1.83 * s, 1.11, 1.78, 0.035, 0.16)
    g.box(steel, 0.2, 0.234, s * 0.71, 0.12, 0.48, 0.08)
  }
  g.box(green, 0.7, 1.28, 0, 0.085, 2.43, 0.085)
  g.box(steel, 0.2, 0.472, 0, 0.49, 0.09, 2.48)
  g.box(painted, 0.65, 1.46, 1.04, 0.088, 0.82, 0.59)
  for (let i = 0; i < 8; i++) g.box(dark, 0.59, 1.71 - 0.067 * i, 1.04, 0.05, 0.009, 0.489)
  g.box(green, 0, 2.42, 0, 2.09, 0.184, 4.22)
  g.box(steel, 0, 2.54, 0, 1.97, 0.07, 4.08)
  g.box(0xfff4d9, -0.53, 2.321, 0, 0.12, 0.043, 2.85, 0.37, 1)
  g.pole(steel, -0.75, 1.54, 2.42, 0.064, 3.19)
  g.box(0x21508c, -0.75, 2.73, 2.42, 0.58, 0.731, 0.055)
  g.box(0xedd653, -0.75, 2.987, 2.46, 0.581, 0.212, 0.01)
  g.box(ivory, -0.75, 2.66, 2.46, 0.315, 0.211, 0.012)
  g.box(dark, -0.75, 2.68, 2.47, 0.238, 0.108, 0.012)
  return new Fleet('Transit shelters', g, 290, true)
}

function meter() {
  const g = new StreetKit()
  g.box(0x323a42, 0, 0.63, 0, 0.36, 1.36, 0.28)
  g.box(0x245991, 0, 1.28, 0, 0.45, 0.56, 0.358)
  g.box(dark, -0.235, 1.31, 0, 0.024, 0.241, 0.29)
  g.box(0xb1ddd2, -0.252, 1.337, 0, 0.013, 0.139, 0.232, 0.23, 0.6)
  g.box(painted, -0.19, 0.931, 0, 0.06, 0.06, 0.179)
  return new Fleet('Parking kiosks', g, 142)
}
function grate() {
  const g = new StreetKit()
  g.box(0x161c20, 0, 0.002, 0, 0.412, 0.04, 0.63)
  for (let i = 0; i < 9; i++) g.box(0x485157, 0, 0.026, -0.284 + i * 0.07, 0.405, 0.015, 0.031)
  return new Fleet('Storm drains', g, 93)
}
function utility() {
  const g = new StreetKit()
  g.box(0x77766e, 0, 0.056, 0, 0.711, 0.259, 0.981)
  g.box(0x7f8c80, 0, 0.85, 0, 0.591, 1.415, 0.899)
  g.box(0x657368, 0, 1.55, 0, 0.622, 0.059, 0.935)
  g.box(steel, -0.308, 0.942, 0, 0.026, 1.14, 0.789)
  for (let k = 0; k < 7; k++) g.box(0x38483f, -0.324, 1.233 - 0.033 * k, 0, 0.012, 0.012, 0.579)
  g.box(0xe6bf48, -0.326, 0.87, 0, 0.018, 0.167, 0.222)
  return new Fleet('Utility cabinets', g, 145)
}

export function furniture(
  scene: T.Scene,
  roads: Road[],
  walks: Road[],
  buildings: Building[],
  baskets: Basket[],
) {
  const lights = streetLamp(),
    benches = bench(),
    bins = bin(),
    hydrants = hydrant(),
    bus = shelter(),
    parking = meter(),
    drains = grate(),
    cabinets = utility()
  const mast = new StreetKit()
  mast.pole(steel, 0, 1.46, 0, 0.071, 3.04)
  mast.pole(dark, 0, 2.96, 0, 0.091, 0.087)
  mast.box(steel, 0, 3.004, 0, 0.21, 0.047, 0.052)
  mast.pole(steel, 0, 3.405, 0, 0.088, 0.104)
  mast.box(steel, 0, 3.811, 0, 0.168, 0.042, 0.047)
  const posts = new Fleet('Street name posts', mast, 390)
  const signals = [signal(0), signal(1)]
  const all = [posts, lights, benches, bins, hydrants, bus, parking, drains, cabinets, ...signals]
  const plan = curbFixtures(buildings)
  const reserved: (Frame & { radius: number })[] = []
  const gutters: Frame[] = []
  // Use the very same position and facing for the visible basket and
  // the pickup target. Positive lateral offsets are toward the sidewalk.
  function receptacle(p: Frame, sign: number, lift: number, setting: Basket['setting']) {
    bins.place(p, sign, lift)
    baskets.push({
      x: p.x,
      z: p.z,
      y: terrainHeight(p.x, p.z) + lift,
      dx: p.dx * sign,
      dz: p.dz * sign,
      setting,
    })
  }
  scene.userData.curbFixtures = plan
  const names = streetBlades(scene)
  const rand = random(662)
  for (const road of roads) {
    const { width, length, begin, end, frame, name } = road
    const half = width * 0.5
    if (length - begin.inset - end.inset < 17) continue
    for (const sign of [-1, 1]) {
      // Right-hand approach. Looking down local -Z, the curb runs along +X.
      const anchor = sign === 1 ? end : begin
      const pt = (distance: number, side: number) =>
        frame(sign === 1 ? length - distance : distance, (half + side) * sign)
      const from = anchor.inset,
        to = length - (sign === 1 ? begin : end).inset
      // Reject curb props on an approaching lane after median and junction
      // clipping. Preserve the random stream for every subsequent street.
      const sidewalk = (p: Frame) => pavementKind(p.x, p.z) === 'concrete'
      const place = (group: Fleet, p: Frame, turn = 0) => {
        if (!sidewalk(p)) return
        reserved.push({
          ...p,
          dx: p.dx * sign,
          dz: p.dz * sign,
          radius: group === bus ? 3.6 : group === benches ? 1.25 : 0.55,
        })
        const lift = auroraBridge(road) ? pavementHeight(p.x, p.z) - terrainHeight(p.x, p.z) : 0.15
        if (group === bins) receptacle(p, sign, lift, 'bench')
        else group.place(p, sign, lift, turn)
      }
      if (anchor.name) {
        const corner = pt(from + 4.9, 0.63)
        if (sidewalk(corner)) {
          const node = frame(sign === 1 ? length : 0, 0)
          const across = streetCorners(node, name, node)
          if (anchor.signal) {
            const phase = phaseFor(name)
            signals[phase].place(corner, sign)
          } else if (across) posts.place(corner, sign)
          if (across)
            names.add(
              { ...corner, dx: node.dx, dz: node.dz, name, sign },
              across.name,
              across,
              0.15,
              anchor.signal,
            )
        }
        drains.place(pt(from + 6, -0.34), sign, 0.035)
        const grate = pt(from + 6, 0)
        gutters.push({ ...grate, dx: grate.dx * sign, dz: grate.dz * sign })
        if (rand() > 0.66) place(cabinets, pt(from + 9, 2.42))
      }
      if (to - from < 34) continue
      const transit =
        (name === 'BROAD ST' && length > 125 && sign === -1) ||
        (width > 12 && rand() > 0.88 && to - from > 62)
      if (transit) place(bus, pt(from + 19, 1.73))
      if (transit && name === 'BROAD ST') {
        const stop = pt(from + 25.1, 0.49)
        if (sidewalk(stop)) receptacle(stop, sign, 0.15, 'stop')
      }
      if (rand() > 0.42) place(hydrants, pt(from + 12, 0.47))
      if (rand() > 0.6) place(parking, pt(from + 27, 0.51))
      if (rand() > 0.49 || name === 'BROAD ST') {
        place(benches, pt(to - 13, 0.54), Math.PI)
        place(bins, pt(to - 11.2, 0.5))
      }
      for (let d = from + 32; d < to - 16; d += 34.5) place(lights, pt(d, 0.56))
    }
  }
  const post = new StreetKit()
  post.pole(dark, 0, 0.391, 0, 0.16, 0.812)
  post.pole(steel, 0, 0.088, 0, 0.242, 0.19)
  post.pole(0xffd29b, 0, 0.837, 0, 0.157, 0.175, 'y', 1)
  post.pole(dark, 0, 0.926, 0, 0.188, 0.073)
  const beacons = new Fleet('Campus walkway bollards', post, 261)
  for (const path of walks) {
    const half = path.width * 0.5
    for (let d = 11; d < path.length - 8; d += 19.5) {
      const sign = rand() > 0.5 ? 1 : -1
      beacons.place(path.frame(d, sign * (half - 0.223)), sign, path.walkLift)
      if (rand() > 0.63)
        benches.place(path.frame(d + 2.2, sign * (half - 0.32)), sign, path.walkLift, Math.PI)
    }
  }
  all.push(beacons)
  // Outside the modeled campus, concrete is shaded directly on the terrain.
  for (const p of plan.lamps) lights.place(p, p.sign, 0)
  for (const p of plan.hydrants) hydrants.place(p, p.sign, 0)
  for (const p of plan.bins) receptacle(p, p.sign, 0, 'street')
  for (const p of plan.crossings) {
    posts.place(p, p.sign, 0)
    names.add(p, p.other, p.across)
  }
  names.finish()
  for (const group of all) group.mount(scene)
  function update(t: number, camera: T.Camera, quality: number) {
    advanceLights(t)
    names.refresh(camera, quality)
    for (const group of all) group.refresh(camera, quality)
  }
  return { update, plan, reserved, gutters }
}
