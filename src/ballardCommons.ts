import * as T from 'three'
import { Fabric, V } from './campus-kit.ts'
import { cos30, eastScale, southScale } from './elevation.ts'
import { terrainStride } from './terrainLod.ts'
import { random, terrainHeight } from './world.ts'
import { concreteTexture } from './streetTextures.ts'

// Pixel-to-map transform for the north-up NAIP reference in commons.md.
// Snap the outside of the transparent overlay to the 10 m 3DEP grid.
const e0 = (-122.38775 + 122.3493) * 75000,
  s0 = (47.6205 - 47.6711) * 111200
const du = (0.0032 * 75000) / 962,
  dv = (0.0011 * 111200) / 489
const west = -2770,
  north = -5600,
  width = 110,
  depth = 70
function ground(e: number, s: number, lift = 0) {
  const x = cos30 * e * eastScale - 0.5 * s * southScale
  const z = 0.5 * e * eastScale + cos30 * s * southScale
  return V(x, terrainHeight(x, z) + lift, z)
}
const point = (u: number, v: number) => ground(e0 + u * du, s0 + v * dv)
const center = ground(west + width / 2, north + depth / 2)

// Reduce the actual paving alpha to one grass exclusion cell per 20 cm.
// A partly covered cell also excludes blades leaning in from its edge.
let coverage: Uint8ClampedArray | undefined
export function commonsPaved(x: number, z: number) {
  if (!coverage || Math.abs(x - center.x) > 68 || Math.abs(z - center.z) > 68) return false
  const col = Math.floor(((x * cos30 + z * 0.5) / eastScale - west) * 5)
  const row = Math.floor(((z * cos30 - x * 0.5) / southScale - north) * 5)
  if (col < 0 || col >= width * 5 || row < 0 || row >= depth * 5) return false
  return coverage[(row * width * 5 + col) * 4 + 3] > 0
}

const beds = [
  [699, 329, 13],
  [812, 282, 10],
  [641, 126, 6],
  [838, 253, 7],
  [584, 302, 5],
]
const benches = [
  [664, 117, 0],
  [789, 117, 0],
  [596, 192, 0.78],
  [785, 190, 2.47],
  [721, 327, 1.83],
  [833, 339, Math.PI],
]
function paths() {
  const canvas = document.createElement('canvas')
  canvas.width = width * 10
  canvas.height = depth * 10
  const c = canvas.getContext('2d')!
  c.setTransform(10 * du, 0, 0, 10 * dv, 10 * (e0 - west), 10 * (s0 - north))
  c.lineCap = 'round'
  function walk(path: string, w: number) {
    const line = new Path2D(path)
    c.lineWidth = w + 1.6
    c.strokeStyle = '#766f61'
    c.stroke(line)
    c.lineWidth = w
    c.strokeStyle = '#c7bfae'
    c.stroke(line)
  }
  walk('M516 118H867M513 119V348H867M628 349V372M710 348V373M844 348V373', 10)
  walk('M867 117V372', 15)
  walk('M546 119Q610 219 713 269L805 334M645 346Q690 273 760 218L820 168Q837 157 868 157', 15)
  // The southwest concrete apron wraps the bowl. On the east plaza,
  // radial stone bands and small drain covers mark the dry spray area.
  c.fillStyle = '#c3bbab'
  c.fill(
    new Path2D(
      'M598 350L588 296Q577 256 639 218L676 247Q688 280 648 348Z M683 350L684 300Q706 245 785 262L865 270V351Z',
    ),
  )
  c.globalCompositeOperation = 'source-atop'
  c.strokeStyle = '#4a413a50'
  c.lineWidth = 0.24
  c.beginPath()
  for (let u = 500; u < 880; u += 8) {
    c.moveTo(u, 110)
    c.lineTo(u, 375)
  }
  for (let v = 110; v < 380; v += 8) {
    c.moveTo(500, v)
    c.lineTo(880, v)
  }
  c.stroke()
  const bowl = new Path2D(
    'M605 304C581 276 628 232 649 244C687 266 662 286 643 298Q632 333 605 304Z',
  )
  const shade = c.createLinearGradient(603, 246, 647, 307)
  shade.addColorStop(0, '#807d75')
  shade.addColorStop(0.42, '#beb9aa')
  shade.addColorStop(1, '#d8d2c6')
  c.fillStyle = shade
  c.fill(bowl)
  c.strokeStyle = '#817c70'
  c.lineWidth = 1.35
  c.stroke(bowl)
  for (let i = 4; i > 0; i--) {
    c.fillStyle = ['#849595', '#b9b7a7', '#998877', '#aeb2af'][i - 1]
    c.beginPath()
    c.ellipse(760, 307, 12 * i, 8 * i, 0.39, 0, 2 * Math.PI)
    c.fill()
  }
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9
    c.beginPath()
    c.arc(760 + 30 * Math.cos(a), 307 + 19 * Math.sin(a), 0.75, 0, 2 * Math.PI)
    c.fillStyle = '#454842'
    c.fill()
  }
  for (const [x, y, angle] of benches) {
    c.save()
    c.translate(x, y)
    c.rotate(angle)
    c.scale(6, 2.5)
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    gradient.addColorStop(0, '#1b150da0')
    gradient.addColorStop(1, '#1b150d00')
    c.fillStyle = gradient
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  c.globalCompositeOperation = 'destination-out'
  for (const [x, y, r] of beds) {
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    c.fill()
  }
  const mask = document.createElement('canvas')
  mask.width = width * 5
  mask.height = depth * 5
  const read = mask.getContext('2d')!
  read.drawImage(canvas, 0, 0, mask.width, mask.height)
  coverage = read.getImageData(0, 0, mask.width, mask.height).data
  const map = new T.CanvasTexture(canvas)
  map.channel = 1
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

function seating(group: T.Group) {
  const g = new Fabric(group)
  g.root.name = 'Ballard Commons benches'
  const up = V(0, 1, 0)
  for (const [u, v, angle] of benches) {
    const o = point(u, v)
    const yaw = -Math.PI / 6 - angle
    function part(color: number, x: number, y: number, z: number, w: number, h: number, d: number) {
      const p = V(x, y, z).applyAxisAngle(up, yaw).add(o)
      g.box(color, p.x, p.y, p.z, w, h, d, 'paint', yaw)
    }
    for (const side of [-0.73, 0.73]) {
      part(0x35423e, side, 0.17, 0.13, 0.064, 0.56, 0.07)
      part(0x35423e, side, 0.41, -0.22, 0.064, 1, 0.07)
      part(0x35423e, side, 0.39, 0, 0.074, 0.08, 0.52)
    }
    for (let j = 0; j < 5; j++)
      part(j % 2 ? 0xad7142 : 0x945a33, 0, 0.46, 0.1 * j - 0.2, 2.06, 0.06, 0.085)
    for (let j = 0; j < 3; j++) part(0xab6c39, 0, 0.625 + 0.11 * j, -0.165, 2.06, 0.097, 0.06)
  }
  g.finish()
}

export function ballardCommons(scene: T.Scene) {
  const root = new T.Group()
  root.name = 'Ballard Commons Park'
  const geo = new T.PlaneGeometry(width, depth, width / 10, depth / 10)
  // UV1 covers the park once. UV0 carries the existing concrete scan in metres.
  geo.setAttribute('uv1', geo.attributes.uv.clone())
  const positions = geo.attributes.position
  for (let i = 0; i < positions.count; i++) {
    geo.attributes.uv.setXY(i, positions.getX(i), positions.getY(i))
    const p = ground(
      west + width / 2 + positions.getX(i),
      north + depth / 2 - positions.getY(i),
      0.024,
    )
    positions.setXYZ(i, p.x, p.y, p.z)
  }
  geo.computeVertexNormals()
  const map = paths()
  const plaza = new T.Mesh(
    geo,
    new T.MeshLambertMaterial({
      map,
      alphaTest: 0.34,
      aoMap: concreteTexture(),
      aoMapIntensity: 0.36,
      emissiveMap: concreteTexture(),
      emissive: new T.Color(0.13, 0.14, 0.17),
    }),
  )
  plaza.name = 'Ballard Commons paths and plazas'
  plaza.userData.terrain = true
  root.add(plaza)
  seating(root)
  root.userData.updateTerrain = (eye: T.Vector3, quality: number) => {
    root.visible = terrainStride('north', eye.distanceTo(center), quality) === 1
  }
  scene.add(root)
}

// Grassland initializes after the canopy. Reuse its leaf atlas, wind and
// indexed shrub geometry without drawing a second full foliage atlas.
export function plantCommons(scene: T.Scene) {
  const root = scene.getObjectByName('Ballard Commons Park')
  const source = scene.getObjectByName('Understory')
  if (!root || !(source instanceof T.InstancedMesh)) return
  const shrubs = new T.InstancedMesh(source.geometry, source.material, beds.length * 6)
  shrubs.customDepthMaterial = source.customDepthMaterial
  shrubs.receiveShadow = shrubs.castShadow = true
  const rand = random(228)
  shrubs.name = 'Ballard Commons planting beds'
  let i = 0
  for (const [x, y, r] of beds)
    for (let j = 0; j < 6; j++) {
      const t = j * 2.4,
        d = (r - 2) * Math.sqrt(j / 6)
      const p = point(x + d * Math.cos(t), y + d * Math.sin(t))
      const size = 0.54 + r * 0.074 * rand()
      p.y += 0.045
      shrubs.setMatrixAt(
        i,
        new T.Matrix4()
          .makeRotationY(t)
          .scale(V(size, size * 0.8, size))
          .setPosition(p),
      )
      shrubs.setColorAt(
        i++,
        new T.Color(j % 3 ? 0x729842 : 0x899642).multiplyScalar(0.78 + rand() * 0.7),
      )
    }
  root.add(shrubs)
}
