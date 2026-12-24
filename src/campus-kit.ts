import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { Site } from './campus-sites.ts'

export const tau = Math.PI * 2
export const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
export const polar = (a: number, r: number, y: number) => V(r * Math.cos(a), y, r * Math.sin(a))
export const glass = 0x3f5c69,
  enamel = 0xebe8df,
  stone = 0xb8b4ab,
  graphite = 0x303842,
  metal = 0x929da3

const boxGeometry = new T.BoxGeometry()
const beamGeometry = new T.CylinderGeometry(1, 1, 1, 8, 1, true)
// Precomputed illumination approximates individual uplights without adding
// per-fragment dynamic lights to the rest of the city.
const wash = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.54,
  metalness: 0.14,
  emissive: 0xffcb93,
  emissiveIntensity: 0,
})
wash.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying float beamWash;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    float h = position.y;
    beamWash = .065+.54*exp(-abs(h-8.)*.076)+.54*exp(-abs(h-144.)*.073);
    beamWash += .34*exp(-abs(h-38.)*.16);`,
    )
  shader.fragmentShader =
    'varying float beamWash;\n' +
    shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `
    #include <emissivemap_fragment>
    totalEmissiveRadiance *= beamWash;`,
    )
}
const finishes = {
  wash,
  interior: new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.21,
    metalness: 0.63,
    emissive: 0xffb465,
    emissiveIntensity: 0,
  }),
  paint: new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.59,
    metalness: 0.12,
  }),
  pane: new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.17,
    metalness: 0.74,
    envMapIntensity: 1.5,
    emissive: 0xffc387,
    emissiveIntensity: 0,
  }),
  alloy: new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.62,
    envMapIntensity: 1.25,
  }),
  light: new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
}
type Finish = keyof typeof finishes

export function nightLighting(darkness: number) {
  const glow = darkness * darkness
  finishes.pane.emissiveIntensity = glow * 0.17
  finishes.interior.emissiveIntensity = glow * 2.4
  finishes.wash.emissiveIntensity = glow * 1.07
}

/** Static architectural detail grouped by finish, one draw per finish per site.
 *  Campus local axes run east and south. All dimensions here are meters. */
export class Fabric {
  root = new T.Group()
  private parts = new Map<Finish, T.BufferGeometry[]>()

  constructor(parent: T.Object3D, site?: Site) {
    parent.add(this.root)
    if (site) {
      this.root.name = site.name
      this.root.position.set(site.x, site.base, site.z)
      this.root.rotation.y = -Math.PI / 6
    }
  }

  place(
    g: T.BufferGeometry,
    color: number,
    pos: T.Vector3,
    finish: Finish = 'paint',
    rotation = new T.Quaternion(),
    scale = V(1, 1, 1),
  ) {
    const geom = g.index ? g.clone() : g
    if (!geom.index)
      geom.setIndex(Array.from({ length: geom.getAttribute('position').count }, (_, i) => i))
    geom.deleteAttribute('uv')
    geom.clearGroups()
    const tint = new T.Color(color)
    const n = geom.getAttribute('position').count,
      rgb = new Float32Array(n * 3)
    for (let j = 0; j < n; j++) tint.toArray(rgb, 3 * j)
    geom.setAttribute('color', new T.BufferAttribute(rgb, 3))
    geom.applyMatrix4(new T.Matrix4().compose(pos, rotation, scale))
    if (!this.parts.has(finish)) this.parts.set(finish, [])
    this.parts.get(finish)!.push(geom)
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    finish: Finish = 'paint',
    yaw = 0,
    pitch = 0,
    roll = 0,
  ) {
    const q = new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, roll, 'YXZ'))
    this.place(boxGeometry, c, V(x, y, z), finish, q, V(w, h, d))
  }
  beam(c: number, a: T.Vector3, b: T.Vector3, r: number, finish: Finish = 'paint', width?: number) {
    const axis = b.clone().sub(a)
    const length = axis.length()
    if (length < 0.0001) return
    const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize())
    this.place(
      width ? boxGeometry : beamGeometry,
      c,
      a.clone().lerp(b, 0.5),
      finish,
      q,
      V(width ?? r, length, r),
    )
  }
  ring(
    c: number,
    y: number,
    top: number,
    bottom: number,
    h: number,
    finish: Finish = 'paint',
    x = 0,
    z = 0,
    segments = 72,
  ) {
    this.place(new T.CylinderGeometry(top, bottom, h, segments), c, V(x, y, z), finish)
  }
  tube(c: number, points: T.Vector3[], r: number, steps = 20, finish: Finish = 'paint') {
    this.place(
      new T.TubeGeometry(new T.CatmullRomCurve3(points), steps, r, 6),
      c,
      V(0, 0, 0),
      finish,
    )
  }
  // Parametric skin. Rows progress up the surface, columns along its contour.
  skin(
    c: number,
    cols: number,
    rows: number,
    point: (u: number, v: number) => T.Vector3,
    finish: Finish = 'alloy',
  ) {
    const g = new T.BufferGeometry(),
      vertices: number[] = [],
      faces: number[] = []
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const p = point(i / cols, j / rows)
        vertices.push(p.x, p.y, p.z)
        const k = j * (cols + 1) + i
        if (i < cols && j < rows)
          faces.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2)
      }
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.setIndex(faces)
    g.computeVertexNormals()
    this.place(g, c, V(0, 0, 0), finish)
  }
  finish() {
    for (const [key, parts] of this.parts) {
      const mesh = new T.Mesh(mergeGeometries(parts), finishes[key])
      mesh.name = this.root.name + ' ' + key
      mesh.userData.campusSolid = key !== 'light'
      mesh.castShadow = mesh.receiveShadow = key !== 'light'
      this.root.add(mesh)
    }
    this.parts.clear()
    return this.root
  }
}

/** Painted lettering, using the public facility name in neutral type. */
export function lettering(
  parent: T.Object3D,
  label: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  angle = 0,
  color = '#f4f4ec',
) {
  const sheet = document.createElement('canvas')
  sheet.width = 1024
  sheet.height = 128
  const ctx = sheet.getContext('2d')!
  ctx.font = 'bold 82px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.fillText(label, 512, 67, 1004)
  const ink = new T.CanvasTexture(sheet)
  ink.colorSpace = T.SRGBColorSpace
  ink.anisotropy = 4
  const text = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map: ink,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  text.position.set(x, y, z)
  text.rotation.y = angle
  parent.add(text)
}
