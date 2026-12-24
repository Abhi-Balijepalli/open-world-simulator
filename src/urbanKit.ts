import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { skyUniforms } from './climate'
import { terrainHeight } from './world'

export const dark = 0x222932,
  steel = 0x83919a,
  ivory = 0xeae9dd
const unitBox = new T.BoxGeometry()
const unitCylinder = new T.CylinderGeometry(0.5, 0.5, 1, 10)
const unitBall = new T.SphereGeometry(0.5, 9, 7)
const timer = { value: 0 }
const material = new T.MeshStandardMaterial({ vertexColors: true })
material.onBeforeCompile = (shader) => {
  shader.uniforms.clockSeconds = timer
  shader.uniforms.twilight = skyUniforms.darkness
  shader.vertexShader =
    'varying vec2 finish;\n' +
    shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nfinish=uv;')
  shader.fragmentShader =
    `varying vec2 finish;
    uniform float clockSeconds;
    uniform float twilight;
    ` +
    shader.fragmentShader
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
      roughnessFactor=finish.x;
      `,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
      metalnessFactor=(finish.x<.32)?.58:.12;
      `,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
       float mode=finish.y;
       if(mode>2.5){
         float elapsed=mod(clockSeconds+(mode>5.5?16.:0.),32.);
         float display=elapsed<13.?5.:elapsed<15.?4.:3.;
         float phase=mode>5.5?mode-3.:mode;
         if(abs(phase-display)<.2)totalEmissiveRadiance=diffuseColor.rgb*4.;
         else diffuseColor.rgb*=.028;
       }else if(mode>.5){
         totalEmissiveRadiance=diffuseColor.rgb*(mode<1.5?.5+twilight*3.5:.35+twilight*2.);
       }`,
      )
}

// A single material handles opaque coatings, low-roughness glass and lamps.
// UV stores per-part roughness and light channel, shared across all instances.
export class StreetKit {
  private parts: T.BufferGeometry[] = []
  add(
    geo: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    w = 1,
    h = 1,
    d = 1,
    rough = 0.55,
    light = 0,
    pitch = 0,
    yaw = 0,
    roll = 0,
  ) {
    const g = geo.clone()
    g.clearGroups()
    g.scale(w, h, d).rotateX(pitch).rotateY(yaw).rotateZ(roll).translate(x, y, z)
    const n = g.attributes.position.count
    const colors = new Float32Array(n * 3)
    const tint = new T.Color(c)
    for (let i = 0; i < n; i++) {
      tint.toArray(colors, i * 3)
      g.attributes.uv.setXY(i, rough, light)
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    this.parts.push(g)
  }
  box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rough = 0.55,
    light = 0,
    pitch = 0,
    yaw = 0,
    roll = 0,
  ) {
    this.add(unitBox, c, x, y, z, w, h, d, rough, light, pitch, yaw, roll)
  }
  pole(
    c: number,
    x: number,
    y: number,
    z: number,
    d: number,
    h: number,
    axis: 'x' | 'y' | 'z' = 'y',
    light = 0,
  ) {
    this.add(
      unitCylinder,
      c,
      x,
      y,
      z,
      d,
      h,
      d,
      0.42,
      light,
      axis === 'z' ? Math.PI * 0.5 : 0,
      0,
      axis === 'x' ? Math.PI * 0.5 : 0,
    )
  }
  oval(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rough = 0.46,
    light = 0,
  ) {
    this.add(unitBall, c, x, y, z, w, h, d, rough, light)
  }
  build() {
    const merged = mergeGeometries(this.parts)
    this.parts = []
    return merged
  }
}

export type Frame = { x: number; z: number; dx: number; dz: number }
export function heading(p: Frame, sign = 1) {
  return Math.atan2(-sign * p.dx, -sign * p.dz)
}
export function roadPose(p: Frame, lift = 0.15) {
  return new T.Vector3(p.x, terrainHeight(p.x, p.z) + lift, p.z)
}

// Keep a compact instance buffer per prototype. Distant details never enter
// the vertex shader. Static buffers refresh only after meaningful travel.
export class Fleet {
  private transforms: T.Matrix4[] = []
  private instances?: T.InstancedMesh
  private moved = new T.Vector3(Infinity, Infinity, Infinity)
  private detail = -1
  constructor(
    public name: string,
    private kit: StreetKit,
    public range = 270,
    private shadows = false,
  ) {}
  place(p: Frame, sign: number, lift = 0.15, turn = 0) {
    const m = new T.Matrix4().makeRotationY(heading(p, sign) + turn)
    m.setPosition(roadPose(p, lift))
    this.transforms.push(m)
  }
  park(matrix: T.Matrix4) {
    this.transforms.push(matrix.clone())
  }
  mount(scene: T.Scene, additional = 0) {
    const count = this.transforms.length + additional
    if (!count) return
    const m = new T.InstancedMesh(this.kit.build(), material, count)
    m.name = this.name
    if (this.name === 'Streetlights') m.userData.lampPoses = this.transforms
    m.frustumCulled = false
    m.castShadow = this.shadows
    m.receiveShadow = true
    m.count = 0
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.instances = m
    scene.add(m)
  }
  refresh(camera: T.Camera, quality: number, force = false) {
    const m = this.instances
    if (
      !m ||
      (!force && this.detail === quality && this.moved.distanceToSquared(camera.position) < 625)
    )
      return
    this.moved.copy(camera.position)
    this.detail = quality
    m.count = 0
    const radius = this.range * [0.5, 0.75, 1, 1.45][quality]
    for (const pose of this.transforms) {
      const a = pose.elements
      if (
        (a[12] - this.moved.x) ** 2 +
          (a[14] - this.moved.z) ** 2 +
          (0.65 * (a[13] - this.moved.y)) ** 2 <
        radius * radius
      ) {
        m.setMatrixAt(m.count++, pose)
      }
    }
    m.instanceMatrix.needsUpdate = true
  }
  move(matrix: T.Matrix4) {
    const m = this.instances
    if (m) m.setMatrixAt(m.count++, matrix)
  }
}
export const advanceLights = (seconds: number) => {
  timer.value = seconds
}
