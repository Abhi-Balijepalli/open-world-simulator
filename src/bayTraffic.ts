import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { baySimulation, type Craft } from './bayDynamics.ts'
import type { Player } from './world.ts'

type XYZ = [number, number, number]
const white = 0xeeeadd,
  steel = 0x9babb2,
  dark = 0x15232e,
  glass = 0x143443
const wood = 0xa06a43,
  orange = 0xff5723

// Keep painted surfaces, brightwork and windows in one draw per craft. Each
// vertex selects a single roughness/metalness pair from the three finishes.
function paint() {
  const map = new T.DataTexture(
    new Uint8Array([0, 153, 8, 255, 0, 82, 200, 255, 0, 35, 120, 255]),
    3,
    1,
  )
  map.needsUpdate = true
  return new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughnessMap: map,
    metalnessMap: map,
    roughness: 1,
    metalness: 1,
  })
}

function hull(sail: boolean, trim: number) {
  const parts: T.BufferGeometry[] = []
  function add(g: T.BufferGeometry, color: number) {
    const geo = g.index ? g.toNonIndexed() : g
    const tint = new T.Color(color)
    const n = geo.attributes.position.count
    const rgb = new T.BufferAttribute(new Float32Array(n * 3), 3)
    const uv = new T.BufferAttribute(new Float32Array(n * 2), 2)
    const finish = color === steel ? 1 : color === glass ? 2 : 0
    for (let i = 0; i < n; i++) {
      rgb.setXYZ(i, tint.r, tint.g, tint.b)
      uv.setXY(i, (finish + 0.5) / 3, 0.5)
    }
    geo.setAttribute('color', rgb)
    geo.setAttribute('uv', uv)
    parts.push(geo)
  }
  function block(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    add(new T.BoxGeometry(w, h, d).translate(x, y, z), c)
  }
  function spar(c: number, a: XYZ, b: XYZ, r = 0.024) {
    const delta = new T.Vector3(...b).sub(new T.Vector3(...a))
    const beam = new T.CylinderGeometry(r, r, delta.length(), 6)
    beam.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize()),
    )
    add(beam.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), c)
  }
  function strip(c: number, vertices: number[]) {
    const facets = []
    for (let i = 2; i < vertices.length / 3; i += 2) facets.push(i - 2, i - 1, i, i, i - 1, i + 1)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    g.setIndex(facets)
    g.computeVertexNormals()
    add(g, c)
  }
  // Transom to stem. Each station defines the sheer, beam and waterline.
  const stations = [
    [-5.75, sail ? 1.22 : 1.63, 0.94],
    [-4.2, 1.73, 0.9],
    [-2, 1.87, 0.88],
    [0, 1.84, 0.95],
    [2, 1.62, 1.07],
    [3.5, 1.23, 1.19],
    [4.8, 0.62, 1.33],
    [5.85, 0.025, 1.45],
  ]
  const fiberglass = sail ? white : trim
  block(dark, 0, 0.14, -5.74, 2 * stations[0][1], 1.5, 0.04)
  strip(
    white,
    stations.flatMap(([z, w, h]) => [-w, h, z, w, h, z]),
  )
  for (const s of [-1, 1]) {
    const layers = [
      [0.02, -0.78, 0x661f1b],
      [0.84, -0.19, dark],
      [0.92, 0.06, fiberglass],
      [0.97, 0.69, sail ? trim : dark],
      [0.99, 0.82, fiberglass],
      [1, 0.94, steel],
      [1, 1, white],
    ]
    let previous: XYZ | undefined
    for (let j = 1; j < layers.length; j++) {
      const [w0, y0, c] = layers[j - 1],
        [w1, y1] = layers[j]
      strip(
        c,
        stations.flatMap(([z, w, h]) => [s * w * w0, h * y0, z, s * w * w1, h * y1, z]),
      )
    }
    for (const [z, w, h] of stations) {
      const rail: XYZ = [s * w, h + 0.65, z]
      if (previous) spar(steel, previous, rail, 0.019)
      spar(steel, [s * w, h, z], rail)
      previous = rail
    }
    for (const z of [-3, -1, 1, 2.35])
      block(glass, s * (1.82 - 0.076 * Math.abs(z + 0.8)), 0.43, z, 0.11, 0.19, 0.51)
    spar(steel, [s * 1.41, 1, -4.6], [s * 1.41, 1, -4.22], 0.07)
    block(s < 0 ? 0xc02f20 : 0x17895b, s * 1.24, 1.86, 3.5, 0.095, 0.115, 0.24)
  }
  const cabin = sail ? 1.46 : 2.61
  block(white, 0, (0.83 + cabin) / 2, 0.12, 2.39, cabin - 0.83, 4.77)
  block(glass, 0, cabin - 0.18, 0.12, 2.43, sail ? 0.22 : 0.88, 4.83)
  block(white, 0, cabin + 0.28, 0.12, 2.67, 0.14, 5.03)
  block(trim, 0, cabin + 0.32, 0.12, 2.69, 0.046, 5.04)
  for (const z of [-2.26, -0.94, 0.41, 1.71, 2.51])
    block(white, 0, cabin - 0.18, z, 2.48, sail ? 0.33 : 0.9, 0.095)
  for (const x of [-0.39, 0.39]) block(white, x, cabin - 0.18, 0.12, 0.06, sail ? 0.33 : 0.9, 4.9)
  block(wood, 0, 0.94, -3.95, 2.38, 0.14, 2.67)
  for (const s of [-1, 1]) block(white, s * 0.96, 1.16, -3.98, 0.49, 0.45, 2.23)
  add(new T.TorusGeometry(0.32, 0.086, 6, 20).translate(0, 1.31, -5.79), orange)
  if (sail) {
    block(dark, 0, -1.02, 0, 0.22, 1.8, 1.65)
    spar(steel, [0, 1, 0.84], [0, 15.1, 0.84], 0.084)
    spar(steel, [0, 2.77, 0.84], [0.64, 2.77, -4.47], 0.079)
    spar(steel, [0, 14.9, 0.84], [0, 1.49, 5.84], 0.017)
    for (const s of [-1, 1]) {
      spar(steel, [s * 1.68, 1.02, 0.26], [0, 14.3, 0.84], 0.016)
      spar(steel, [s * 1.29, 8.6, 0.84], [0, 8.6, 0.84], 0.031)
    }
    // Stitched panels have camber across the chord and twist towards the head.
    function canvas(jib: boolean) {
      function vertex(row: number, col: number): XYZ {
        const u = col / 8,
          v = row / 16
        const foot = jib ? 5.77 : 0.74,
          clew = jib ? 1.05 : -4.46
        const x = (0.63 * u + 0.51 * Math.sin(Math.PI * u)) * (1 - v) * (jib ? 0.68 : 1)
        return [
          x,
          (jib ? 1.86 : 2.88) + (jib ? 11.91 : 11.82) * v,
          (foot + (clew - foot) * u) * (1 - v) + (jib ? 1.29 : 0.53) * v,
        ]
      }
      for (let r = 0; r < 16; r++) {
        const points = []
        for (let k = 0; k <= 8; k++) points.push(...vertex(r, k), ...vertex(r + 1, k))
        strip(r === 2 || r === 13 ? trim : r % 2 ? 0xfdf8eb : 0xecebe2, points)
        if (r % 3 === 0) spar(0xc5c4b8, vertex(r, 6), vertex(r, 8), 0.017)
      }
    }
    canvas(false)
    canvas(true)
  } else {
    // Enclosed pilothouse launch with radar, grab rails and twin outboards.
    block(white, 0, 3.09, -0.2, 1.5, 0.4, 1.12)
    spar(steel, [0, 3.27, -0.2], [0, 4.56, -0.2], 0.065)
    block(white, 0, 4.19, -0.2, 1.38, 0.17, 0.2)
    block(orange, 0, 4.57, -0.2, 0.12, 0.2, 0.13)
    for (const s of [-1, 1]) {
      block(dark, s * 0.55, 0.56, -6.12, 0.77, 1.46, 0.83)
      block(steel, s * 0.55, 0.83, -6.12, 0.79, 0.17, 0.85)
      spar(steel, [s * 1.14, 2.95, -1.1], [s * 1.14, 4.89, -1.93])
      spar(steel, [s * 1.51, 1.6, -4.1], [s * 1.51, 1.6, 2.25], 0.031)
      for (const z of [-2.9, -1.2, 0.4]) spar(dark, [s * 1.87, 1.03, z], [s * 1.93, 0.28, z], 0.17)
    }
  }
  return mergeGeometries(parts)
}

// One world-space triangle strip per trail in a shared dynamic buffer. Sample
// the course astern, so a wake keeps its bend as the helmsman rounds a turn.
function trails(scene: T.Scene, boats: Craft[]) {
  const segments = 36
  const size = boats.length * (segments + 1) * 2
  const pos = new T.BufferAttribute(new Float32Array(size * 3), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(size * 2), 2)
  const strength = new T.BufferAttribute(new Float32Array(size), 1).setUsage(T.DynamicDrawUsage)
  const indices: number[] = []
  for (const [n, boat] of boats.entries()) {
    for (let k = 0; k <= segments; k++) {
      const i = 2 * (n * (segments + 1) + k)
      const d = ((boat.sail ? 44 : 72) * k) / segments
      uv.setXY(i, -(3.1 + d * 0.4), d)
      uv.setXY(i + 1, 3.1 + d * 0.4, d)
      if (k > 0) indices.push(i - 2, i - 1, i, i, i - 1, i + 1)
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setIndex(indices)
  geometry.setAttribute('position', pos)
  geometry.setAttribute('uv', uv)
  geometry.setAttribute('strength', strength)
  const foam = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      attribute float strength;
      varying vec2 wake;
      varying float opacity;
      void main(){
        wake=uv;
        opacity=strength;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform float time;
      varying vec2 wake;
      varying float opacity;
      float hash(vec2 p) {
        vec3 q=fract(p.xyx*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
      float spray(vec2 p){
        vec2 base=floor(p), t=smoothstep(0.,1.,fract(p));
        return mix(mix(hash(base),hash(base+vec2(1,0)),t.x),
                   mix(hash(base+vec2(0,1)),hash(base+1.),t.x),t.y);
      }
      void main(){
        float d=wake.y, x=abs(wake.x);
        vec2 grain=vec2(wake.x*2.,d-time*4.);
        float aeration=spray(grain)*.58+spray(grain*3.6)*.42;
        float edge=x-d*.31-.38+(aeration-.5)*(.9+d*.046);
        float crest=(1.-smoothstep(.04,.64+d*.04,abs(edge)));
        float ripple=.33*(1.-smoothstep(.04,.59,abs(edge+1.5)));
        float wash=(1.-smoothstep(0.,1.8+d*.058,x))*smoothstep(9.,13.,d);
        float amount=(crest+ripple+wash)*smoothstep(.1,.8,aeration);
        gl_FragColor=vec4(.82,.95,1.,min(.92,amount*opacity*smoothstep(0.,3.,d)));
      }`,
  })
  const mesh = new T.Mesh(geometry, foam)
  mesh.name = 'Bow waves and stern wash'
  mesh.frustumCulled = false
  scene.add(mesh)
  const point = new T.Vector3(),
    tangent = new T.Vector3()
  return (time: number, visible: number[]) => {
    mesh.visible = visible.some((v) => v > 0)
    if (!mesh.visible) return
    foam.uniforms.time.value = time
    for (const [n, b] of boats.entries()) {
      const offset = 2 * n * (segments + 1)
      if (!visible[n]) {
        strength.array.fill(0, offset, offset + 2 * (segments + 1))
        continue
      }
      const power = (visible[n] * (b.sail ? 0.63 : 1) * b.speed) / b.cruise
      for (let k = 0; k <= segments; k++) {
        const i = offset + k * 2
        const s = b.distance + 5.82 - uv.getY(i)
        b.track.sample(s, point)
        b.track
          .sample(s + 2, tangent)
          .sub(point)
          .normalize()
        const dx = tangent.z * uv.getX(i + 1),
          dz = -tangent.x * uv.getX(i + 1)
        pos.setXYZ(i, point.x - dx, 0.04, point.z - dz)
        pos.setXYZ(i + 1, point.x + dx, 0.04, point.z + dz)
        const value = power * (1 - k / segments) ** 1.4
        strength.setX(i, value)
        strength.setX(i + 1, value)
      }
    }
    pos.needsUpdate = strength.needsUpdate = true
  }
}

export function bayTraffic(scene: T.Scene) {
  const sim = baySimulation()
  const material = paint()
  const sloops = [hull(true, 0x154e61), hull(true, 0x993021)]
  const launches = [hull(false, 0xb44621), hull(false, 0x164059)]
  const models = sim.boats.map(({ sail }, i) => {
    const mesh = new T.Mesh((sail ? sloops : launches)[i % 2], material)
    mesh.name = (sail ? 'Sloop ' : 'Launch ') + (i + 1)
    scene.add(mesh)
    return mesh
  })
  const visibility = sim.boats.map(() => 0)
  const wakes = trails(scene, sim.boats)
  return (dt: number, p: Player, low: boolean) => {
    const time = sim.step(dt, p)
    const range = low ? 1100 : 2600
    for (let i = 0; i < models.length; i++) {
      const boat = sim.boats[i],
        mesh = models[i]
      const distance = Math.hypot(boat.position.x - p.x, p.y, boat.position.z - p.z)
      mesh.visible = distance < (p.y < 0 ? 240 : range)
      visibility[i] = p.y < 0 ? 0 : 1 - T.MathUtils.smoothstep(distance, range * 0.64, range)
      if (!mesh.visible) continue
      mesh.position.copy(boat.position)
      mesh.rotation.set(boat.pitch, boat.yaw, boat.roll, 'YXZ')
    }
    wakes(time, visibility)
  }
}
