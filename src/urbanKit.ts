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
export { material as streetMaterial }
material.userData.streetKit = timer
material.onBeforeCompile = (shader) => {
  shader.uniforms.clockSeconds = timer
  shader.uniforms.twilight = skyUniforms.darkness
  shader.uniforms.solar = skyUniforms.solar
  shader.uniforms.urbanSky = skyUniforms.skyMap
  shader.uniforms.urbanHasSky = skyUniforms.hasSky
  shader.vertexShader =
    'varying vec2 finish;\n' +
    shader.vertexShader
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nfinish=vec2(abs(uv.x),uv.y);')
      .replace(
        '#include <color_vertex>',
        `
        #include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          // A jacket dye only affects cloth. Preserve skin and accessories.
          if (uv.x >= 0.) vColor.rgb = color.rgb;
        #endif
      `,
      )
  shader.fragmentShader =
    `varying vec2 finish;
    uniform float clockSeconds;
    uniform float twilight;
    uniform vec3 solar;
    uniform sampler2D urbanSky;
    uniform bool urbanHasSky;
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
      metalnessFactor=finish.y< -2.5?.88:finish.y< -1.5?.37:finish.y<-.5?.54:(finish.x<.32)?.58:.12;
      `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
       if(finish.y< -1.5 && finish.y> -2.5){
        outgoingLight=outgoingLight*vec3(.57,.632,.72)+vec3(.006,.009,.013);
       }
       #include <opaque_fragment>`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
       float mode=finish.y;
       if(mode<-.5){
        // Environment plate follows the same rotation as the sunset sky.
        vec3 view=normalize(vViewPosition);
        vec3 ray=inverseTransformDirection(reflect(-view,normal),viewMatrix);
        float fresnel=pow(1.-abs(dot(view,normal)),3.);
        vec2 pano=equirectUv(ray);
        pano.x=fract(pano.x+.109375-atan(solar.z,solar.x)*.15915494);
        vec3 light=urbanHasSky?texture2D(urbanSky,pano).rgb:vec3(.48,.48,.6);
        float strip=smoothstep(-.08,.12,ray.y);
        vec3 sky=mix(vec3(.043,.038,.044),min(light,vec3(4.)),strip);
        float base=mode<-2.5?.133:mode<-1.5?.041:.019;
        totalEmissiveRadiance+=sky*(base+fresnel*.086);
       }else if(mode>2.5){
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
  // Negative roughness tags the parts that receive per-instance color.
  constructor(private dyeColor?: number) {}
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
      g.attributes.uv.setXY(i, c === this.dyeColor ? -rough : rough, light)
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
  private far?: T.InstancedMesh
  private cutoffSquared = 0
  private moved = new T.Vector3(Infinity, Infinity, Infinity)
  private detail = -1
  constructor(
    public name: string,
    private kit: StreetKit,
    public range = 270,
    private shadows = false,
    private distant?: StreetKit,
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
    const create = (kit: StreetKit) => {
      const m = new T.InstancedMesh(kit.build(), material, count)
      m.name = this.name
      if (this.name === 'Streetlights') m.userData.lampPoses = this.transforms
      m.frustumCulled = false
      m.castShadow = this.shadows
      m.receiveShadow = true
      m.count = 0
      // refresh marks the matrix version only after a move or quality change.
      // DynamicDrawUsage bypasses that check on the native WebGPU backend.
      scene.add(m)
      return m
    }
    this.instances = create(this.kit)
    if (this.distant) this.far = create(this.distant)
  }
  private distance(matrix: T.Matrix4) {
    const a = matrix.elements
    return (
      (a[12] - this.moved.x) ** 2 +
      (a[14] - this.moved.z) ** 2 +
      (0.65 * (a[13] - this.moved.y)) ** 2
    )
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
    this.cutoffSquared = [26, 44, 63, 92][quality] ** 2
    if (this.far) this.far.count = 0
    for (const pose of this.transforms) {
      const d = this.distance(pose)
      if (d < radius * radius) this.move(pose, d)
    }
    this.upload(m, force)
    if (this.far) this.upload(this.far, force)
  }
  private upload(mesh: T.InstancedMesh, streaming: boolean) {
    // Animated fleets append walkers and cars after refresh. Only fixed
    // street furniture already knows its final visible instance count.
    const buffer = mesh.instanceMatrix
    buffer.clearUpdateRanges()
    if (!streaming && mesh.count > 0) buffer.addUpdateRange(0, mesh.count * 16)
    if (streaming || mesh.count > 0) buffer.needsUpdate = true
  }
  move(matrix: T.Matrix4, d?: number, dye?: T.Color) {
    const m =
      this.far && (d ?? this.distance(matrix)) > this.cutoffSquared ? this.far : this.instances
    if (!m) return
    if (dye) {
      m.setColorAt(m.count, dye)
      m.instanceColor!.needsUpdate = true
    }
    m.setMatrixAt(m.count++, matrix)
  }
}
export const advanceLights = (seconds: number) => {
  timer.value = seconds
}
