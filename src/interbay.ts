import * as T from 'three'
import { cos30, eastScale, southScale } from './elevation.ts'
import { terrainHeight, random } from './world.ts'
import { terrainStride } from './terrainLod.ts'

// North-up half-metre NAIP reference frame, see docs/asset-library/interbay.md.
// Every 20th pixel falls on a vertex of the 10 m north terrain grid.
const u0 = 340,
  v0 = 780,
  width = 560,
  height = 1680
function point(u: number, v: number, h = 0) {
  const e = (u / 2 - 2500) * eastScale,
    s = (v / 2 - 3500) * southScale
  const x = cos30 * e - 0.5 * s,
    z = 0.5 * e + cos30 * s
  return new T.Vector3(x, terrainHeight(x, z) + h, z)
}

const greens = [
  [461, 1303, 31, 24, 0.55],
  [532, 1517, 26, 17, 0.8],
  [458, 1589, 24, 20, -0.8],
  [450, 1964, 31, 23, -0.8],
  [536, 2299, 34, 20, -0.45],
  [483, 2404, 26, 23, -0.6],
  [765, 2272, 47, 16, -0.77],
  [709, 2078, 32, 21, 0.98],
  [810, 2002, 28, 20, -0.28],
]
const bunkers = [
  [453, 1353, 11, 7, -1.3],
  [567, 1496, 10, 6, 0.9],
  [484, 1611, 14, 9, -0.9],
  [537, 1722, 11, 9, 0.35],
  [503, 1964, 16, 8, 1.45],
  [430, 2018, 19, 8, 1.5],
  [525, 2128, 23, 12, 1.5],
  [510, 2251, 17, 12, 0.16],
  [519, 2269, 15, 12, -0.48],
  [611, 2213, 18, 11, -1],
  [511, 2430, 17, 8, 0.15],
  [790, 1963, 23, 12, 0.34],
]
const targets = [
  [723, 1341, 32, 26],
  [666, 1425, 22, 29],
  [795, 1485, 22, 24],
  [707, 1516, 24, 22],
  [630, 1582, 21, 23],
  [791, 1590, 18, 18],
  [711, 1627, 32, 14],
]
function sportsTurf() {
  const atlas = document.createElement('canvas')
  atlas.width = width * 1.5
  atlas.height = height * 1.5
  const c = atlas.getContext('2d')!
  c.scale(1.5, 1.5)
  c.translate(-u0, -v0)
  const rng = random(9046)
  // Uncut grain between holes keeps the broad turf areas from reading as
  // isolated decals. Stop at the edge of the clubhouse and parking aprons.
  c.fillStyle = '#7384459e'
  c.shadowColor = '#737d3c90'
  c.shadowBlur = 14
  c.fill(
    new Path2D(
      'M421 1270 L610 1282 L569 1676 Q554 1707 585 1740 L602 1815 L592 1868 Q692 1890 845 1938 L837 2258 L733 2354 L720 2435 L445 2437 L406 2329 Z',
    ),
  )
  c.shadowBlur = 0
  c.shadowColor = 'transparent'

  function mow(d: string, color: string, slope: number, spacing = 9) {
    const zone = new Path2D(d)
    c.save()
    c.strokeStyle = '#7f98539c'
    c.lineWidth = 7
    c.stroke(zone)
    c.clip(zone)
    c.fillStyle = color
    c.fillRect(u0, v0, width, height)
    c.translate(610, 1620)
    c.rotate(slope)
    c.fillStyle = '#e6f3a51d'
    for (let x = -960; x < 960; x += 2 * spacing) c.fillRect(x, -960, spacing, 1920)
    c.restore()
  }
  // Fairways taper into the landing areas. The existing aerial and grass
  // detail show through between them as rough, including the tree belts.
  mow(
    'M424 1275 Q520 1258 487 1332 C532 1470 463 1398 434 1435 Z M425 1460 Q480 1420 452 1518 L428 1526 Z M489 1525 Q562 1333 562 1525 Q544 1584 489 1525 Z',
    '#559241',
    0.15,
  )
  mow(
    'M424 1578 Q458 1534 489 1579 Q484 1610 501 1686 C471 1768 434 1966 418 1863 Q471 1711 424 1578 Z M410 2297 L416 2049 Q399 1943 460 1922 C520 1933 454 2090 438 2295 Z',
    '#619941',
    -0.36,
  )
  mow(
    'M548 1790 Q571 1737 599 1773 Q573 1864 604 1963 C657 2105 577 2089 609 2189 Q582 2235 590 2313 L527 2345 Q461 2328 544 2225 C484 2184 583 2072 548 2035 Z',
    '#55883d',
    0.65,
  )
  mow(
    'M442 2404 Q503 2326 561 2371 L727 2397 L720 2430 L461 2430 Z M635 2342 Q686 2214 676 2064 C665 2010 751 2047 745 2080 L665 2342 Z M738 2288 L816 2078 Q853 2075 826 2223 Q815 2286 746 2311 Z M639 1953 Q673 1930 666 1894 Q621 1889 639 1953 Z M690 1979 C744 1923 751 1984 822 1975 Q883 2046 753 2023 Z',
    '#568b3d',
    0.5,
  )
  mow('M618 1292 L854 1273 L830 1662 Q710 1706 584 1662 Z', '#6da670', 0.065, 12)
  c.lineCap = 'round'
  c.strokeStyle = '#b3aa8ab0'
  c.lineWidth = 4.2
  c.stroke(
    new Path2D(
      'M441 1270 L603 1284 M537 1280 C514 1346 481 1307 511 1413 C424 1564 615 1527 560 1701 C537 1786 607 1718 612 1787 Q572 1884 608 1955 Q665 2069 636 2160 M556 1734 Q435 1780 464 1859 Q470 1924 478 2011 L450 2220 Q432 2354 518 2360 C580 2363 667 2420 742 2351 M574 2371 Q600 2326 598 2252 Q621 2325 653 2240 Q661 2210 636 2160 M742 2351 Q844 2295 837 2155 C749 2107 849 2080 702 2007 Q642 1968 647 2050',
    ),
  )
  function patch([u, v, a, b, turn = 0]: number[], type: 'green' | 'target' | 'sand') {
    c.save()
    c.translate(u, v)
    c.rotate(turn)
    const sand = type === 'sand'
    c.lineWidth = sand ? 2 : 3
    c.strokeStyle = sand ? '#7757338f' : '#52834182'
    c.shadowColor = sand ? '#4e432a' : '#426537'
    c.shadowOffsetY = 2
    c.shadowBlur = 5
    c.fillStyle = sand ? '#ebdcb7' : type === 'target' ? '#b2c982' : '#91b452'
    c.beginPath()
    for (let i = 0; i < 32; i++) {
      const t = (i * Math.PI) / 16
      const r = 1 + 0.09 * Math.sin(3 * t + u) + 0.052 * Math.cos(4 * t + v)
      c.lineTo(a * r * Math.cos(t), b * r * Math.sin(t))
    }
    c.closePath()
    c.stroke()
    c.fill()
    if (type === 'target') {
      c.beginPath()
      c.ellipse(0, 0, a + 2, b + 3, 0, 0.43 + rng(), 2.1 + rng())
      c.strokeStyle = '#e3d5af'
      c.lineWidth = 6
      c.stroke()
    }
    c.restore()
  }
  greens.forEach((g) => patch(g, 'green'))
  patch([602, 1742, 54, 22, 0.61], 'green')
  targets.forEach((g) => patch(g, 'target'))
  bunkers.forEach((g) => patch(g, 'sand'))

  mow('M370 820 L520 814 L504 1021 L461 1060 L455 1168 L371 1168 Z', '#678947', 0.32)
  for (const [x, y, angle] of [
    [520, 815, Math.PI / 2],
    [401, 1080, -1.99],
  ]) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.fillStyle = '#d3b38a'
    c.beginPath()
    c.moveTo(-4, -4)
    c.arc(0, 0, 76, -0.06, 1.63)
    c.fill()
    c.strokeStyle = '#ffead2'
    c.lineWidth = 1
    c.strokeRect(0, 0, 37, 37)
    c.restore()
  }
  // Soccer boundary, penalty and goal areas, penalty arcs and centre circle.
  mow('M504 1068h232v140h-232Z', '#246842', 0, 13)
  c.strokeStyle = '#fbf5d7'
  c.lineWidth = 1
  c.strokeRect(510, 1073, 219, 130)
  c.stroke(new Path2D('M619.5 1073v130'))
  c.beginPath()
  c.arc(619.5, 1138, 18.3, 0, 2 * Math.PI)
  c.stroke()
  for (const s of [-1, 1]) {
    const x = 619.5 - s * 109.5
    c.strokeRect(x, 1097.7, s * 33, 80.6)
    c.strokeRect(x, 1119.7, s * 11, 36.6)
    const a = s < 0 ? Math.PI : 0
    c.beginPath()
    c.arc(x + 22 * s, 1138, 18.3, a - 0.926, a + 0.926)
    c.stroke()
  }

  const grain = document.createElement('canvas')
  grain.width = grain.height = 96
  const noise = grain.getContext('2d')!
  const pixels = noise.createImageData(96, 96)
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data.fill(255 * rng(), i, i + 3)
    pixels.data[i + 3] = 34
  }
  noise.putImageData(pixels, 0, 0)
  c.globalCompositeOperation = 'source-atop'
  c.fillStyle = c.createPattern(grain, 'repeat')!
  c.fillRect(u0, v0, width, height)
  const map = new T.CanvasTexture(atlas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

// All fittings share one instanced draw. Poles carry the range suspension
// cable while leaving the mesh itself open at this viewing scale.
function fittings() {
  const transforms: T.Matrix4[] = [],
    colors: T.Color[] = []
  function beam(a: T.Vector3, b: T.Vector3, w: number, hex: number, depth = w, gain = 1) {
    const d = b.clone().sub(a)
    const scale = new T.Vector3(w, d.length(), depth)
    // Keep the flag and floodlight faces vertical along the rotated field.
    d.normalize()
    const q = new T.Quaternion()
    if (Math.abs(d.y) < 0.999) {
      const normal = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), d).normalize()
      const up = new T.Vector3().crossVectors(d, normal)
      q.setFromRotationMatrix(new T.Matrix4().makeBasis(up, d, normal))
    }
    transforms.push(new T.Matrix4().compose(a.lerp(b, 0.5), q, scale))
    colors.push(new T.Color(hex).multiplyScalar(gain))
  }
  for (const [u, v] of [...greens, ...targets]) {
    beam(point(u, v), point(u, v, 2.3), 0.052, 0xf8f3de)
    beam(point(u, v, 2.1), point(u + 1.25, v + 0.32, 2.08), 0.42, 0xfe4132, 0.035)
  }
  for (const [u, v, du, dv] of [
    [609, 1290, -36, 367],
    [849, 1283, -23, 375],
  ]) {
    let last: T.Vector3 | undefined
    for (let i = 0; i <= 12; i++) {
      const x = u + (i * du) / 12,
        y = v + (i * dv) / 12
      const top = point(x, y, 27 - 9 * Math.pow(i / 12, 4))
      beam(point(x, y), top, 0.24, 0x8b9290)
      if (last) beam(last, top, 0.078, 0x373d40)
      last = top
    }
  }
  for (const v of [1066, 1209])
    for (const u of [515, 620, 722]) {
      beam(point(u, v), point(u, v, 24), 0.29, 0x939b98)
      beam(point(u - 3, v, 24), point(u + 3, v, 24), 1.3, 0x363f42, 0.6)
      const face = v < 1100 ? v + 0.65 : v - 0.65
      for (let j = -2; j <= 2; j++) {
        beam(point(u + j - 0.41, face, 24), point(u + j + 0.41, face, 24), 1.04, 0xfff4d5, 0.12, 9)
      }
    }
  for (const x of [510, 729]) {
    for (const z of [1130.68, 1145.32]) beam(point(x, z), point(x, z, 2.44), 0.14, 0xffffff)
    beam(point(x, 1130.68, 2.44), point(x, 1145.32, 2.44), 0.14, 0xffffff)
  }
  const mesh = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial(),
    transforms.length,
  )
  mesh.name = 'Range cables, flags, goals and light standards'
  transforms.forEach((m, i) => {
    mesh.setMatrixAt(i, m)
    mesh.setColorAt(i, colors[i])
  })
  return mesh
}

export function interbay(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'Interbay Athletic Complex'
  const p: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const stride = width / 20 + 1
  for (let v = 0; v <= height; v += 20)
    for (let u = 0; u <= width; u += 20) {
      const k = p.length / 3
      point(u0 + u, v0 + v, 0.035).toArray(p, p.length)
      uv.push(u / width, 1 - v / height)
      if (u < width && v < height)
        indices.push(k, k + stride, k + 1, k + 1, k + stride, k + stride + 1)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const map = sportsTurf()
  const turf = new T.Mesh(
    geo,
    new T.MeshLambertMaterial({
      map,
      emissiveMap: map,
      emissive: new T.Color(0.105, 0.13, 0.15),
      transparent: true,
      opacity: 0.73,
      depthWrite: false,
      alphaTest: 0.02,
    }),
  )
  turf.name = 'Interbay sports turf'
  turf.userData.terrain = true
  root.add(turf, fittings())
  const center = point(u0 + width / 2, v0 + height / 2)
  root.userData.updateTerrain = (eye: T.Vector3, quality: number) => {
    root.visible = terrainStride('north', eye.distanceTo(center), quality) === 1
  }
  scene.add(root)
}
