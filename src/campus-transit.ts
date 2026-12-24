import * as T from 'three'
import { Fabric, V, enamel, glass, graphite, stone, metal, lettering } from './campus-kit.ts'
import { campus } from './campus-sites.ts'
import { terrainHeight } from './world.ts'

function carriage(parent: T.Object3D, c: number, front: boolean) {
  const g = new Fabric(parent)
  g.box(0x474c53, 0, 1.47, 0, 2.36, 0.75, 9.8)
  g.box(enamel, 0, 2.61, 0, 3.02, 2.68, 10.5)
  g.box(0x192937, 0, 3.02, 0, 3.11, 1.2, 10.58, 'pane')
  g.box(c, 0, 2.11, 0, 3.12, 0.31, 10.58)
  g.box(metal, 0, 3.98, 0, 2.62, 0.22, 10.1, 'alloy')
  for (const s of [-1, 1]) {
    for (let j = -4; j <= 4; j += 2) g.box(enamel, s * 1.58, 3, j, 0.105, 1.31, 0.086)
    if (front) {
      g.box(enamel, s * 1.54, 3.52, 4.8, 0.24, 0.1, 0.92)
      g.box(0xffe2b1, s * 0.93, 1.85, 5.27, 0.25, 0.38, 0.088, 'light')
    }
  }
  const built = g.finish()
  for (const mesh of built.children) {
    mesh.userData.campusSolid = false
  }
  return built
}

// SDOT 5th Avenue centerline plus the curved campus approach observed on NAIP.
// Heights are smoothed to a grade, without tracing short undulations of the road surface.
export function monorail(scene: T.Scene) {
  const g = new Fabric(scene)
  g.root.name = 'Monorail guideway'
  g.root.rotation.y = -Math.PI / 6
  const center = new T.CatmullRomCurve3(
    [
      [-62, -83, 45.9],
      [9, -83, 45.9],
      [43, -86, 45.8],
      [69, -84, 45.6],
      [93, -73, 45.2],
      [112, -53, 44.9],
      [125, -24, 44.5],
      [127, 32, 44.3],
      [127, 85, 45.8],
      [127, 159, 47.1],
      [135, 203, 47.6],
      [157, 230, 48.2],
      [210, 273, 48.2],
      [370, 411, 47.6],
      [468, 497, 47],
      [663, 668, 46],
      [761, 753, 45.8],
      [859, 839, 45.6],
      [890, 876, 45.2],
      [918, 921, 44.8],
      [945, 970, 44.4],
    ].map(([x, z, y]) => V(x, y, z)),
  )
  center.arcLengthDivisions = 800
  const length = center.getLength()
  function local(distance: number, offset: number) {
    const u = distance / length
    const p = center.getPointAt(u),
      t = center.getTangentAt(u)
    return V(p.x + offset * t.z, p.y, p.z - offset * t.x)
  }
  for (const side of [-1, 1]) {
    const n = Math.ceil(length / 8)
    let from = local(0, side * 2.45)
    for (let i = 1; i <= n; i++) {
      const end = local((length * i) / n, side * 2.45)
      const v = end.clone().sub(from),
        mid = end.clone().lerp(from, 0.5)
      const a = Math.atan2(v.x, v.z),
        tilt = -Math.asin(v.y / v.length())
      g.box(stone, mid.x, mid.y, mid.z, 0.94, 1.51, v.length() + 0.083, 'paint', a, tilt)
      g.box(graphite, mid.x, mid.y + 0.77, mid.z, 1.02, 0.078, v.length() + 0.082, 'alloy', a, tilt)
      from = end
    }
  }
  for (let j = 0; j < 68; j++) {
    const d = (length * (j + 0.5)) / 68
    const v = local(d, 0)
    const base = terrainHeight(0.8660254 * v.x - 0.5 * v.z, 0.5 * v.x + 0.8660254 * v.z)
    const mid = V(v.x, v.y - 3, v.z)
    g.beam(stone, V(v.x, base - 0.8, v.z), mid, 0.87)
    for (const side of [-1, 1])
      g.beam(0xccc8ba, mid, local(d, side * 2.45).add(V(0, -0.68, 0)), 0.67)
  }
  g.finish()

  const deck = new Fabric(scene, campus.station)
  deck.box(stone, 0, 6.23, 0, 65, 1.25, 21)
  deck.box(glass, 0, 8.52, -10, 62, 3.7, 0.52, 'pane')
  deck.box(graphite, 0, 10.62, 0, 65, 0.42, 21)
  deck.box(enamel, 0, 11.2, 0, 65, 0.94, 20)
  for (const s of [-1, 1]) {
    for (let x = -30; x <= 30; x += 6) {
      deck.box(stone, x, 2.68, s * 8.6, 0.53, 15.3, 0.53)
      deck.box(enamel, x, 12.46, s * 4.8, 5.8, 1.6, 9, 'paint', 0, s * 0.14)
    }
    deck.box(0xffc439, 0, 6.88, s * 4.34, 64, 0.057, 0.31)
  }
  deck.box(0x22363c, 0, 8.64, 10, 62, 3.42, 0.41)
  lettering(deck.root, 'SEATTLE CENTER  •  MONORAIL', 0, 8.63, 10.25, 38, 2.7)
  deck.box(glass, -25, 0.48, -0.4, 9.6, 10.28, 18, 'pane')
  deck.finish()

  const cars = [0, 1, 2, 3].map((i) => carriage(g.root, 0xb52426, i === 0 || i === 3))
  return (time: number) => {
    const phase = ((time + 2) % 178) / 89
    const t = Math.max(0, Math.min(1, (1 - Math.abs(phase - 1) - 0.065) / 0.87))
    const head = 22 + (length - 44) * (0.5 - 0.5 * Math.cos(t * Math.PI))
    for (let i = 0; i < cars.length; i++) {
      const distance = head + (1.5 - i) * 10.8
      const frame = cars[i]
      frame.position.copy(local(distance, 2.45))
      const target = local(Math.min(length, distance + 1), 2.45)
      frame.lookAt(g.root.localToWorld(target))
      if (i === 3) frame.rotateY(Math.PI)
    }
  }
}
