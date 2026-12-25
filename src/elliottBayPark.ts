import * as T from 'three'
import { cos30, eastScale, southScale } from './elevation.ts'
import { paths, streets } from './streets.ts'
import { streetLine } from './urbanNetwork.ts'
import { walkingLane } from './urbanStride.ts'
import { clamp, land, mainland, random, terrainHeight as ground, type Point } from './world.ts'

// The SDOT trail is a bike path, deliberately excluded from car roads.
// These walking links are the separate waterside route in data/paths.json.
const bike = streets
  .filter((s) => s.name === 'ELLIOTT BAY TRL')
  .flatMap((s) => s.points)
  .filter((p) => p.z >= -1700 && p.z < 60)
  .sort((a, b) => a.z - b.z)
const walk = [
  5, 2, 8, 10, 12, 15, 17, 21, 1322, 1324, 5382, 5384, 5387, 5391, 5393, 5395, 5410, 5404, 5400,
  5397, 5398, 5399, 5403, 5409, 5414,
]
  .flatMap((i) => (i === 5399 ? paths[i].slice(0, 5) : paths[i]))
  .sort((a, b) => a.z - b.z)
const coast = mainland
  .filter((p) => p.x < -750 && p.x > -1520 && p.z > -1700 && p.z < 50)
  .sort((a, b) => a.z - b.z)
const start = -1550,
  end = -32
function at(line: Point[], z: number) {
  let a = 0,
    b = line.length - 1
  while (b > a + 1) {
    const i = (a + b) >> 1
    if (line[i].z < z) a = i
    else b = i
  }
  const p = line[a],
    q = line[b]
  return p.x + (q.x - p.x) * clamp((z - p.z) / (q.z - p.z || 1), 0, 1)
}

// Smooth only the surveys of the paths, never a shoreline vertex. The
// triangular kernel removes right-angle kinks at joins between source ways.
function pathAt(line: Point[], z: number) {
  return (
    (at(line, z - 5) +
      2 * at(line, z - 2.5) +
      3 * at(line, z) +
      2 * at(line, z + 2.5) +
      at(line, z + 5)) /
    9
  )
}
const pathRows = Array.from({ length: end - start + 7 }, (_, i) => {
  const z = start + i - 3
  const edge = at(coast, z) + 0.06
  const cycle = Math.max(edge + 10, pathAt(bike, z))
  return {
    cycle,
    foot: clamp(
      z < walk[0].z ? edge + Math.min(18, (cycle - edge) * 0.55) : pathAt(walk, z),
      edge + 5,
      cycle - 5,
    ),
  }
})
function route(z: number) {
  const u = clamp(z - start + 3, 0, pathRows.length - 1.001)
  const i = Math.floor(u),
    d = u - i,
    a = pathRows[i],
    b = pathRows[i + 1]
  return { foot: a.foot + (b.foot - a.foot) * d, cycle: a.cycle + (b.cycle - a.cycle) * d }
}

// Both paths run monotonically south here. Keep the cycle path on the
// landward side of the walking route, even where older survey links converge.
function section(z: number) {
  const edge = at(coast, z) + 0.06
  const { cycle, foot } = route(z)
  const cove = Math.max(0, 1 - ((z + 227) / 76) ** 2, 1 - ((z + 453) / 80) ** 2)
  const gravel = edge + Math.min(foot - edge - 2.4, 2.9 + cove * 13 + Math.sin(z * 0.125) * 0.7)
  const prev = route(z - 1.5),
    next = route(z + 1.5)
  // Adjacent panels use exactly the same end width on a bend.
  const width = (dx: number) => Math.min(1.4, Math.hypot(1, dx / 3))
  const halfWalk = 1.46 * width(next.foot - prev.foot)
  const halfCycle = 1.83 * width(next.cycle - prev.cycle)
  return { z, edge, cycle, foot, gravel, cove, halfWalk, halfCycle }
}

export function elliottPaved(x: number, z: number) {
  if (x < -1430 || x > -727 || z < start || z > end) return false
  const s = section(z)
  return (
    (x > s.edge - 0.4 && x < s.gravel + 0.3) ||
    Math.abs(x - s.foot) < s.halfWalk + 0.18 ||
    Math.abs(x - s.cycle) < s.halfCycle + 0.2
  )
}

// Aerial tree shadow sometimes hides the lawn in the land-cover image.
// Give the near blade renderer a cover value on actual strips of park turf.
export function elliottLawn(x: number, z: number) {
  if (x < -1430 || x > -727 || z < start || z > end) return false
  const s = section(z)
  return (
    x > s.gravel + 0.24 &&
    x < s.cycle + 5.9 &&
    Math.abs(x - s.foot) > s.halfWalk + 0.16 &&
    Math.abs(x - s.cycle) > s.halfCycle + 0.16
  )
}

// Both the pavement and walkers use the same bends, including the
// interpolated sections where path fragments stop at the survey boundary.
function stations() {
  const rows = new Set<number>([start, end])
  for (const line of [walk, bike, coast])
    for (const { z } of line) if (z > start && z < end) rows.add(z)
  for (let z = start; z < end; z += 2) rows.add(z)
  return [...rows].sort((a, b) => a - b)
}

export function elliottWalkers(styles: number) {
  const rand = random(98071)
  const stops = [start, -1344, -1095, -829, -616, -442, -283, -171, end]
  const rows = stations()
  return stops.slice(1).flatMap((last, i) => {
    const first = stops[i]
    const points = [first, ...rows.filter((z) => z > first && z < last), last].map((z) => ({
      x: section(z).foot,
      z,
    }))
    const road = streetLine('Elliott Bay walking path', 2.92, points, 0.024)
    const lane = walkingLane(road, 0.48)
    const { x, z } = road.frame(road.length / 2, 0)
    const bounds = { x, z, r: road.length / 2 + 1 }
    // A common pace on each reach prevents walkers overtaking through
    // each other. The two directions separate and merge at the turn.
    const speed = i === 2 || i === 5 ? 1.93 + rand() * 0.13 : 1.12 + rand() * 0.43
    const count = Math.max(3, Math.round(lane.span / (i < 3 ? 26 : 18)))
    const firstStyle = Math.floor(rand() * styles)
    return Array.from({ length: count }, (_, j) => ({
      lane,
      bounds,
      speed,
      delay: (2 * lane.span * (j + 0.12 + 0.68 * rand())) / count,
      height: 0.91 + rand() * 0.16,
      index: (firstStyle + j) % styles,
      offset: 0,
    }))
  })
}

// Supplement sparse sections with young shade trees. The normal Seattle
// canopy pass applies building and road clearance, wind, bark and all LODs.
export function elliottTrees() {
  const rnd = random(95843),
    rows: number[][] = []
  for (let z = start + 9; z < end; z += 14 + rnd() * 18) {
    const { foot, cycle } = section(z)
    if (cycle - foot < 12 || (z > -1170 && z < -526)) continue
    const x = foot + 5 + (cycle - foot - 10) * rnd()
    if (!land(x, z) || elliottPaved(x, z)) continue
    rows.push([
      Math.round((x * cos30 + z * 0.5) / eastScale),
      Math.round((z * cos30 - x * 0.5) / southScale),
      Math.round(75 + rnd() * 83),
      Math.round(61 + rnd() * 46),
    ])
  }
  return rows
}

// Split each narrow ground ribbon at DEM cell edges and the shared
// diagonal. A chord between raw trail samples would cut through the bank.
function clip(points: Point[], x: number, z: number, bound: number) {
  const out: Point[] = []
  let a = points.at(-1)
  if (!a) return out
  let da = a.x * x + a.z * z - bound
  for (const b of points) {
    const db = b.x * x + b.z * z - bound
    if (da > 0 !== db > 0) {
      const t = da / (da - db)
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
    }
    if (db <= 0) out.push(b)
    a = b
    da = db
  }
  return out
}
const local = (p: Point) => ({
  x: (cos30 * p.x + p.z * 0.5) / eastScale,
  z: (cos30 * p.z - p.x * 0.5) / southScale,
})
const world = (e: number, s: number) => ({
  x: cos30 * e * eastScale - s * 0.5 * southScale,
  z: 0.5 * e * eastScale + cos30 * s * southScale,
})
function surface() {
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    faces: number[] = []
  const tint = new T.Color()
  function panel(a: Point, b: Point, c: Point, d: Point, color: number, light = 1) {
    tint.setHex(color).multiplyScalar(light)
    const polygon = [a, b, c, d].map(local)
    // The Seattle Center 4 m grid meets the city grid along e=-960.
    for (const step of [4, 10]) {
      const poly = step === 4 ? clip(polygon, -1, 0, 960) : clip(polygon, 1, 0, -960)
      if (poly.length < 3) continue
      const xs = poly.map((p) => p.x),
        zs = poly.map((p) => p.z)
      for (let e = Math.floor(Math.min(...xs) / step) * step; e < Math.max(...xs); e += step) {
        const column = clip(clip(poly, 1, 0, e + step), -1, 0, -e)
        for (let s = Math.floor(Math.min(...zs) / step) * step; s < Math.max(...zs); s += step) {
          const cell = clip(clip(column, 0, 1, s + step), 0, -1, -s)
          if (cell.length < 3) continue
          for (const side of [1, -1]) {
            const part = clip(cell, side, side, side * (e + s + step))
            if (part.length < 3) continue
            const k = positions.length / 3
            for (const q of part) {
              const { x, z } = world(q.x, q.z)
              positions.push(x, ground(x, z) + 0.024, z)
              const tone =
                1 + 0.08 * Math.sin(0.069 * z + 0.14 * x) + 0.07 * Math.cos(0.27 * z - 0.071 * x)
              colors.push(tint.r * tone, tint.g * tone, tint.b * tone)
              uv.push(x, z)
            }
            for (let i = 1; i < part.length - 1; i++) faces.push(k, k + i, k + i + 1)
          }
        }
      }
    }
  }
  function mesh(name: string, map?: T.Texture) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(faces)
    g.computeVertexNormals()
    const m = new T.Mesh(
      g,
      new T.MeshLambertMaterial({
        map: map ?? null,
        vertexColors: true,
        emissive: map ? 0x77766b : 0,
        emissiveMap: map ?? null,
        emissiveIntensity: 0.58,
      }),
    )
    m.name = name
    m.userData.terrain = true
    m.receiveShadow = true
    return m
  }
  return { panel, mesh }
}

// One shared tuft of arching shore grass with four clustered flowers.
// Per-plant height, rotation and tint vary without allocating more meshes.
function beachPlants() {
  const rand = random(982),
    points: number[] = [],
    colors: number[] = [],
    faces: number[] = []
  const vertex = (x: number, y: number, z: number, color: number) => {
    points.push(x, y, z)
    const c = new T.Color(color)
    colors.push(c.r, c.g, c.b)
    return points.length / 3 - 1
  }
  for (let i = 0; i < 32; i++) {
    const a = i * 2.4 + rand() * 0.44,
      c = Math.cos(a),
      s = Math.sin(a),
      r = 0.18 + rand() * 0.78
    const blade = (out: number, side: number, y: number, color: number) =>
      vertex(c * out - s * side, y, c * side + s * out, color)
    const h = 1.08 - 0.43 * r + 0.15 * rand()
    const w = 0.035 + rand() * 0.047
    const k = blade(r * 0.14, 0, -0.11, 0x394125)
    const tint = rand() > 0.55 ? 0x798e44 : 0x62783b
    blade(r * 0.42, -w, h * 0.59, tint)
    blade(r * 0.42, w, h * 0.56, tint)
    blade(r, 0, h * (1 - 0.4 * r), 0xc2bf6c)
    faces.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4 + rand(),
      x = 0.33 * Math.cos(a),
      z = 0.33 * Math.sin(a),
      y = 0.82 + rand() * 0.41
    const stem = vertex(x * 0.3, 0.1, z * 0.3, 0x525e2e)
    vertex(x - 0.022, y, z, 0x99a74d)
    vertex(x + 0.022, y, z + 0.013, 0x99a74d)
    faces.push(stem, stem + 1, stem + 2)
    const center = vertex(x, y, z, 0xf8b334)
    for (let j = 0; j < 7; j++) {
      const t = (j * Math.PI * 2) / 7
      const petal = (angle: number, d: number, h: number) =>
        vertex(x + d * Math.cos(angle), y + h, z + d * Math.sin(angle), i % 2 ? 0xffb250 : 0xff90c5)
      const tip = petal(t, 0.147, 0.045)
      petal(t + 0.41, 0.096, 0.041)
      petal(t - 0.41, 0.096, 0.041)
      faces.push(center, tip, tip + 1, center, tip + 2, tip)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}
function instances(geometry: T.BufferGeometry, name: string) {
  const matrix: T.Matrix4[] = [],
    colors: T.Color[] = []
  function put(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw: number,
    color: number,
    pitch = 0,
  ) {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ'))
    matrix.push(m.scale(new T.Vector3(w, h, d)).setPosition(x, y, z))
    colors.push(new T.Color(color))
  }
  function mesh() {
    const leaves = !!geometry.attributes.color
    const m = new T.InstancedMesh(
      geometry,
      new T.MeshLambertMaterial({
        vertexColors: leaves,
        side: leaves ? T.DoubleSide : T.FrontSide,
      }),
      matrix.length,
    )
    matrix.forEach((v, i) => {
      m.setMatrixAt(i, v)
      m.setColorAt(i, colors[i])
    })
    m.name = name
    m.receiveShadow = true
    return m
  }
  return { put, mesh }
}

export function elliottBayPark(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'Centennial and Myrtle Edwards parks'
  const material = scene.children.find((m) => m.name === '3DEP city') as
    T.Mesh<T.BufferGeometry, T.MeshLambertMaterial> | undefined
  const maps = material?.material.userData.terrainSurface
  const turf = surface(),
    trail = surface()
  const rock = instances(new T.IcosahedronGeometry(1, 0), 'Elliott Bay riprap')
  const wood = instances(new T.BoxGeometry(), 'Elliott Bay trail furniture')
  const logs = instances(
    new T.CylinderGeometry(0.78, 1, 1, 7).rotateX(Math.PI / 2),
    'Weathered beach logs',
  )
  const flowers = instances(beachPlants(), 'Myrtle Edwards pollinator banks')
  const rnd = random(95501)
  const stone = [0x766d5e, 0x68665e, 0x87837b, 0x5d5b54, 0x958875, 0x71665e]
  // Include each shoreline bend. Adjacent two-metre strips share their
  // widths at the joins. The cycle lane alternates four-metre dashes.
  let a = section(start)
  for (const z of stations()) {
    if (z - a.z < 0.04) continue
    const b = section(z)
    let x = a.edge,
      y = b.edge
    function strip(next: number, last: number, color: number, lawn = false, light = 1) {
      const surface = lawn ? turf : trail
      surface.panel({ x, z: a.z }, { x: y, z }, { x: last, z }, { x: next, z: a.z }, color, light)
      x = next
      y = last
    }
    const grass = maps?.grass ? 0xe9ffb4 : 0x799649
    const light = 1.34
    strip(a.gravel, b.gravel, a.cove > 0.08 ? 0xe4c49a : 0xb3a797)
    strip(a.foot - a.halfWalk, b.foot - b.halfWalk, grass, true, light)
    strip(a.foot + a.halfWalk, b.foot + b.halfWalk, 0xf5eee2, false, 1.42)
    strip(a.cycle - a.halfCycle, b.cycle - b.halfCycle, grass, true, light * 1.14)
    const paint = Math.floor((a.z + start) / 4) % 2 === 0
    if (paint) {
      strip(a.cycle - 0.061, b.cycle - 0.061, 0x787c7b)
      strip(a.cycle + 0.061, b.cycle + 0.061, 0xffd367, false, 2.4)
    }
    strip(a.cycle + a.halfCycle, b.cycle + b.halfCycle, 0xa5a6a3)
    strip(a.cycle + 6, b.cycle + 6, grass, true, light)
    a = b
  }
  root.add(
    turf.mesh('Elliott Bay lawns', maps?.grass),
    trail.mesh('Elliott Bay paths and gravel', maps?.paving),
  )

  for (let z = start; z < end; z += 0.7 + rnd() * 0.8) {
    const { edge, gravel, cove } = section(z)
    const y = ground(edge, z)
    const color = () => stone[Math.floor(rnd() * stone.length)]
    // Key large angular blocks into the exposed sea wall. Shorter stones
    // continue above the high-water line with gaps at the beach coves.
    const r = 0.69 + rnd() * 0.44
    rock.put(edge + 0.2, 0.47 * y, z, r, y * 0.69, r * 1.28, rnd() * 3.14, color(), rnd() * 0.32)
    if (rnd() > cove * 0.84) {
      const x = edge + 0.28 + rnd() * 1.36
      rock.put(
        x,
        ground(x, z) - 0.16,
        z,
        r * 0.93,
        r * 0.68,
        r * 0.78,
        rnd() * 3.14,
        color(),
        rnd(),
      )
    }
    if (cove > 0.45 && gravel - edge > 6 && rnd() < 0.11) {
      const x = edge + 3 + rnd() * (gravel - edge - 5)
      const length = 2.4 + rnd() * 3.8
      const angle = Math.atan((at(coast, z + 3) - at(coast, z - 3)) / 6) + (rnd() - 0.5) * 0.45
      const dx = Math.sin(angle) * length * 0.5,
        dz = Math.cos(angle) * length * 0.5
      const lo = ground(x - dx, z - dz),
        hi = ground(x + dx, z + dz)
      const radius = 0.13 + 0.17 * rnd()
      logs.put(
        x,
        (lo + hi) / 2 + radius * 0.48,
        z,
        radius,
        radius,
        length,
        angle,
        0xa79276,
        Math.atan((lo - hi) / length),
      )
    }
  }

  // Slatted benches face Elliott Bay. Embed the two footings separately
  // where the path drops toward a cove.
  for (let z = start + 16; z < end; z += 57 + rnd() * 31) {
    const s = section(z)
    const x = s.foot - 3.2
    if (x < s.edge + 1.8 || !land(x, z)) continue
    const angle = Math.atan((section(z + 2).foot - section(z - 2).foot) / 4)
    const dx = Math.sin(angle),
      dz = Math.cos(angle),
      y = ground(x, z)
    for (const side of [-0.79, 0.79]) {
      const px = x + dx * side,
        pz = z + dz * side
      const footing = ground(px, pz) - 0.29
      wood.put(px, (y + 0.44 + footing) / 2, pz, 0.44, y + 0.44 - footing, 0.15, angle, 0x4c4b45)
      wood.put(px + dz * 0.2, y + 0.69, pz - dx * 0.2, 0.067, 0.59, 0.075, angle, 0x373d40)
    }
    for (let i = 0; i < 4; i++) {
      const u = (i - 1.5) * 0.145
      wood.put(x + dz * u, y + 0.47, z - dx * u, 0.13, 0.082, 2.2, angle, 0xaa7646)
      wood.put(
        x + dz * 0.15,
        y + 0.61 + 0.104 * i,
        z - dx * 0.15,
        0.052,
        0.094,
        2.2,
        angle,
        0x95653f,
      )
    }
  }
  // The restored coves have split-rail rope barriers around the beach
  // planting, with frequent gaps for the paths down to the gravel.
  for (const centre of [-453, -227]) {
    for (const offset of [-50, -22, 13, 40]) {
      let previous: T.Vector3 | undefined
      for (let j = 0; j < 8; j++) {
        const z = centre + offset + 2.25 * j
        const { foot } = section(z)
        const x = foot - 2.7,
          y = ground(x, z)
        wood.put(x, y + 0.32, z, 0.104, 1.06, 0.104, 0.2, 0xba9062)
        const p = new T.Vector3(x, y + 0.74, z)
        if (previous) {
          const delta = p.clone().sub(previous),
            mid = previous.clone().lerp(p, 0.5)
          const angle = Math.atan2(delta.x, delta.z)
          wood.put(
            mid.x,
            mid.y,
            mid.z,
            0.03,
            0.033,
            delta.length(),
            angle,
            0xc9ad7b,
            -Math.atan2(delta.y, Math.hypot(delta.x, delta.z)),
          )
        }
        previous = p
        for (let i = 0; i < 6; i++) {
          const px = x - 0.25 - rnd() * 1.62,
            pz = z + rnd() * 1.97
          const height = 0.19 + rnd() * 0.34
          const py = ground(px, pz)
          flowers.put(
            px,
            py,
            pz,
            height * 0.81,
            height,
            height * 0.96,
            rnd() * 3,
            [0xffface, 0xf5f6e9, 0xceedcb, 0xffdeca][i % 4],
          )
        }
      }
    }
  }
  const bank = rock.mesh(),
    seats = wood.mesh(),
    driftwood = logs.mesh(),
    beds = flowers.mesh()
  root.add(bank, seats, driftwood, beds)
  root.userData.updateTerrain = (eye: T.Vector3, quality: number) => {
    const z = clamp(eye.z, start, end)
    const d = Math.hypot(eye.x - at(coast, z), eye.z - z, eye.y - 5)
    root.visible = d < [780, 1200, 1620, 2600][quality]
    seats.visible = driftwood.visible = d < [300, 460, 650, 900][quality]
    beds.visible = d < [75, 100, 145, 200][quality] && eye.z > -725 && eye.z < 30
  }
  scene.add(root)
}
