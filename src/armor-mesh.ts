import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Indexed finishes let the PBR renderer draw each moving joint in one call.
// sRGB paint, clear coat, roughness, metallic, relative LED brightness.
const finishes = [
  [0xb81023, 0.78, 0.244, 0.59, 0],
  [0x740c17, 0.7, 0.29, 0.5, 0],
  [0xe0252a, 0.65, 0.21, 0.45, 0],
  [0x0b0f16, 0, 0.73, 0.1, 0],
  [0x26303a, 0.04, 0.37, 0.61, 0],
  [0x92a0b2, 0.12, 0.24, 0.79, 0],
  [0xd39353, 0.05, 0.3, 0.69, 0],
  [0x061729, 0.89, 0.13, 0.71, 0],
  [0xcccccc, 0, 0.35, 0.05, 0.9],
  [0x05111c, 0.5, 0.28, 0.06, 0.34],
  [0xd8d7cc, 0.4, 0.29, 0.58, 0],
]
export const [red, wine, scarlet, rubber, carbon, titanium, brass, glass, white, light, pearl] =
  finishes.map((_, i) => i)

export function finishMaterial() {
  function strip(pixel: (f: number[]) => number[]) {
    const bytes = Uint8Array.from(finishes.flatMap(pixel), (x) => Math.round(x * 255))
    const t = new T.DataTexture(bytes, finishes.length, 1)
    t.needsUpdate = true
    return t
  }
  const pbr = strip(([, coat, rough, metal]) => [coat, rough, metal, 1])
  const leds = strip(([, , , , energy]) => [energy, energy, energy, 1])
  return new T.MeshPhysicalMaterial({
    vertexColors: true,
    metalness: 1,
    roughness: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.14,
    clearcoatMap: pbr,
    roughnessMap: pbr,
    metalnessMap: pbr,
    emissive: 0x58dfff,
    emissiveIntensity: 3,
    emissiveMap: leds,
  })
}

type Row = [
  elevation: number,
  halfWidth: number,
  halfDepth: number,
  centerZ?: number,
  halfAngle?: number,
  edgeRise?: number,
  centerX?: number,
]

// A loft is a stack of superellipses. Rows run bottom to top in millimetres.
// Partial arcs fold back into the underlying liner at their open edges.
function loft(rows: Row[], bearing: number, exponent: number, segments: number) {
  const g = new T.BufferGeometry(),
    points: number[] = [],
    faces: number[] = []
  const curve = (k: number) => Math.sign(k) * Math.abs(k) ** exponent
  const closed = rows.every((row) => (row[4] ?? 180) === 180)
  const stride = closed ? segments : segments + 3
  for (let i = 0; i < rows.length; i++) {
    const [y, w, d, z = 0, arc = 180, rise = 0, x = 0] = rows[i]
    for (let j = 0; j < stride; j++) {
      const u = closed ? j : T.MathUtils.clamp(j - 1, 0, segments)
      const k = (u * 2) / segments - 1
      const a = T.MathUtils.degToRad(bearing + arc * k)
      const tuck = !closed && (j === 0 || j === stride - 1) ? 0.78 : 1
      points.push(
        x + w * curve(Math.sin(a)) * tuck,
        y + rise * Math.abs(k) ** 1.45,
        z + d * curve(Math.cos(a)) * tuck,
      )
      if (i && (closed || j < stride - 1)) {
        const p = i * stride + j,
          q = i * stride + ((j + 1) % stride)
        faces.push(p - stride, q - stride, p, p, q - stride, q)
      }
    }
  }
  if (closed) {
    const top = (rows.length - 1) * stride
    for (let j = 1; j < stride - 1; j++) faces.push(0, j + 1, j, top, top + j, top + j + 1)
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

export class Joint extends T.Group {
  private positions: number[] = []
  private normals: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  private uv: number[] = []
  constructor(parent: T.Object3D, x = 0, y = 0, z = 0) {
    super()
    this.position.set(x, y, z).multiplyScalar(0.001)
    parent.add(this)
  }

  private addPart(
    finish: number,
    g: T.BufferGeometry,
    x = 0,
    y = 0,
    z = 0,
    roll = 0,
    pitch = 0,
    yaw = 0,
  ) {
    g.rotateZ(roll).rotateX(pitch).rotateY(yaw).translate(x, y, z)
    const base = this.positions.length / 3
    const { position, normal } = g.attributes
    const color = new T.Color(finishes[finish][0])
    for (let i = 0; i < position.count; i++) {
      this.positions.push(position.getX(i) * 0.001, position.getY(i) * 0.001, position.getZ(i) * 0.001)
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i))
      this.colors.push(color.r, color.g, color.b)
      this.uv.push((finish + 0.5) / finishes.length, 0.5)
    }
    const src = g.index
    for (let i = 0; i < (src?.count ?? position.count); i++)
      this.indices.push(base + (src ? src.getX(i) : i))
  }

  shell(m: number, rows: Row[], bearing = 0, exponent = 0.86, segments = 24) {
    this.addPart(m, loft(rows, bearing, exponent, segments))
  }

  panel(
    m: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    roll = 0,
    pitch = 0,
    yaw = 0,
  ) {
    const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    this.addPart(m, g, x, y, z, roll, pitch, yaw)
  }

  hub(m: number, x: number, y: number, z: number, r: number, depth: number, axis: 'x' | 'y' | 'z') {
    this.addPart(
      m,
      new T.CylinderGeometry(r, r, depth, 16),
      x,
      y,
      z,
      axis === 'x' ? Math.PI / 2 : 0,
      axis === 'z' ? Math.PI / 2 : 0,
    )
  }

  bake(material: T.Material) {
    if (!this.positions.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.indices)
    this.positions = []
    this.colors = []
    this.normals = []
    this.indices = []
    this.uv = []
    const plate = new T.Mesh(g, material)
    plate.name = this.name + '_Plates'
    plate.receiveShadow = true
    this.add(plate)
  }
}
