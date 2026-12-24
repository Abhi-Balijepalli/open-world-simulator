import * as T from 'three'
import crowns from '../assets/vegetation/crowns.json' with { type: 'json' }
import { landmarkFootprint } from './campus-sites'
import type { Building } from './buildings'
import { clamp, grid, inside, land, random, terrainHeight } from './world'
import { skyUniforms } from './climate'
import { nearby } from './streets'
import { treeWells } from './vegetationWells'
import { foliageAtlas } from './vegetationAtlas'
import { treeModel, understory } from './vegetationMesh'

// Center each inferred crown over its bare-earth sample, excluding roads and
// whichever buildings are actually in the current game (including local imports).
function grove(buildings: Building[]) {
  const cells = new Map<number, Building[]>()
  for (const b of buildings) {
    for (let i = Math.floor((b.x - b.w * 0.5) / 64); i <= Math.floor((b.x + b.w * 0.5) / 64); i++)
      for (
        let j = Math.floor((b.z - b.d * 0.5) / 64);
        j <= Math.floor((b.z + b.d * 0.5) / 64);
        j++
      ) {
        const id = i * 1024 + j
        if (!cells.has(id)) cells.set(id, [])
        cells.get(id)!.push(b)
      }
  }
  const result = []
  const firs = [0x3a6242, 0x447055, 0x4d7552, 0x507051]
  const broadleaf = [0x718b56, 0x859854, 0x768f50, 0x5e7b4f, 0x94a05a, 0x52744c, 0x658b61]
  for (const [e, s, dm, light] of crowns) {
    const point = grid(47.6205 - s / 111200, -122.3493 + e / 75000)
    const { x, z } = point
    if (!land(x, z) || landmarkFootprint(x, z)) continue
    const id = Math.floor(x / 64) * 1024 + Math.floor(z / 64)
    if (cells.get(id)?.some((b) => inside(b.ring, point))) continue
    const gap = nearby(x, z, 5).clearance
    if (gap < 0.32) continue
    const rnd = random(e * 3667 + s * 37213)
    const height = dm * 0.1
    const fir = dm > 105 && rnd() < (dm > 204 ? 0.69 : light < 81 ? 0.45 : 0.13)
    const colors = fir ? firs : broadleaf
    const color = new T.Color(colors[Math.floor(rnd() * colors.length)]).multiplyScalar(
      clamp(light / 86, 0.72, 1.22),
    )
    const width = Math.min(20, height) * (rnd() * 0.4 + 0.78)
    const y = terrainHeight(x, z)
    const matrix = new T.Matrix4().makeRotationY(rnd() * Math.PI * 2)
    matrix.scale(new T.Vector3(width, height, width * (0.85 + rnd() * 0.3))).setPosition(x, y, z)
    const plants = gap > 5.7 && rnd() < 0.74
    result.push({ x, y, z, matrix, color, fir, height, width, plants, gap })
  }
  return result
}

function contactMaterial() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#000000bf')
  g.addColorStop(0.18, '#00000066')
  g.addColorStop(0.56, '#00000029')
  g.addColorStop(1, '#00000000')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c),
    transparent: true,
    depthWrite: false,
  })
}

function foliageMaterial(time: { value: number }) {
  const material = new T.MeshLambertMaterial({
    map: foliageAtlas(),
    vertexColors: true,
    alphaTest: 0.28,
    side: T.DoubleSide,
    alphaToCoverage: true,
  })
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
  const lean = `
    #include <begin_vertex>
    vec2 local = instanceMatrix[3].xz;
    // Preserve connected wood while giving each specimen a unique lean and twist.
    float bend = max(0.,position.y);
    transformed.xz+=bend*vec2(sin(local.x*.711),cos(local.y))*.057;
    transformed.xz+=sin(position.y*vec2(14.,11.)+local)*bend*.023;
  `
  depth.onBeforeCompile = (shader) => {
    // Leave wind out of cached sun passes. The shadow map samples much
    // coarser mips than the main camera. Keep partially covered leaf texels.
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', lean)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <alphatest_fragment>',
      'if(diffuseColor.a<.17) discard;',
    )
  }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = time
    shader.uniforms.rainAmount = skyUniforms.downpour
    shader.vertexShader =
      'uniform float breeze, rainAmount;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        lean +
          `
      float gust = breeze * 1.3 + dot(local, vec2(.11, .07));
      bool wood = uv.x > .66666 && uv.y > .5;
      if(wood) vColor.rgb=color.rgb;
      vColor.rgb *= 1.-rainAmount*(wood ? .29 : .115);
      float wind=.004+rainAmount*.011;
      transformed.x += sin(gust)*wind*bend*bend;
      if(!wood) transformed.z+=sin(gust*1.7+position.x*22.+position.y*14.)*wind*.55*bend;
    `,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      `
      #include <normal_fragment_begin>
      // Both sides of each cluster follow its outward-facing crown normal.
      normal*=faceDirection;
    `,
    )
  }
  return { material, depth }
}

export function vegetation(scene: T.Scene, buildings: Building[] = []) {
  const stems = grove(buildings)
  const time = { value: 0 }
  const { material, depth } = foliageMaterial(time)
  const batches: T.InstancedMesh[] = []
  const group = new T.Group()
  group.name = 'Seattle canopy'
  group.add(treeWells(stems))
  scene.add(group)
  function batch(
    geometry: T.BufferGeometry,
    mat: T.Material,
    capacity: number,
    name: string,
    shadow: boolean,
  ) {
    const mesh = new T.InstancedMesh(geometry, mat, capacity)
    mesh.count = 0
    mesh.name = name
    mesh.frustumCulled = false
    if (shadow) mesh.customDepthMaterial = depth
    mesh.castShadow = shadow
    mesh.receiveShadow = shadow
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    batches.push(mesh)
    group.add(mesh)
    return mesh
  }
  const trees = [false, true].map((fir) => {
    const count = stems.filter((s) => s.fir === fir).length
    return [0, 1, 2].map((lod) =>
      batch(treeModel(fir, lod), material, count, (fir ? 'Conifers ' : 'Maples ') + lod, lod > 0),
    )
  })
  const shrubs = batch(understory(), material, stems.length, 'Understory', true)
  const shade = batch(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    contactMaterial(),
    stems.length,
    'Root shade',
    false,
  )
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  const pose = new T.Matrix4()
  const dimensions = new T.Vector3()
  const tint = new T.Color(0x729842)
  let preset = -1
  return (elapsed: number, camera: T.Camera, quality: number) => {
    const pos = camera.position
    time.value = elapsed
    if (preset === quality && pos.distanceToSquared(last) < 49) return
    preset = quality
    last.copy(pos)
    const near = [22, 50, 84, 125][quality] ** 2
    const mid = [130, 220, 350, 480][quality] ** 2
    const far = [800, 1300, 1850, 2500][quality] ** 2
    for (const batch of batches) batch.count = 0
    for (const { x, y, z, matrix, color, fir, height, width, plants, gap } of stems) {
      const dist = (x - pos.x) ** 2 + (y + height * 0.55 - pos.y) ** 2 + (z - pos.z) ** 2
      if (dist >= far) continue
      const mesh = trees[Number(fir)][dist < near ? 2 : dist < mid ? 1 : 0]
      mesh.setMatrixAt(mesh.count, matrix)
      mesh.setColorAt(mesh.count++, color)
      if (dist >= mid) continue
      const d = Math.min(7, width * 0.66)
      pose.makeScale(d, 1, d).setPosition(x, y + (gap < 3.1 ? 0.185 : 0.047), z)
      pose.elements[1] = (terrainHeight(x + 0.5, z) - terrainHeight(x - 0.5, z)) * d
      pose.elements[9] = (terrainHeight(x, z + 0.5) - terrainHeight(x, z - 0.5)) * d
      shade.setMatrixAt(shade.count++, pose)
      if (plants && dist < near * 2) {
        const scale = Math.min(1.6, width * 0.15)
        pose
          .makeRotationY(x * 0.19)
          .scale(dimensions.set(scale, scale * 0.68, scale))
          .setPosition(x, y + 0.05, z)
        shrubs.setMatrixAt(shrubs.count, pose)
        tint.setHex(0x729842).lerp(color, 0.53)
        shrubs.setColorAt(shrubs.count++, tint)
      }
    }
    for (const mesh of batches) {
      mesh.visible = !!mesh.count
      if (!mesh.count) continue
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16)
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) {
        mesh.instanceColor.clearUpdateRanges()
        mesh.instanceColor.addUpdateRange(0, mesh.count * 3)
        mesh.instanceColor.needsUpdate = true
      }
    }
  }
}
