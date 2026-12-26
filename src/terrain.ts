import { worldTextures } from './worldTextures.ts'
import { streetInk, streetUniforms } from './streetInk'
import { paintStreets } from './distantStreets'
import { terrainIndices, terrainStride } from './terrainLod'
import grassURL from '../assets/materials/leafy_grass_diff_1k.jpg'
import { concreteTexture } from './streetTextures'
import { footprintShadow } from './footprintShadow'
import { skyUniforms } from './climate'
import * as T from 'three'
import { cos30, eastScale, grids, southScale, type Region } from './elevation'
import { terrainHeight, shorelines, type Point } from './world'

const maps = import.meta.glob<string>('../assets/environment/*.jpg', {
  eager: true,
  import: 'default',
  query: '?url',
})

// At walking distance the orthophoto supplies land-cover and color. Ground
// grain comes from meter-scaled maps instead of stretching individual pixels.
function detailMap(src: string) {
  const t = worldTextures.load(src)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const grass = detailMap(grassURL),
  paving = concreteTexture()

const urbanGrid = (g: Region) => g.name === 'city' || g.name === 'north'

function ambientMap(g: Region) {
  const canvas = document.createElement('canvas')
  const side = urbanGrid(g) ? 3072 : 1536
  canvas.width = canvas.height = side
  const c = canvas.getContext('2d')!
  c.fillStyle = '#ff0000'
  c.fillRect(0, 0, side, side)
  c.scale(side / (g.right - g.x), side / (g.bottom - g.z))
  c.translate(-g.x, -g.z)
  paintStreets(c, g)
  c.globalCompositeOperation = 'multiply'
  c.fillStyle = '#b4b4b4'
  c.shadowBlur = g.name === 'north' ? 3 : urbanGrid(g) ? 6 : 8
  c.shadowColor = '#000b'
  c.fill(footprintShadow(g))
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}
function streetDetail(mat: T.MeshLambertMaterial, g: Region) {
  const ao = ambientMap(g)
  mat.userData.terrainSurface = { grass, paving, contact: ao, region: g.name }
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      ...streetUniforms,
      grass: { value: grass },
      paving: { value: paving },
      contact: { value: ao },
      quality: skyUniforms.highDetail,
    })
    shader.vertexShader =
      'varying vec3 worldP;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nworldP=position;',
      )
    shader.fragmentShader =
      `
    uniform sampler2D grass, paving, contact;
    uniform float quality;
    varying vec3 worldP;
    ${streetInk}
    ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      #include <map_fragment>
      vec3 landColor=diffuseColor.rgb;
      vec4 field=texture2D(contact,vMapUv);
      float road=clamp(field.b/max(.05,field.r),0.,1.);
      float reflectance=field.g/max(.01,field.b);
      // Reconstruct sharper boundaries from coverage at medium distance.
      // At long range preserve the area averages of the lower mip levels.
      vec2 footprint=fwidth(vMapUv)*vec2(textureSize(contact,0));
      float sharp=1.-smoothstep(.24,.86,max(footprint.x,footprint.y));
      road=mix(road,smoothstep(.3,.7,road),sharp);
      float sidewalk=smoothstep(.24,.31,reflectance);
      float curbTone=.115+.30*sidewalk+.11*smoothstep(.163,.205,reflectance);
      reflectance=mix(reflectance,curbTone,.72*sharp);
      float green=landColor.g-dot(landColor.rb,vec2(.55,.45));
      float coverage=smoothstep(.025,.29,green/(.025+landColor.g));
      float distanceToEye=length(cameraPosition-worldP);
      float closeUp=1.-smoothstep(38.,224.,distanceToEye);
      // Replace deep shadows baked into the ortho with restrained diffuse
      // albedo. Keep real ground variation under the dynamic sun and trees.
      vec3 soil=mix(vec3(.188,.184,.177),vec3(.076,.121,.045),coverage);
      vec3 base=mix(soil,landColor,.46);
      vec2 dx=dFdx(worldP.xz), dz=dFdy(worldP.xz);
      vec4 abrasion=wearAt(worldP.xz,dx,dz,(1.-smoothstep(29.,98.,distanceToEye))*step(.5,quality));
      float grain=1.;
      if(quality>.5){
        vec2 st=worldP.xz;
        float macro=texture2D(paving,st/26.).g;
        float small=texture2D(paving,st/3.6).g;
        vec3 blade=texture2D(grass,st/1.53).rgb;
        float fold=texture2D(grass,mat2(.8,-.6,.6,.8)*st/.83).g;
        grain=.66+macro*.77+small*.55;
        base=mix(base,soil,closeUp*.72)*mix(grain,.49+blade.g*4.5,coverage);
        // Broken stems reveal warm thatch below the greener ends. Rotate
        // the second scan to break up rows on the long Seattle Center lawns.
        float dry=clamp(.38+(macro-.23)*2.8+(small-.23)*1.1+blade.r*.23,0.,1.);
        float fibre=clamp(.07+blade.g*2.72+fold*1.34,.33,1.86);
        vec3 turf=mix(vec3(.086,.174,.057),vec3(.223,.234,.085),dry)*fibre;
        base=mix(base,turf,closeUp*coverage*.91);
        // Favor bare yards over planted areas and light concrete aprons.
        float gravel=(1.-smoothstep(.035,.29,coverage))*(1.-smoothstep(.17,.28,landColor.g));
        vec3 chips=vec3(1.48,1.26,1.05)*abrasion.w+vec3(.83*abrasion.x);
        base*=max(vec3(.2),1.+gravel*chips);
      }
      vec3 roadColor=mix(vec3(.9,.95,1.04),vec3(1.,.98,.92),smoothstep(.15,.32,reflectance));
      vec3 surface=mix(base,roadColor*reflectance*grain,road);
      float radius=quality<.5?185.:quality<1.5?390.:760.;
      float detail=1.-smoothstep(radius*.58,radius,distanceToEye);
      if(detail>.0){
        vec4 vector=detailStreet(worldP.xz,dx,dz,grain,abrasion);
        road=mix(road,vector.a,detail);
        surface=mix(surface,mix(base,vector.rgb,vector.a),detail);
      }
      diffuseColor.rgb=surface*max(.65,field.r);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Cool light reflected from neighbouring surfaces and warm, localized
        // evening illumination. Leave the near campus lighting pass intact.
        outgoingLight+=diffuseColor.rgb*vec3(.035,.048,.065)*(.35+.65*road);
        outgoingLight+=diffuseColor.rgb*vec3(.146,.156,.210)*closeUp*coverage*(1.-road);
        // Faint grazing sky sheen over the dry road, attenuated near walls.
        float angle=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        outgoingLight+=vec3(.0045,.0058,.008)*pow4(angle)*field.r*detail*road*grain;
        #include <opaque_fragment>
      `,
        )
  }
}

function material(g: Region) {
  const url = maps['../assets/environment/' + g.name + '.jpg']
  const map = url ? worldTextures.load(url) : null
  if (map) {
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
  }
  const mat = new T.MeshLambertMaterial({ map, vertexColors: true })
  if (g.name === 'ranges' || g.name === 'sound') {
    // FogExp2 reaches a solid color before Rainier. Approximate shorter optical
    // paths through the lower atmosphere for distant, elevated ridges.
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { cloudCover: skyUniforms.storm })
      shader.vertexShader =
        'varying float elevation;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n elevation=position.y;',
        )
      shader.fragmentShader =
        'uniform float cloudCover; varying float elevation;\n' +
        shader.fragmentShader.replace(
          '#include <fog_fragment>',
          `
        float sight = max(0.,vFogDepth);
        float layer = exp(-max(0.,elevation)*.00047);
        float baseline = min(1.0,fogDensity*6400.);
        float hazeFactor = (1. - exp(-sight * fogDensity * .74));
        float distant = smoothstep(2200.,15000.,sight);
        float opacity = mix(hazeFactor,.48+layer*.23+cloudCover*.38,distant);
        opacity += .15*smoothstep(7500.,36000.,sight);
        gl_FragColor.rgb = mix(gl_FragColor.rgb,fogColor,clamp(opacity*baseline,0.,1.));
      `,
        )
    }
  }
  if (urbanGrid(g) || g.name === 'corridor') {
    // Match the vector shoreline rather than making a stepped coast from DEM cells.
    const edge = document.createElement('canvas')
    edge.width = edge.height = g.name === 'north' ? 4096 : g.name === 'city' ? 2048 : 1024
    const ctx = edge.getContext('2d')!
    ctx.fillStyle = 'black'
    ctx.fillRect(0, 0, edge.width, edge.height)
    ctx.scale(edge.width / (g.right - g.x), edge.height / (g.bottom - g.z))
    ctx.translate(-g.x, -g.z)
    ctx.scale(1 / eastScale, 1 / southScale)
    ctx.rotate(-Math.PI / 6)
    ctx.beginPath()
    for (const ring of shorelines) {
      ctx.moveTo(ring[0].x, ring[0].z)
      for (const p of ring) ctx.lineTo(p.x, p.z)
      ctx.closePath()
    }
    ctx.fillStyle = 'white'
    ctx.fill('evenodd')
    mat.alphaMap = new T.CanvasTexture(edge)
    mat.alphaTest = 0.5
    if (map) streetDetail(mat, g)
  }
  return mat
}

// Each tile has its own bounding sphere. Nested layers share an edge and have
// no overlapping triangles, including at the highest-detail campus boundary.
function gridMesh(scene: T.Scene, g: Region, inner?: Region) {
  const mat = material(g)
  const tile = 112
  for (let iz = 0; iz < g.rows - 1; iz += tile)
    for (let ix = 0; ix < g.cols - 1; ix += tile) {
      const nx = Math.min(tile, g.cols - 1 - ix),
        nz = Math.min(tile, g.rows - 1 - iz)
      const size = (nx + 1) * (nz + 1)
      const pos = new T.BufferAttribute(new Float32Array(size * 3), 3)
      const uv = new T.BufferAttribute(new Float32Array(size * 2), 2)
      const tint = new T.BufferAttribute(new Float32Array(size * 3), 3)
      const indices: number[] = []
      let summit = 0
      for (let i = 0; i < size; i++) {
        const col = ix + (i % (nx + 1)),
          row = iz + Math.floor(i / (nx + 1))
        const a = g.x + col * g.step,
          b = g.z + row * g.step
        const e = a * eastScale,
          s = b * southScale
        const x = cos30 * e - 0.5 * s,
          z = 0.5 * e + cos30 * s
        const raw = g.heights[row * g.cols + col]
        const regional = g.name === 'sound' || g.name === 'ranges'
        let y = regional ? raw : Math.max(1.6, raw)
        if (regional && y < 0.2) y = -2
        // Distant terrain includes a first-order correction for Earth curvature.
        if (g.name === 'ranges') y -= Math.max(0, x * x + z * z - 400e6) / 12742000
        summit = Math.max(summit, y)
        pos.setXYZ(i, x, y, z)
        uv.setXY(i, col / (g.cols - 1), 1 - row / (g.rows - 1))
        if (!mat.map) {
          const snow = T.MathUtils.smoothstep(raw, 1550, 2300)
          tint.setXYZ(i, 0.042 + snow * 0.83, 0.088 + snow * 0.8, 0.083 + snow * 0.82)
        } else tint.setXYZ(i, 1.01, 1.01, 1.01)
        if (col === ix + nx || row === iz + nz) continue
        if (inner && a >= inner.x && a < inner.right && b >= inner.z && b < inner.bottom) continue
        indices.push(i, i + nx + 1, i + 1, i + 1, i + nx + 1, i + nx + 2)
      }
      if (!indices.length) continue
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', pos)
      geo.setAttribute('uv', uv)
      geo.setAttribute('color', tint)
      geo.setIndex(indices)
      geo.computeVertexNormals()
      const m = new T.Mesh(geo, mat)
      m.name = '3DEP ' + g.name
      m.userData.terrain = true
      // At sunset the ridge itself blocks direct light on east-facing
      // slopes. Only elevated city tiles enter the cached shadow pass.
      m.castShadow = urbanGrid(g) && summit > 40
      if (inner) {
        geo.computeBoundingSphere()
        const { center, radius } = geo.boundingSphere!
        // Precompute once to avoid rebuilding or uploading index buffers in
        // flight. The normal buffer always comes from the full DEM above.
        const original = geo.index!
        const vertices = pos.array as Float32Array
        const half = terrainIndices(nx, nz, indices, vertices, 2, urbanGrid(g))
        const quarter = terrainIndices(nx, nz, indices, vertices, 4, urbanGrid(g))
        const fineCount = original.count,
          halfCount = half.length,
          quarterCount = quarter.length
        const packed = new Uint16Array(fineCount + halfCount + quarterCount)
        packed.set(original.array)
        packed.set(half, fineCount)
        packed.set(quarter, fineCount + halfCount)
        geo.setIndex(new T.BufferAttribute(packed, 1))
        geo.setDrawRange(0, fineCount)
        m.userData.updateTerrain = (eye: T.Vector3, quality: number) => {
          const step = terrainStride(g.name, eye.distanceTo(center) - radius, quality)
          if (step === 1) geo.setDrawRange(0, fineCount)
          else if (step === 2) geo.setDrawRange(fineCount, halfCount)
          else geo.setDrawRange(fineCount + halfCount, quarterCount)
        }
      }
      m.receiveShadow = !inner || urbanGrid(g)
      scene.add(m)
    }
}

function seawall(scene: T.Scene, ring: Point[]) {
  const vertices: number[] = []
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length]
    const length = Math.hypot(a.x - b.x, a.z - b.z)
    if (length > 480) continue
    const count = Math.max(1, Math.ceil(length / 4))
    for (let j = 0; j < count; j++) {
      const t = j / count,
        u = (j + 1) / count
      const x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t
      const x2 = a.x + (b.x - a.x) * u,
        z2 = a.z + (b.z - a.z) * u
      const y = terrainHeight(x, z),
        y2 = terrainHeight(x2, z2)
      vertices.push(x, y, z, x, -100, z, x2, y2, z2, x, -100, z, x2, -100, z2, x2, y2, z2)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.computeVertexNormals()
  const wall = new T.Mesh(geo, new T.MeshLambertMaterial({ color: 0x595951, side: T.DoubleSide }))
  wall.userData.terrain = true
  scene.add(wall)
}
export function landscape(scene: T.Scene) {
  grids.forEach((g, i) => gridMesh(scene, g, grids[i - 1]))
  for (const ring of shorelines) seawall(scene, ring)
}
