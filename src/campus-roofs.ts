import * as T from 'three'
import { siteFinishGLSL } from './groundFinish.ts'
import { Fabric, V, tau, glass, graphite, metal } from './campus-kit.ts'
import { cos30, eastScale, grids, southScale } from './elevation.ts'
import { random, terrainHeight } from './world.ts'

// The campus meshes share finishes and have no UVs. Project a small periodic
// aggregate map in site meters, so streaks continue across adjacent panels.
function aggregateMap() {
  const rng = random(431)
  const tex = new T.DataTexture(
    Uint8Array.from({ length: 128 * 128 }, () => rng() * 256),
    128,
    128,
    T.RedFormat,
  )
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.needsUpdate = true
  return tex
}
const tex = aggregateMap()
function masonry() {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.045 })
  m.userData.campusAggregate = tex
  m.onBeforeCompile = (shader) => {
    shader.uniforms.aggregate = { value: tex }
    const fields = 'varying vec3 siteP; varying vec3 siteN;\n'
    shader.vertexShader =
      fields +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 siteP=position;
 siteN=normal;
 `,
      )
    shader.fragmentShader =
      fields +
      'uniform sampler2D aggregate;\n' +
      siteFinishGLSL +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
 #include <color_fragment>
 vec3 n=abs(siteN);
 vec2 uv=n.y>.78 ? siteP.xz : vec2(n.x>n.z ? siteP.z : siteP.x, siteP.y);
 float grain=texture2D(aggregate,uv*.31).r-.5;
 float stain=texture2D(aggregate,uv*.0035).r-.5;
 float streak=texture2D(aggregate,uv*vec2(.043,.0019)).r-.5;
 diffuseColor.rgb*=siteFinish(uv,siteP.y,siteN.y,grain,stain,streak);
 `,
      )
  }
  return m
}
const concrete = masonry()
export function finishExterior(g: Fabric) {
  const root = g.finish()
  const painted = root.getObjectByName(root.name + ' paint') as T.Mesh
  painted.material = concrete
}

// Short dark skirts at the foot of mechanical cabinets and a receding
// shadow line against the inside of each parapet stay in the paint batch.
export function plant(g: Fabric, x: number, y: number, z: number, pairs: number) {
  for (let j = 0; j < pairs; j++) {
    const cx = x + j * 4.04
    g.box(0x494c4b, cx, y + 0.04, z, 4.1, 0.08, 3.35)
    g.box(0x858680, cx, y + 0.41, z, 3.63, 0.69, 2.92)
    g.box(0xa9aaa2, cx, y + 0.77, z, 3.78, 0.12, 3.06)
    for (const s of [-1, 1]) {
      g.ring(0x353c40, y + 0.89, 0.72, 0.78, 0.17, 'paint', cx + 0.85 * s, z, 12)
      g.ring(0x797f7b, y + 1, 0.23, 0.24, 0.08, 'paint', cx + 0.85 * s, z, 8)
      for (let k = 0; k < 3; k++)
        g.box(0x50595b, cx, y + 0.18 + 0.19 * k, z + s * 1.465, 3.28, 0.097, 0.05)
    }
  }
}

export function membrane(g: Fabric, x: number, y: number, z: number, w: number, d: number) {
  g.box(0x555854, x, y - 0.06, z, w - 0.39, 0.12, d - 0.39)
  g.box(0x969894, x, y + 0.037, z, w - 1.08, 0.074, d - 1.08)
  for (const side of [-1, 1]) {
    g.box(0xa4a7a1, x + side * (w / 2 - 0.87), y + 0.091, z, 0.18, 0.035, d - 1.12)
    g.box(0x858782, x, y + 0.091, z + side * (d / 2 - 0.87), w - 1.13, 0.03, 0.16)
  }
}

// The 1998 east wing has a shallow spherical roof above a common podium.
// Fit to 2021 USGS returns in the Science Center local frame.
export function eastWing(g: Fabric) {
  const cx = 69.28,
    cz = -43.86,
    r = 27.88
  const top = 8.38
  g.box(0xa9a99e, 69, 0.61, -46, 48, 15.45, 55)
  g.box(0x8f928d, 72, 0.61, 13.5, 22, 15.45, 64)
  membrane(g, 69, top, -46, 48, 55)
  membrane(g, 72, top, 13.5, 22, 64)
  const edge = Math.acos((top + 12.03) / r)
  g.place(new T.SphereGeometry(r, 64, 11, 0, tau, 0, edge), 0xd6d4c8, V(cx, -12.03, cz))
  // Radial joints between wedge-shaped sections. Avoid overlapping all
  // of their ends at the crown.
  for (let i = 0; i < 28; i++) {
    const a = (tau * i) / 28
    const arc = (step: number) => {
      const theta = 0.058 + ((edge - 0.058) * step) / 7
      return V(
        cx + Math.sin(theta) * r * Math.cos(a),
        Math.cos(theta) * r - 12.01,
        cz + Math.sin(theta) * r * Math.sin(a),
      )
    }
    for (let k = 0; k < 7; k++) g.beam(0xaaa99f, arc(k), arc(k + 1), 0.061, 'paint', 0.075)
  }
  g.ring(0x999c98, 15.86, 1.7, 1.73, 0.15, 'paint', cx, cz, 24)
  g.ring(0x767976, top + 0.22, 19.18, 19.21, 0.45, 'paint', cx, cz, 64)
  // North lobby glazing, sill, entry canopy and fins wrapping the corner.
  g.box(glass, 69, 2.7, -73.54, 47.8, 10.1, 0.22, 'pane')
  g.box(glass, 93.06, 2.65, -46, 0.22, 10.1, 54.7, 'pane')
  for (const y of [1.1, 4, 6.4, 7.7]) {
    g.box(metal, 69, y, -73.72, 48, 0.16, 0.26, 'alloy')
    g.box(metal, 93.25, y, -46, 0.24, 0.16, 55, 'alloy')
  }
  for (let k = 0; k <= 24; k++) g.box(0xc2c5bf, 45 + k * 2, 3, -73.82, 0.13, 10, 0.34)
  for (let k = 0; k <= 27; k++) g.box(0xbec3c0, 93.3, 3, -73 + 2 * k, 0.35, 10, 0.13)
  g.box(graphite, 64, 4.1, -74.7, 21, 0.42, 3.9)
  g.box(0xb3b8b0, 64, 4.43, -74.7, 21.12, 0.16, 3.91)
  for (const z of [-70, -24]) {
    plant(g, 52, top + 0.08, z, 2)
    g.box(0x828e91, 60, top + 0.41, z, 7.6, 0.72, 1.48, 'alloy')
  }
  for (let i = 0; i < 10; i++) {
    g.box(0x686f6d, 83.05, 3.6, -15 + 6.1 * i, 0.28, 9.7, 0.17)
    g.box(0x5c7d87, 83.03, 4.8, -12.1 + 6.1 * i, 0.14, 4.4, 5.6, 'pane')
  }
}

export function armoryRoof(g: Fabric) {
  // The drill hall rises from 18.05 m at x=±21 to 22.55 m at x=0.
  // Its ridge extends south of the central entrance.
  const tilt = Math.atan2(4.5, 21)
  g.box(0x908f85, 0, 16.39, 14, 42, 3.1, 78)
  for (const side of [-1, 1]) {
    g.box(0xa3a49d, side * 10.5, 20.16, 14, 21.78, 0.38, 78.48, 'paint', 0, 0, -side * tilt)
    for (let k = -3; k <= 6; k++) {
      const z = k * 7.6 + 1
      g.beam(0x898984, V(0, 22.66, z), V(side * 21.15, 18.13, z), 0.115, 'paint', 0.19)
    }
    g.box(0x686f6e, 21.16 * side, 18, 14, 0.33, 0.5, 78.32)
    g.box(0x4d5f68, 21.03 * side, 16.63, 14, 0.16, 1.73, 77.5, 'pane')
    for (let k = 0; k <= 26; k++)
      g.box(0xc8c5bb, 21.19 * side, 16.66, -24 + k * 2.93, 0.15, 1.96, 0.16)
    for (const z of [-20, 9, 37]) plant(g, side * 26, 15.31, z, 2)
    g.box(0x818885, side * 27, 15.6, 8, 1.19, 0.68, 65, 'paint')
  }
  for (const z of [-25, 53]) {
    const angle = z > 0 ? 0 : Math.PI
    const shape = new T.Shape()
    shape.moveTo(-21, 17.7)
    shape.lineTo(0, 22.43)
    shape.lineTo(21, 17.7)
    shape.closePath()
    g.place(
      new T.ShapeGeometry(shape),
      0xc5c2b4,
      V(0, 0, z),
      'paint',
      new T.Quaternion().setFromAxisAngle(V(0, 1, 0), angle),
    )
    g.box(0x606b68, 0, 19.09, z, 16.8, 1.52, 0.37)
    for (let i = 0; i < 6; i++) g.box(0xaeb4ae, 0, 18.5 + i * 0.25, z, 17, 0.11, 0.48)
  }
  g.box(0xc0bdb0, 0, 22.61, 14, 0.63, 0.32, 78.8)
  plant(g, -19, 15.33, -34, 3)
  plant(g, 13, 15.33, -36, 2)
  g.box(0x999990, -6, 16.55, -38, 16, 2.5, 4.6)
  g.box(0x4c5557, -6, 17.85, -38, 15.5, 0.18, 3.96)
}

// Separate PV and skylight strips occupy the low southern atrium only.
export function atriumRoof(g: Fabric) {
  forecourt(g, 0, 89.7, 99, 11.6)
  for (const s of [-1, 1]) {
    g.box(0x2a3946, 34.5 * s, 7.42, 72, 39.6, 0.2, 22, 'pane')
    for (let j = 0; j < 3; j++) {
      const x = s * (21 + j * 13.5)
      g.box(0x1e3544, x, 7.64, 72, 12.68, 0.19, 20.4)
      for (let k = -3; k <= 3; k++) g.box(0x607787, x + k * 1.85, 7.76, 72, 0.064, 0.06, 20.4)
    }
    for (let k = -5; k <= 5; k++) g.box(0x687c83, 34.5 * s, 7.79, 72 + k * 2.02, 39.6, 0.046, 0.05)
    for (const x of [24, 41]) {
      g.box(0x334b51, x * s, 1.25, 84.29, 11.65, 6.8, 0.33, 'pane')
      g.box(0x132832, x * s, 3.47, 85.9, 13, 0.42, 5.3)
      for (let k = -3; k <= 3; k++)
        g.box(metal, x * s + k * 1.7, 0.48, 84.52, 0.12, 5.96, 0.21, 'alloy')
    }
  }
  g.box(0x527480, 0, 7.31, 72, 28.9, 0.23, 23.2, 'pane')
  for (let i = -7; i <= 7; i++) g.box(0x8f9f98, 2 * i, 7.49, 72, 0.16, 0.21, 23.3)
  for (let i = -3; i <= 3; i++) g.box(metal, 0, 7.5, 72 + 3.6 * i, 28.7, 0.16, 0.11)
  for (const y of [1.19, 3.21, 6.45]) g.box(0x879897, 0, y, 84.33, 105.87, 0.11, 0.21)
}

// A uniform paving grid cuts through sharp changes of slope at the Science
// Center. Use the 3DEP cell edges and split even partial cells on the same
// diagonal as the terrain. The campus axes already follow east and south.
export function forecourtSlab(p: T.Vector3, x: number, z: number, w: number, d: number) {
  const grid = grids[0]
  const dx = grid.step * eastScale,
    dz = grid.step * southScale
  const ox = grid.x * eastScale - (p.x * cos30 + p.z * 0.5)
  const oz = grid.z * southScale - (p.z * cos30 - p.x * 0.5)
  const left = (x - w / 2 - ox) / dx,
    right = (x + w / 2 - ox) / dx
  const near = (z - d / 2 - oz) / dz,
    far = (z + d / 2 - oz) / dz
  const positions: number[] = [],
    faces: number[] = []
  const corners = new Map<string, number>()
  function vertex(a: number, b: number) {
    const key = a.toFixed(7) + ',' + b.toFixed(7)
    const old = corners.get(key)
    if (old !== undefined) return old
    const u = ox + a * dx,
      v = oz + b * dz
    const grade = terrainHeight(p.x + cos30 * u - 0.5 * v, p.z + 0.5 * u + cos30 * v)
    const index = positions.length / 3
    positions.push(u, grade - p.y + 0.14, v)
    corners.set(key, index)
    return index
  }
  for (let i = Math.floor(left); i < right; i++) {
    const l = Math.max(i, left),
      r = Math.min(i + 1, right)
    for (let j = Math.floor(near); j < far; j++) {
      const n = Math.max(j, near),
        s = Math.min(j + 1, far)
      const cell = [
        [l, n],
        [l, s],
        [r, s],
        [r, n],
      ]
      const diagonal = i + j + 1
      for (const side of [-1, 1]) {
        const poly: number[] = []
        for (let k = 0; k < 4; k++) {
          const [a, b] = cell[k],
            [c, e] = cell[(k + 1) % 4]
          const t = a + b - diagonal,
            other = c + e - diagonal
          if (t * side >= 0) poly.push(vertex(a, b))
          if (t * other < 0)
            poly.push(vertex(a === c ? a : diagonal - b, b === e ? b : diagonal - a))
        }
        for (let k = 2; k < poly.length; k++) faces.push(poly[0], poly[k - 1], poly[k])
      }
    }
  }
  const slab = new T.BufferGeometry()
  slab.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  slab.setIndex(faces)
  slab.computeVertexNormals()
  return slab
}

// Ground section and benches follow the same DEM as the walking surface.
export function forecourt(g: Fabric, x: number, z: number, w: number, d: number) {
  const p = g.root.position
  const height = (u: number, v: number) =>
    terrainHeight(p.x + cos30 * u - 0.5 * v, p.z + 0.5 * u + cos30 * v) - p.y
  g.place(forecourtSlab(p, x, z, w, d), 0xb4afa2, V(0, 0, 0))
  for (const side of [-1, 1]) {
    const bx = x + w * 0.32 * side
    const level = height(bx, z)
    for (const a of [-1, 1]) g.box(graphite, bx + 1.3 * a, level + 0.18, z, 0.21, 0.86, 0.64)
    for (let j = -2; j <= 2; j++) g.box(0x856550, bx, level + 0.64, z + j * 0.14, 3.72, 0.1, 0.125)
    for (const b of [-3.15, 3.15]) {
      const center = height(bx + b, z)
      g.ring(0x868782, center + 0.31, 0.88, 0.76, 1.17, 'paint', bx + b, z, 12)
      g.ring(0x47443a, center + 0.91, 0.78, 0.78, 0.04, 'paint', bx + b, z, 12)
      for (let i = 0; i < 3; i++) {
        const a = (i * tau) / 3
        g.place(
          new T.SphereGeometry(0.51, 7, 4).scale(1, 0.77, 1),
          [0x496546, 0x46583c, 0x6e773e][i],
          V(bx + b + 0.35 * Math.cos(a), center + 1, z + 0.35 * Math.sin(a)),
        )
      }
    }
  }
}

// Use a local material variant for the water garden so moving ripples are
// restricted to the pool mesh inside the Science Center's glazing batch.
export function reflectingPools(g: Fabric) {
  const mesh = g.root.getObjectByName(g.root.name + ' pane') as T.Mesh<
    T.BufferGeometry,
    T.MeshStandardMaterial
  >
  const source = mesh.material,
    m = source.clone()
  const time = { value: 0 }
  m.onBeforeRender = () => {
    m.emissiveIntensity = source.emissiveIntensity
  }
  m.userData.campusAggregate = tex
  m.onBeforeCompile = (shader) => {
    shader.uniforms.rippleTime = time
    shader.uniforms.pondNoise = { value: tex }
    const fields = 'varying vec3 poolPoint; varying float isPool;\n'
    shader.vertexShader =
      fields +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   poolPoint=position;
   isPool=step(.98,normal.y)*step(.75,position.y)*step(position.y,1.38);
   `,
      )
    shader.fragmentShader =
      fields +
      'uniform sampler2D pondNoise; uniform float rippleTime;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
   #include <normal_fragment_maps>
   if(isPool>.99){
     vec2 p=poolPoint.xz;
     float t=rippleTime;
     vec2 a=texture2D(pondNoise,p*.025+t*vec2(.002,.004)).rr;
     a.y=texture2D(pondNoise,p*.063-t*vec2(.003,.005)).r;
     vec2 b=texture2D(pondNoise,p.yx*vec2(.065,.014)+t*.004).rr;
     b.y=texture2D(pondNoise,p.yx*.019-t*.003).r;
     vec2 tilt=(a+b-1.)*.056;
     normal=normalize(normal+mat3(viewMatrix)*vec3(tilt.x,0.,tilt.y));
     roughnessFactor=.18;
     metalnessFactor=.07;
     float grazing=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),3.);
     diffuseColor.rgb=vec3(.029,.145,.151)*(.82+.28*b.y);
     totalEmissiveRadiance=vec3(.18,.22,.25)*grazing;
   }
   `,
      )
  }
  mesh.material = m
  return (elapsed: number) => {
    time.value = elapsed
  }
}
