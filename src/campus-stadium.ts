import * as T from 'three'
import { Fabric, V, graphite, metal } from './campus-kit.ts'
import { campus } from './campus-sites.ts'
import { random, terrainHeight } from './world.ts'

// Construction phase, fall 2026. The 2021 survey records the predecessor's
// grading, not the new steel. All heights are relative to the old field.
const earthTint = 0xa99278
const cream = 0xe0dfd2,
  web = 0xb2b5ae,
  rebar = 0x754f3f,
  orange = 0xc96a34,
  rubber = 0x252829
function grade(x: number, z: number) {
  const p = campus.stadium
  return terrainHeight(p.x + 0.866025404 * x - z * 0.5, p.z + x * 0.5 + 0.866025404 * z) - p.base
}
function floor(x: number, z: number) {
  const margin = Math.min(1, Math.max(0, (x - 59) / 5, (-x - 69) / 5, (Math.abs(z) - 36) / 6))
  return Math.max(0.24, grade(x, z) + 0.14 + margin * 0.48)
}

// Precast risers with step aisles, exposed rakers and unfilled terrace
// openings. The northern service frame follows the lower side of the bowl.
function terrace(g: Fabric, side: number) {
  const upper = 8.82
  const front = 39.6
  const z = (run: number) => side * run
  const width = 116
  const south = side === 1
  const tone = [0xbbbab3, 0xc4c1bb, 0xbcbebf, 0xc5c5c1]
  const deck = V(0, upper, z(59.7))
  g.box(0x767c7a, deck.x, deck.y - 0.27, deck.z, width + 1, 0.54, 11.6)
  g.box(0xa3a399, 0, upper - 0.023, z(59.7), width + 0.74, 0.12, 11.51)
  g.box(0x83847f, 0, 0.37, z(front + 0.46), width, 2.22, 0.9)
  g.box(0x535451, 0, 0.43, z(front - 0.11), width, 0.37, 0.39)
  for (let j = 0; j < 16; j++) {
    const v = front + j * 0.905
    const y = 1.78 + j * 0.437
    g.box(tone[(j + (south ? 1 : 0)) % 4], 0, y - 0.256, z(v + 0.455), width, 0.51, 0.925)
    g.box(0x818583, 0, y - 0.386, z(v - 0.015), width, 0.11, 0.052)
    for (const x of [-48, -24, 0, 24, 48]) {
      g.box(0xa6a9a5, x, y + 0.101, z(v + 0.673), 1.91, 0.216, 0.46)
    }
  }
  for (let j = 0; j <= 16; j++) {
    const x = -58 + j * 7.25
    g.beam(0x83847c, V(x, 1.02, z(front)), V(x, 7.98, z(54.45)), 0.79, 'paint', 0.48)
    g.box(0x9fa09e, x, 3.67, z(53.81), 0.61, 9.56, 0.85)
    g.box(0xb2b1a9, x, 3.67, z(63.89), 0.62, 9.57, 0.8)
    g.box(web, x, 7.98, z(59), 0.45, 0.61, 11, 'alloy')
    if (!south && j % 3 === 0) g.box(0x848886, x, 3.71, z(59.1), 0.46, 9.42, 10.2)
  }
  for (const x of [-48, -24, 0, 24, 48]) {
    for (let j = 0; j < 3; j++) {
      const a = front + 1.1 + 4.55 * j
      const b = a + 3.73
      const h = (v: number) => 2.66 + (v - front) * 0.483
      g.beam(metal, V(x, h(a), z(a)), V(x, h(b), z(b)), 0.059, 'alloy')
      for (const v of [a, b]) g.box(graphite, x, h(v) - 0.61, z(v), 0.081, 1.22, 0.081)
    }
  }
  // Side retaining walls and short return walls at each end of the pitch.
  for (const end of [-1, 1]) {
    g.box(0x9d9e97, 61.15 * end, 3.06, z(49.56), 5.43, 10.46, 16.4)
    g.box(0x6b7371, 61.15 * end, 8.33, z(49.56), 5.51, 0.18, 16.6)
    for (let j = 0; j < 5; j++)
      g.box(rebar, 59.11 * end, 8.54, z(43 + j * 0.27), 0.09, 1.38, 0.09, 'alloy')
  }
  // Higher east-bank grade meets the last south bay at a concrete landing.
  if (south) {
    g.box(0xacaba4, 55, 5.63, 50.29, 7.65, 3.43, 6.91)
    for (const u of [51.33, 54.98, 58.55]) g.box(rebar, u, 7.91, 46.94, 0.09, 1.21, 0.095)
    for (const h of [7.91, 8.38]) g.box(0xb69161, 54.94, h, 46.94, 7.36, 0.11, 0.09)
  }
  // Neck-high temporary rail with wood rails and spaced steel uprights.
  for (let k = -18; k <= 18; k++) {
    g.box(rebar, k * 3.19, 9.37, z(65), 0.08, 1.19, 0.08)
    if (k < 18)
      for (const level of [9.31, 9.84])
        g.box(0xb08a60, k * 3.19 + 1.59, level, z(65), 3.2, 0.132, 0.09)
  }
}

// Tapered, cream steel brackets spring from each bearing line toward a
// pointed crown. The leading edge of the south canopy is 14.02 m forward.
function frame(g: Fabric, side: number) {
  const south = side > 0
  const line = side * 55.1
  const lead = line - side * (south ? 14.02 : 9.86)
  const tail = side * 64.7
  const span = Math.abs(tail - lead)
  const h = (z: number) => 17.68 + (55.1 - Math.abs(z)) * 0.046
  const panel = 7.25
  for (let j = 0; j <= 16; j++) {
    const x = -58 + j * panel
    g.ring(cream, 12.72, 0.335, 0.36, 7.84, 'paint', x, line, 12)
    g.ring(0x999990, 9.06, 0.54, 0.54, 0.45, 'paint', x, line, 10)
    g.ring(web, 16.18, 0.43, 0.42, 0.46, 'paint', x, line, 12)
    g.beam(cream, V(x, h(lead) - 0.36, lead), V(x, h(tail) - 0.36, tail), 0.88, 'paint', 0.29)
    for (const y of [-0.77, 0.08]) {
      g.beam(cream, V(x, h(lead) + y, lead), V(x, h(tail) + y, tail), 0.13, 'paint', 0.76)
    }
    for (const s of [-1, 1]) {
      const p = (u: number, y: number) => V(x + s * u, y, line)
      g.beam(cream, p(0.05, 15.34), p(0.63, 16.28), 0.39, 'paint', 0.44)
      g.beam(cream, p(0.56, 16.23), p(1.83, 16.92), 0.33, 'paint', 0.44)
      g.beam(cream, p(1.77, 16.9), p(3.63, 17.35), 0.25, 'paint', 0.44)
    }
    if (j === 16) continue
    const xc = x + panel / 2
    // The bare framing remains visible over the ends and the press box.
    const covered = south ? j > 0 && j < 14 : j > 1 && j < 14
    if (covered) {
      const mid = (lead + tail) / 2
      g.box(
        j % 3 === 1 ? 0xcbcbc0 : 0xc0c3bd,
        xc,
        h(mid) + 0.22,
        mid,
        panel - 0.05,
        0.2,
        span,
        'paint',
        0,
        side * 0.046,
      )
    }
    for (let i = 0; i <= 6; i++) {
      const z = lead + ((tail - lead) * i) / 6
      g.box(i === 0 ? cream : web, xc, h(z) - 0.16, z, panel, i === 0 ? 0.59 : 0.29, 0.21)
    }
    if (j % 4 === 0 || !covered) {
      g.beam(0x92998e, V(x, h(lead) - 0.2, lead), V(x + panel, h(tail) - 0.2, tail), 0.068, 'alloy')
      g.beam(0x92998e, V(x + panel, h(lead) - 0.2, lead), V(x, h(tail) - 0.2, tail), 0.068, 'alloy')
    }
  }
  if (south) return
  // Press-box deck and unfinished glazing bays.
  g.box(0x666c6a, 0, 11.04, -60.28, 36.4, 0.59, 9.76)
  g.box(0xadb1a8, 0, 15.75, -60.28, 36.51, 0.38, 9.99)
  for (let k = -6; k <= 6; k++) {
    g.box(cream, k * 2.94, 12.3, -56, 0.24, 6.91, 0.23)
    g.box(web, k * 2.94, 12.3, -64, 0.23, 6.91, 0.23)
    if (k < 6 && k % 3 !== 0) g.box(0x506069, k * 2.94 + 1.47, 13.42, -63.9, 2.77, 4.2, 0.18)
  }
}

// Crawler crane aligned up the east access lane. Rigid chords, alternating
// diagonals, hoist line and hook form a single batched silhouette.
function crane(g: Fabric) {
  const x = 44,
    z = -21,
    y = floor(x, z)
  for (const s of [-1, 1]) {
    g.box(rubber, x + s * 2.04, y + 0.62, z, 1.03, 1.26, 8.3)
    for (let k = 0; k < 13; k++)
      g.box(0x424441, x + s * 2.09, y + 1.21, z - 3.89 + k * 0.64, 1.06, 0.19, 0.15)
  }
  g.ring(0x555754, y + 1.5, 2.23, 2.23, 0.63, 'alloy', x, z, 16)
  g.box(0xc0973b, x, y + 2.68, z, 4.44, 1.83, 6.41)
  g.box(cream, x - 1.7, y + 3.37, z + 2.86, 1.63, 2.74, 2.58)
  g.box(0x2d4752, x - 1.7, y + 3.89, z + 3.01, 1.68, 1.48, 2.44, 'pane')
  for (let j = 0; j < 3; j++) g.box(0x444539, x, y + 2.81 + j * 0.5, z - 3.55, 4.94, 0.46, 1.81)
  const center = V(x, y + 3.21, z + 1.84)
  const end = V(x + 3, 42.4, z + 25.5)
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]
  function point(k: number, j: number) {
    const [u, v] = corners[k % 4]
    return center
      .clone()
      .lerp(end, j / 16)
      .add(V(u * 1.02, v * 0.52, -v * 0.81))
  }
  for (let k = 0; k < 4; k++) {
    g.beam(0x353e44, point(k, 0), point(k, 16), 0.121, 'alloy')
    for (let j = 0; j < 16; j++) {
      const flip = j % 2
      g.beam(0x454e50, point(k + flip, j), point(k + 1 - flip, j + 1), 0.085, 'alloy', 0.08)
      if (j % 3 === 0) g.beam(graphite, point(k, j), point(k + 1, j), 0.069)
    }
  }
  for (const s of [-1, 1]) {
    const apex = V(x + s * 1.35, y + 12.39, z - 3.14)
    g.beam(graphite, V(x + s * 1.54, y + 3.2, z - 0.6), apex, 0.15)
    g.beam(graphite, V(x + s * 1.54, y + 3.2, z - 4.36), apex, 0.098)
    g.beam(graphite, apex, point(s > 0 ? 2 : 3, 16), 0.052)
    const head = V(end.x + s * 0.29, end.y, end.z)
    g.beam(0x2b2c31, head, V(head.x, 14.23, head.z), 0.052)
  }
  g.box(0xc09230, end.x, 14, end.z, 0.93, 1.31, 0.91)
  g.box(graphite, end.x, 13.21, end.z, 0.22, 0.56, 0.24)
}

// Stationary telescopic lifts have a hydraulic ram, basket, guard, axles
// and tires. Scattered stockpiles leave a clear runway across midfield.
function staging(g: Fabric) {
  const rng = random(745)
  for (const [x, z, s] of [
    [-38, 27, 1],
    [20, -26, -1],
    [47, 21, 1],
  ]) {
    const y = floor(x, z)
    g.box(0x414741, x, y + 0.73, z, 2.33, 0.89, 4.1)
    for (const dx of [-1.13, 1.13])
      for (const dz of [-1.3, 1.3]) {
        const q = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI * 0.5)
        g.place(
          new T.CylinderGeometry(0.67, 0.67, 0.41, 12),
          rubber,
          V(x + dx, y + 0.67, z + dz),
          'paint',
          q,
        )
        g.place(
          new T.CylinderGeometry(0.31, 0.31, 0.45, 10),
          0x999889,
          V(x + dx, y + 0.67, z + dz),
          'alloy',
          q,
        )
      }
    g.box(orange, x, y + 1.69, z, 2.53, 1.31, 3.4)
    g.box(0x94968f, x, y + 2.39, z, 2.11, 0.16, 2.95, 'alloy')
    for (const dx of [-1.27, 1.27]) {
      g.box(cream, x + dx, y + 1.58, z, 0.05, 0.28, 2.91)
      for (let k = 0; k < 4; k++)
        g.box(graphite, x + dx, y + 1.94, z - 0.42 + k * 0.32, 0.09, 0.245, 0.19)
    }
    const a = V(x, y + 2.05, z - 1.41 * s),
      b = V(x, y + 5.91, z + 4.2 * s),
      c = V(x, y + 4.34, z + 6.39 * s)
    g.beam(orange, a, b, 0.63, 'paint', 0.48)
    g.beam(0xb4b5ab, V(x, y + 1.73, z + 1.28 * s), a.clone().lerp(b, 0.8), 0.183, 'alloy')
    g.beam(orange, b, c, 0.46, 'paint', 0.39)
    g.box(graphite, c.x, c.y, c.z, 2.66, 0.16, 1.39)
    for (const j of [-1, 1]) {
      g.box(orange, c.x, c.y + 1, c.z + j * 0.65, 2.61, 0.07, 0.08)
      for (const k of [-1, 1])
        g.box(orange, c.x + k * 1.25, c.y + 0.52, c.z + j * 0.65, 0.07, 1.03, 0.08)
    }
  }
  for (const [x, z] of [
    [-51, -30],
    [7, -29],
    [9, 32],
    [39, 31],
    [56, -14],
    [-51, 19],
  ]) {
    const y = floor(x, z)
    for (let i = 0; i < 6; i++) {
      const dx = x + 1.71 * (i % 3),
        dz = z + 2.18 * Math.floor(i / 3)
      const h = 0.89 + rng() * 0.64
      g.box(0x775737, dx, y + 0.14, dz, 1.38, 0.27, 1.64)
      g.box(i % 4 ? 0xc4bfb3 : 0x677e89, dx, y + 0.27 + h / 2, dz, 1.3, h, 1.57)
      for (const t of [-0.35, 0.35])
        g.box(0x5b5b51, dx + t, y + 0.28 + h / 2, dz, 0.059, h + 0.012, 1.587)
    }
  }
  for (const [x, z] of [
    [-25, -25],
    [-60, -8],
    [-61, 18],
    [27, 24],
    [51, -29],
  ]) {
    const y = floor(x, z)
    for (let i = 0; i < 6; i++)
      g.box(i % 2 === 0 ? web : rebar, x, y + 0.17 + i * 0.24, z, 9.21, 0.22, 1.62)
    for (const k of [-1, 1]) g.box(graphite, x + k * 2.4, y + 0.81, z, 0.1, 1.54, 1.69)
  }
}

// Temporary screen around the work zone. Grade is sampled at each post.
function perimeter(g: Fabric) {
  for (const s of [-1, 1]) {
    const z = s * 69
    for (let i = 0; i < 28; i++) {
      const x = -84 + i * 6
      if ((s > 0 && i === 1) || (s < 0 && i === 26)) continue
      const v = grade(x, z),
        w = grade(x + 6, z)
      const h = (v + w) / 2
      g.box(0x28434b, x + 3, h + 0.84, z, 6.04, 2.84, 0.11, 'paint', 0, 0, Math.atan2(w - v, 6))
      g.box(metal, x, v + 1, z, 0.12, 2.92, 0.14)
      if (i % 5 === 0) g.box(0xe6d8b4, x + 2, h + 1.48, z, 0.81, 0.57, 0.16)
    }
    for (let i = 0; i < 23; i++) {
      const x = 84 * s,
        z = -69 + 6 * i
      const v = grade(x, z),
        w = grade(x, z + 6)
      g.box(
        0x384f59,
        x,
        (v + w) / 2 + 0.94,
        z + 3,
        0.12,
        2.85,
        6.19,
        'paint',
        0,
        -Math.atan2(w - v, 6),
      )
      g.box(metal, x, v + 1, z, 0.17, 2.91, 0.14)
    }
    // Water-filled work barriers flank the access gates.
    for (let j = 0; j < 3; j++) {
      const x = s * (75.8 + 1.86 * j)
      const y = grade(x, -s * 67)
      g.box(j % 2 ? cream : orange, x, y + 0.44, -s * 67, 1.66, 1.21, 0.61)
      g.box(j % 2 ? cream : orange, x, y + 1, -s * 67, 1.65, 0.33, 0.32)
    }
  }
  // Protected east-end memorial wall. No invented names or inscriptions.
  g.box(0xaba99e, 80, 5.54, 0, 1.31, 7.6, 39)
  g.box(0xd3d0c4, 80, 9.44, 0, 1.51, 0.28, 39.5)
  for (let k = -4; k <= 4; k++) g.box(0x76695c, 80.71, 7.35, k * 3.94, 0.23, 3.09, 3.75, 'alloy')
}

// A pair of corrugated site stores, wrapped concrete units, drums and
// stockpiled crushed rock on the unfinished portions of the concourse.
function storage(g: Fabric) {
  for (const [x, z, col] of [
    [-71, -19, 0x406078],
    [58, 19, 0x795142],
  ]) {
    const y = floor(x, z)
    g.box(col, x, y + 1.36, z, 2.47, 2.59, 11.8)
    g.box(0x888f8d, x, y + 2.71, z, 2.49, 0.15, 11.85)
    for (const s of [-1, 1]) {
      for (let k = -13; k <= 13; k++)
        g.box(col, x + s * 1.24, y + 1.39, z + k * 0.43, 0.085, 2.37, 0.136)
      g.box(metal, x + s * 0.64, y + 1.41, z + 5.96, 0.06, 2.41, 0.062)
      g.box(rebar, x + s * 0.67, y + 0.15, z + 6, 0.94, 0.22, 0.1)
    }
    for (let j = 0; j < 4; j++) {
      const dx = x - 2.1,
        dz = z + 2.1 * j - 3.4
      g.ring(orange, y + 0.52, 0.36, 0.39, 0.95, 'paint', dx, dz, 9)
      g.ring(cream, y + 0.61, 0.388, 0.39, 0.14, 'paint', dx, dz, 9)
    }
  }
  for (const [x, z, r] of [
    [-56, -19, 4.7],
    [-49, -17, 3.2],
    [53, 8, 4],
    [-42, 22, 2.8],
  ]) {
    g.skin(
      0x958b7b,
      19,
      6,
      (u, v) => {
        const a = -Math.PI * 2 * u,
          d = r * (v + 0.012) * (1 + 0.097 * Math.sin(a * 4) + 0.042 * Math.cos(a * 7))
        return V(
          x + d * Math.cos(a),
          0.18 + r * (0.58 * (1 - v) + 0.043 * Math.sin(6 * a + v * 4) * v),
          z + d * Math.sin(a),
        )
      },
      'paint',
    )
  }
  for (const [x, z] of [
    [-13, 33],
    [15, -29],
    [-51, 4],
    [43, 29],
  ]) {
    for (let k = 0; k < 5; k++) {
      const a = x + k * 1.58,
        y = floor(a, z)
      g.box(0x473d35, a, y + 0.057, z, 0.4, 0.115, 0.4)
      g.ring(orange, y + 0.408, 0.043, 0.177, 0.699, 'paint', a, z, 7)
      g.ring(0xe3e0ce, y + 0.436, 0.098, 0.13, 0.135, 'paint', a, z, 7)
    }
  }
  // Membrane over parts of the seating awaiting installation. The pitch is
  // interpolated between the concrete nosings on every rake.
  for (const [x, z, w] of [
    [-33, 1, 7.4],
    [17, -1, 10.7],
    [41, 1, 4.3],
  ]) {
    g.skin(
      0x8b929e,
      13,
      13,
      (u, v) => {
        const j = z > 0 ? v * 12 : 12 * (1 - v)
        return V(
          x + w * (u - 0.5),
          2.31 + 0.437 * j + 0.074 * Math.cos(u * 23 + j * 0.39),
          z * (40.49 + 0.905 * j),
        )
      },
      'paint',
    )
  }
}

function granular(g: Fabric) {
  const rng = random(208)
  const map = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => rng() * 256),
    256,
    256,
    T.RedFormat,
  )
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.grit = { value: map }
    shader.uniforms.earthTint = { value: new T.Color(earthTint) }
    const fields = 'varying vec3 jobSite; varying vec3 orientation;\n'
    shader.vertexShader =
      fields +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   jobSite=position;
   orientation=normal;
 `,
      )
    shader.fragmentShader =
      fields +
      'uniform sampler2D grit; uniform vec3 earthTint;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
   #include <color_fragment>
   vec3 p=jobSite;
   vec2 uv=abs(orientation.y)>.68 ? p.xz : vec2(abs(orientation.x)>.75?p.z:p.x,p.y);
   float dust=texture2D(grit,uv*.137).r-.5;
   float mottling=texture2D(grit,uv*.0023).r-.5;
   float sand=texture2D(grit,uv*.025).r-.5;
   float edge=1.-smoothstep(.23,1.21,p.y);
   diffuseColor.rgb*=1.+dust*.23+mottling*.14+sand*.09-.24*edge;
   if(distance(vColor.rgb,earthTint)<.001){
     // Broad graded strips and paired tyre prints from the service lane.
     vec2 drift=vec2(mottling,sand)*.13;
     float lane=abs(length(vec2(max(0.,abs(p.x)-37.),p.z)+drift)-24.);
     float crossing=abs(p.z+4.3-.135*p.x+.0015*p.x*p.x+mottling*.18);
     float arc=abs(length(p.xz-vec2(-54.,19.))-19.5+drift.x);
     lane=min(lane,min(crossing,arc));
     float tracks=abs(lane-1.2);
     float tread=1.-smoothstep(.09,.39,tracks);
     float swept=1.-smoothstep(.0,4.,lane);
     vec2 skew=mat2(.93,.37,-.37,.93)*p.xz;
     float soil=texture2D(grit,skew*.00039).r-.5;
     float earth=texture2D(grit,skew*vec2(.00063,.024)).r-.5;
     float shelter=smoothstep(34.,46.,abs(p.z))*.37;
     vec2 q=p.xz;
     float machine=min(length((q-vec2(-38.,27.))*vec2(1.,.59)),length((q-vec2(20.,-26.))*vec2(1.,.59)));
     machine=min(machine,length((q-vec2(47.,21.))*vec2(1.,.59)));
     machine=min(machine,length((q-vec2(44.,-21.))*vec2(.56,.33)));
     float ambient=(1.-smoothstep(.5,2.3,machine))*.62;
     diffuseColor.rgb*=1.06-.25*tread-.1*swept+earth*.17+sand*.19+mottling*.19+soil*.33-shelter-ambient;
   }
 `,
      )
  }
  const paint = g.root.getObjectByName(g.root.name + ' paint') as T.Mesh
  paint.material = m
}

export function stadium(scene: T.Scene) {
  const g = new Fabric(scene, campus.stadium)
  // Open field spans the flat part of the bowl. The graded ground turns up
  // into the surveyed retaining banks at its edges.
  g.skin(
    earthTint,
    80,
    54,
    (u, v) => {
      const x = 158 * (u - 0.5),
        z = 124 * (v - 0.5)
      const buried = Math.abs(z) > 40 && Math.abs(x) < 58
      return V(x, buried ? 0.24 : floor(x, z), z)
    },
    'paint',
  )
  for (const side of [-1, 1]) {
    terrace(g, side)
    frame(g, side)
  }
  perimeter(g)
  crane(g)
  staging(g)
  storage(g)
  g.finish()
  granular(g)
}
