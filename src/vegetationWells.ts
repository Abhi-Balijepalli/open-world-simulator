import * as T from 'three'
import { districtRoads, type Road } from './urbanNetwork'
import { random, terrainHeight } from './world'

// Only add wells on the flat sidewalk runs. Reserve the whole ramp and
// crosswalk landing at each intersecting end and avoid the curb face.
function pavement(x: number, z: number, roads: Road[]) {
  for (const road of roads) {
    const half = road.width * 0.5
    for (const { a, dx, dz, start, end } of road.pieces) {
      const u = x - a.x,
        v = z - a.z
      const t = start + dx * u + dz * v
      if (t < start || t > end || t < road.begin.inset + 6 || t > road.length - road.end.inset - 6)
        continue
      const side = Math.abs(u * dz - v * dx) - half
      if (side >= 0.5 && side <= 2.7)
        return {
          dx,
          dz,
          radius: Math.min(0.78, side - 0.08, 3.04 - side),
          rise: 0.158 + road.width * 0.0004,
        }
    }
  }
}

function ironwork() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const c = canvas.getContext('2d')!
  c.translate(128, 128)
  function ring(radius: number, width: number, color: string) {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.arc(0, 0, radius, 0, Math.PI * 2)
    c.stroke()
  }
  c.fillStyle = '#281d13'
  c.beginPath()
  c.arc(0, 0, 126, 0, Math.PI * 2)
  c.fill()
  ring(90, 68, '#555452')
  for (let k = 0; k < 48; k++) {
    c.rotate(Math.PI / 24)
    c.lineCap = 'round'
    c.lineWidth = 5.4
    c.strokeStyle = '#191614'
    c.beginPath()
    c.moveTo(0, -62)
    c.lineTo(0, -115)
    c.stroke()
    c.lineWidth = 1.2
    c.strokeStyle = '#888883'
    c.beginPath()
    c.moveTo(3.2, -62)
    c.lineTo(3.2, -115)
    c.stroke()
  }
  for (const r of [55, 82, 120]) {
    ring(r, 4, '#494847')
    ring(r + 2, 1.5, '#91918b')
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.59, metalness: 0.57 })
}

// A single shared batch with a small grid per grate to follow the same DEM
// triangles as the raised pavement, including at steep changes in grade.
export function treeWells(
  stems: { x: number; z: number; gap: number; fir: boolean; color: T.Color }[],
) {
  const roads = districtRoads()
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const n = 4
  const litter: number[] = [],
    colors: number[] = [],
    triangles: number[] = []
  const leaf = [
    [0, 0],
    [0, -0.6],
    [-0.8, -0.2],
    [-0.48, 0],
    [-0.88, 0.64],
    [-0.28, 0.48],
    [0, 1],
    [0.28, 0.48],
    [0.88, 0.64],
    [0.48, 0],
    [0.8, -0.2],
  ]
  for (const { x, z, gap, fir, color } of stems) {
    if (gap < 0.5 || gap > 2.7 || Math.hypot(x, z) > 1170) continue
    const well = pavement(x, z, roads)
    if (!well) continue
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const px = x + well.radius * ((2 * i) / n - 1)
        const pz = z + well.radius * ((2 * j) / n - 1)
        const k = position.length / 3
        position.push(px, terrainHeight(px, pz) + well.rise, pz)
        uv.push(i / n, j / n)
        if (i < n && j < n) index.push(k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2)
      }
    if (fir) continue
    // Dry leaves collect along the sidewalk, especially under turning
    // maples. Keep each drift within the fitted curb margins.
    const rnd = random(Math.round(x * 9789 + z * 37411))
    const count = Math.floor(rnd() * 8) + (color.r > color.g ? 14 : 3)
    for (let i = 0; i < count; i++) {
      const along = (rnd() - 0.45) * 3.9,
        across = (rnd() - 0.5) * 1.7 * well.radius
      const px = x + along * well.dx + across * well.dz
      const pz = z + along * well.dz - across * well.dx
      const angle = rnd() * 6.28,
        radius = 0.045 + rnd() * 0.048
      const dx = Math.cos(angle) * radius,
        dz = Math.sin(angle) * radius
      const tint = new T.Color(rnd() > 0.38 ? 0xc99447 : 0xa45630).multiplyScalar(
        0.57 + rnd() * 0.68,
      )
      const base = litter.length / 3
      for (const [u, v] of leaf) {
        const tx = px + dx * u - dz * v,
          tz = pz + dz * u + dx * v
        litter.push(tx, terrainHeight(tx, tz) + well.rise + 0.004 + Math.abs(u) * 0.009, tz)
        colors.push(tint.r, tint.g, tint.b)
      }
      for (let j = 1; j < leaf.length; j++)
        triangles.push(base, base + j, base + (j === leaf.length - 1 ? 1 : j + 1))
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, ironwork())
  mesh.receiveShadow = true
  mesh.name = 'Sidewalk tree grates'
  const fallen = new T.BufferGeometry()
  fallen.setAttribute('position', new T.Float32BufferAttribute(litter, 3))
  fallen.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  fallen.setIndex(triangles)
  fallen.computeVertexNormals()
  const leaves = new T.Mesh(fallen, new T.MeshLambertMaterial({ vertexColors: true }))
  leaves.name = 'Fallen maple leaves'
  leaves.receiveShadow = true
  mesh.add(leaves)
  return mesh
}
