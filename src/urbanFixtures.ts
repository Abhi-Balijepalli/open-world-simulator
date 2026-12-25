import { auroraBridge, pavementHeight, pavementKind } from './urbanSurface'
import type { Building } from './buildings'
import { curbFixtures } from './curbFixtures'
import * as T from 'three'
import { random, terrainHeight } from './world'
import type { Road } from './urbanNetwork'
import { phaseFor } from './urbanRoutes'
import {
  advanceLights,
  Fleet,
  StreetKit,
  dark,
  steel,
  ivory,
  heading,
  roadPose,
  type Frame,
} from './urbanKit'

const green = 0x265b52,
  painted = 0xc7b682
function lamp() {
  const kit = new StreetKit()
  kit.pole(dark, 0, 0.2, 0, 0.31, 0.57)
  kit.add(new T.CylinderGeometry(0.058, 0.111, 7.9, 9), steel, 0, 4.3, 0)
  kit.pole(steel, 0, 8.23, 0, 0.16, 0.1)
  kit.box(steel, -1.05, 8.17, 0, 2.35, 0.095, 0.095, 0.36, 0, 0, 0, -0.063)
  kit.box(steel, -0.78, 7.77, 0, 1.77, 0.055, 0.055, 0.4, 0, 0, 0, -0.52)
  kit.oval(steel, -2.34, 8.21, 0, 0.96, 0.23, 0.46)
  kit.box(0xffe6b3, -2.36, 8.12, 0, 0.66, 0.04, 0.36, 0.3, 1)
  const far = new StreetKit()
  far.box(steel, 0, 4.06, 0, 0.123, 8.3, 0.123)
  far.box(steel, -1.05, 8.17, 0, 2.35, 0.11, 0.11)
  far.box(0xffe6b3, -2.36, 8.12, 0, 0.78, 0.126, 0.38, 0.3, 1)
  return new Fleet('Streetlights', kit, 520, true, far)
}

function signal(phase: number) {
  const g = new StreetKit()
  const yellow = 0xeaa536
  g.pole(steel, 0, 0.22, 0, 0.41, 0.59)
  g.pole(steel, 0, 3.58, 0, 0.23, 6.46)
  g.pole(steel, 0, 6.82, 0, 0.31, 0.105)
  for (const y of [3.24, 3.6]) g.box(green, 0, y, 0, 0.265, 0.24, 0.265)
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
  g.pole(green, 0, 0.411, 0, 0.58, 0.874)
  g.pole(dark, 0, 0.84, 0, 0.63, 0.11)
  g.pole(green, 0, 1.045, 0, 0.644, 0.093)
  for (const s of [-1, 1]) g.box(green, 0, 0.9, s * 0.25, 0.15, 0.24, 0.079)
  for (let k = 0; k < 13; k++) {
    const a = (k * Math.PI * 2) / 13
    g.box(dark, 0.29 * Math.cos(a), 0.438, 0.29 * Math.sin(a), 0.022, 0.68, 0.022)
  }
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

// All sign faces fit in one canvas atlas. Labels come from the real
// intersecting centerline, not from an independently maintained place list.
function signs(scene: T.Scene, roads: Road[], extra: string[]) {
  const names = [...new Set([...roads.map((r) => r.name), ...extra])]
  const lookup = new Map(names.map((key, i) => [key, i]))
  const centers: T.Vector3[] = []
  const columns = 10
  const c = document.createElement('canvas')
  const rows = Math.ceil(names.length / columns)
  c.width = columns * 384
  c.height = rows * Math.min(60, Math.floor(4096 / rows))
  const ctx = c.getContext('2d')!
  ctx.scale(c.width / (columns * 512), c.height / (rows * 96))
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 61px Arial'
  names.forEach((name, i) => {
    const x = (i % columns) * 512,
      y = Math.floor(i / columns) * 96
    ctx.fillStyle = '#006245'
    ctx.fillRect(x, y, 512, 96)
    ctx.strokeStyle = ctx.fillStyle = '#ebf3ec'
    ctx.lineWidth = 3
    ctx.strokeRect(x + 7, y + 7, 498, 82)
    const label = name
      .replace(/\b[A-Z]+/g, (w) =>
        /^(N|E|S|W|NE|NW|SE|SW)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase(),
      )
      .replace(/(\d)(ST|ND|RD|TH)/g, (s) => s.toLowerCase())
    ctx.fillText(label, x + 256, y + 50, 458)
  })
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  const g = new T.BufferGeometry()
  const xyz: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const v = new T.Vector3()
  const labels = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0x7c7c7c,
      roughness: 0.63,
    }),
  )
  labels.name = 'Street signs'
  scene.add(labels)
  const previous = new T.Vector3(Infinity, 0, 0)
  let detail = -1
  function add(name: string, p: Frame, sign: number, angle: number, y: number, lift = 0.15) {
    const i = lookup.get(name)!,
      u = (i % columns) / columns,
      t = 1 - Math.floor(i / columns) / rows
    const base = xyz.length / 3
    const origin = roadPose(p, lift)
    centers.push(origin)
    const yaw = heading(p, sign) + angle
    for (const face of [-1, 1])
      for (const b of [0, 1])
        for (const a of [0, 1]) {
          v.set(face * (a - 0.5) * 1.95, y + 0.343 * b, face * 0.135)
            .applyAxisAngle(T.Object3D.DEFAULT_UP, yaw)
            .add(origin)
          xyz.push(v.x, v.y, v.z)
          uv.push(u + a / columns, t - (1 - b) / rows)
        }
    for (const n of [base, base + 4]) indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
  }
  return {
    add,
    finish() {
      g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setIndex(indices)
      g.computeVertexNormals()
      g.computeBoundingSphere()
      g.index!.setUsage(T.DynamicDrawUsage)
    },
    refresh(camera: T.Camera, quality: number) {
      if (detail === quality && previous.distanceToSquared(camera.position) < 625) return
      previous.copy(camera.position)
      detail = quality
      const radius = 390 * [0.5, 0.75, 1, 1.45][quality]
      const index = g.index!
      let count = 0
      for (let i = 0; i < centers.length; i++) {
        if (centers[i].distanceToSquared(previous) > radius * radius) continue
        for (let k = 0; k < 12; k++) index.array[count++] = indices[i * 12 + k]
      }
      // Offshore or above the street detail radius, avoid empty indexed draws.
      labels.visible = count > 0
      g.setDrawRange(0, count)
      if (count) index.needsUpdate = true
    },
  }
}

export function furniture(scene: T.Scene, roads: Road[], walks: Road[], buildings: Building[]) {
  const lights = lamp(),
    benches = bench(),
    bins = bin(),
    hydrants = hydrant(),
    bus = shelter(),
    parking = meter(),
    drains = grate(),
    cabinets = utility()
  const mast = new StreetKit()
  mast.pole(steel, 0, 1.856, 0, 0.065, 3.85)
  for (const y of [3.24, 3.6]) mast.box(green, 0, y, 0, 0.265, 0.24, 0.265)
  const posts = new Fleet('Street name posts', mast, 520)
  const signals = [signal(0), signal(1)]
  const all = [posts, lights, benches, bins, hydrants, bus, parking, drains, cabinets, ...signals]
  const plan = curbFixtures(buildings)
  scene.userData.curbFixtures = plan
  const names = signs(
    scene,
    roads,
    plan.crossings.flatMap((p) => [p.name, p.other]),
  )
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
        const lift = auroraBridge(road) ? pavementHeight(p.x, p.z) - terrainHeight(p.x, p.z) : 0.15
        group.place(p, sign, lift, turn)
      }
      if (anchor.name) {
        const corner = pt(from + 4.9, 0.63)
        if (sidewalk(corner)) {
          if (anchor.signal) {
            const phase = phaseFor(name)
            signals[phase].place(corner, sign)
          } else posts.place(corner, sign)
          names.add(anchor.name, corner, sign, 0, 3.07)
          names.add(name, corner, sign, Math.PI / 2, 3.435)
        }
        drains.place(pt(from + 6, -0.34), sign, 0.035)
        if (rand() > 0.66) place(cabinets, pt(from + 9, 2.42))
      }
      if (to - from < 34) continue
      const transit =
        (name === 'BROAD ST' && length > 125 && sign === -1) ||
        (width > 12 && rand() > 0.88 && to - from > 62)
      if (transit) place(bus, pt(from + 19, 1.73))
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
  for (const p of plan.bins) bins.place(p, p.sign, 0)
  for (const p of plan.crossings) {
    posts.place(p, p.sign, 0)
    names.add(p.other, p, p.sign, 0, 3.07, 0)
    names.add(p.name, p, p.sign, Math.PI / 2, 3.435, 0)
  }
  names.finish()
  for (const group of all) group.mount(scene)
  return (t: number, camera: T.Camera, quality: number) => {
    advanceLights(t)
    names.refresh(camera, quality)
    for (const group of all) group.refresh(camera, quality)
  }
}
