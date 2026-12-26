import * as T from 'three'
import crowns from '../assets/vegetation/crowns.json' with { type: 'json' }
import { aquariumTrees } from './aquariumPlaza.ts'
import { elliottTrees, elliottPaved } from './elliottBayPark.ts'
import northern from '../assets/vegetation/north-crowns.json' with { type: 'json' }
import { landmarkFootprint } from './campus-sites'
import { withinTowerBase } from './queenAnne'
import type { Building } from './buildings'
import { clamp, grid, random, terrainHeight } from './world'
import { nearby } from './streets'
import { urbanLand } from './urbanLand.ts'
import { treeWells } from './vegetationWells'
import { foliageAtlas } from './vegetationAtlas'
import { crownTint, treeModel, understory } from './vegetationMesh'
import { CanopyView } from './vegetationView'
import { clearFronts, trunkClearance, trunkRadius } from './trunkClearance'
import { blocks, occupiedLots } from './curbFixtures'
import { streetTree } from './vegetationStreet'
import { barkMaterial } from './vegetationBark'

// Center each inferred crown over its bare-earth sample, excluding roads and
// whichever buildings are actually in the current game (including local imports).
function grove(buildings: Building[]) {
  const lots = occupiedLots(buildings, 1)
  const result = []
  for (const [e, s, dm, light] of [...crowns, ...northern, ...elliottTrees()]) {
    const point = grid(47.6205 - s / 111200, -122.3493 + e / 75000)
    const { x, z } = point
    if (!urbanLand(x, z) || elliottPaved(x, z) || landmarkFootprint(x, z) || withinTowerBase(x, z))
      continue
    const gap = nearby(x, z, 5).clearance
    if (gap < 0.32) continue
    const rnd = random(e * 3667 + s * 37213)
    const height = dm * 0.1
    const fir = dm > 105 && rnd() < (dm > 204 ? 0.69 : light < 81 ? 0.45 : 0.13)
    const color = crownTint(fir, x, z, light, rnd())
    // Give mature park trees room to spread without moving trunks or
    // widening the small, closely planted sidewalk specimens over roads.
    const spread = fir ? 1 : 1 + 0.22 * clamp((gap - 2) / 4, 0, 1) * clamp((height - 4) / 5, 0, 1)
    const width = Math.min(20, height) * (rnd() * 0.4 + 0.78) * spread
    const radius = trunkRadius(width)
    if (
      lots(point).some(
        (b) =>
          Math.abs(x - b.x) < b.w * 0.5 + radius &&
          Math.abs(z - b.z) < b.d * 0.5 + radius &&
          blocks(point, b, radius),
      )
    )
      continue
    const y = terrainHeight(x, z)
    const matrix = new T.Matrix4().makeRotationY(rnd() * Math.PI * 2)
    matrix.scale(new T.Vector3(width, height, width * (0.85 + rnd() * 0.3))).setPosition(x, y, z)
    const plants = gap > 5.7 && rnd() < 0.74
    result.push({ x, y, z, matrix, color, fir, height, width, plants, gap, deck: false })
  }
  // The modeled public lawn on the rebuilt Pier 58 is above the older
  // lidar returns. Root these new shade trees on the deck, clear of benches.
  const rnd = random(5805)
  const pier = [0.14, 0.92, 1.37, 2.18, 2.72, 3.92, 5.21, 5.72].map((bearing) => ({
    x: -257 + Math.cos(bearing) * 12.6,
    z: 1593 + Math.sin(bearing) * 12.6,
    y: 5.845,
    bearing,
  }))
  for (const { x, y, z, bearing } of [...pier, ...aquariumTrees()]) {
    const height = 4.7 + 3.2 * rnd(),
      width = height * (0.84 + 0.18 * rnd())
    const matrix = new T.Matrix4()
      .makeRotationY(bearing)
      .scale(new T.Vector3(width, height, width))
      .setPosition(x, y, z)
    const color = crownTint(false, x, z, 90, rnd())
    result.push({
      x,
      y,
      z,
      matrix,
      color,
      fir: false,
      height,
      width,
      plants: true,
      gap: 7,
      deck: true,
    })
  }
  return result
}

function contactMaterial() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#000000bf')
  g.addColorStop(0.12, '#05091374')
  g.addColorStop(0.44, '#080f1d3a')
  g.addColorStop(0.78, '#0b162313')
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
    // Vary the spread and lift of individual tiers between trees.
    transformed.xz+=position.xz*sin(position.y*8.+local.y)*.115;
    transformed.y+=dot(position.xz,position.xz)*sin(local.x+6.*position.z)*.21;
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
    shader.vertexShader =
      'uniform float breeze;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        lean +
          `
      float gust = breeze * 1.3 + dot(local, vec2(.11, .07));
      bool wood = uv.x > .66666 && uv.y > .5;
      if(wood) vColor.rgb=color.rgb;
      else vColor.rgb *= mix(vec3(.87,.92,1.), vec3(1.19,1.04,.85),
                              smoothstep(.4,.94,bend));
      float wind=.005;
      transformed.x += sin(gust)*wind*bend*bend;
      if(!wood) transformed.z+=sin(gust*1.7+position.x*22.+position.y*14.)*wind*.55*bend;
    `,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      // Generated atlas mips average leaves with transparent black. Recover
      // covered color before alpha-to-coverage consumes the original alpha.
      bool foliage = vMapUv.x < .66666 || vMapUv.y < .5;
      if (foliage) diffuseColor.rgb = min(vec3(1.),diffuseColor.rgb/max(.32,diffuseColor.a));
    `,
      )
      .replace(
        '#include <normal_fragment_begin>',
        `
      #include <normal_fragment_begin>
      // Both sides of each cluster follow its outward-facing crown normal.
      normal*=faceDirection;
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      if (foliage) {
        // Soft sky bounce around the crown. In the single-sun Lambert pass
        // directLight already contains the scene's directional shadow sample.
        outgoingLight += reflectedLight.indirectDiffuse * vec3(.46,.48,.67);
        #if NUM_DIR_LIGHTS == 1
          float facing = dot(normal, directLight.direction);
          float through = max(0., -dot(geometryViewDir, directLight.direction));
          float rim = 1. - abs(dot(normal, geometryViewDir));
          float scatter = (.036 + .21*through*through) * (.35+.65*rim)
                          * (1.-smoothstep(-.5,.32,facing));
          outgoingLight += diffuseColor.rgb * directLight.color * vec3(1.,1.36,.62) * scatter;
        #endif
      }
      #include <opaque_fragment>
    `,
      )
  }
  // Match the static part of the canopy's bend. Timber stays still as
  // foliage tips move in the breeze.
  const bark = barkMaterial()
  bark.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', lean)
  }
  return { material, depth, bark }
}

export function vegetation(scene: T.Scene, buildings: Building[] = []) {
  const districts = scene.children.filter((o): o is T.Mesh => o.userData.district)
  const stems = clearFronts(
    grove(buildings),
    districts.map((o) => o.geometry),
  )
  // Reject whole blocks before visiting individual trunks in a fast flyover.
  const blocks = new Map<number, { x: number; z: number; trees: typeof stems }>()
  const span = 384
  for (const stem of stems) {
    const i = Math.floor(stem.x / span),
      j = Math.floor(stem.z / span)
    const key = i * 1024 + j
    if (!blocks.has(key)) blocks.set(key, { x: (i + 0.5) * span, z: (j + 0.5) * span, trees: [] })
    blocks.get(key)!.trees.push(stem)
  }
  const time = { value: 0 }
  const { material, depth, bark } = foliageMaterial(time)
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
    // Keep versioned uploads. DynamicDrawUsage makes WebGPU resubmit every
    // matrix in the city even when CanopyView skipped the entire update.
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
  // Bounded paired batches keep the shadow casters and their visible crowns
  // in sync. Full batches fall back to the regular LOD, never drop a tree.
  const capacity = 12
  const street = [false, true].map((fir) =>
    Array.from({ length: fir ? 2 : 3 }, (_, variant) => {
      const { wood, crown } = streetTree(fir, variant)
      const label = (fir ? 'Fir ' : 'Maple ') + variant
      return {
        bark: batch(wood, bark, capacity, label + ' bark', true),
        leaves: batch(crown, material, capacity, label + ' leaves', true),
      }
    }),
  )
  const shrubs = batch(understory(), material, stems.length, 'Understory', true)
  const shade = batch(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    contactMaterial(),
    stems.length,
    'Root shade',
    false,
  )
  const view = new CanopyView()
  const pose = new T.Matrix4()
  const dimensions = new T.Vector3()
  const tint = new T.Color(0x729842)
  const update = (elapsed: number, camera: T.Camera, quality: number) => {
    const pos = camera.position
    time.value = elapsed
    if (!view.update(camera, quality)) return
    const native = camera.coordinateSystem === T.WebGPUCoordinateSystem
    // The native Lambert path lacks the WebGL sky-bounce shader.
    material.color.setScalar(native ? 1.56 : 1)
    const close = [0, 22, 34, 44][quality] ** 2
    const near = [22, 50, 84, 125][quality] ** 2
    const mid = [130, 220, 350, 480][quality] ** 2
    const far = [800, 1300, 1850, 2500][quality] ** 2
    for (const batch of batches) batch.count = 0
    const range = (Math.sqrt(far) + span * Math.SQRT1_2) ** 2
    for (const block of blocks.values()) {
      if ((block.x - pos.x) ** 2 + (block.z - pos.z) ** 2 > range) continue
      for (const { x, y, z, matrix, color, fir, height, width, plants, gap, deck } of block.trees) {
        const center = y + height * 0.55
        const dist = (x - pos.x) ** 2 + (center - pos.y) ** 2 + (z - pos.z) ** 2
        if (dist >= far) continue
        if (dist >= mid && !view.visible(x, center, z, Math.max(width, height), Math.sqrt(dist)))
          continue
        const nearby = dist < close ? street[Number(fir)] : undefined
        const detail = nearby?.[Math.floor(Math.abs(17 * x + 31 * z)) % nearby.length]
        if (detail && detail.leaves.count < capacity) {
          detail.bark.setMatrixAt(detail.bark.count++, matrix)
          detail.leaves.setMatrixAt(detail.leaves.count, matrix)
          detail.leaves.setColorAt(
            detail.leaves.count++,
            tint.copy(color).multiplyScalar(native ? 1.58 : 1.14),
          )
        } else {
          const mesh = trees[Number(fir)][dist < near ? 2 : dist < mid ? 1 : 0]
          mesh.setMatrixAt(mesh.count, matrix)
          mesh.setColorAt(mesh.count++, color)
        }
        if (dist >= mid) continue
        const d = Math.min(gap < 3.1 ? 6 : 11, width * (fir ? 0.64 : 0.82))
        pose.makeScale(d, 1, d).setPosition(x, y + (gap < 3.1 ? 0.185 : 0.047), z)
        if (!deck) {
          pose.elements[1] = (terrainHeight(x + 0.5, z) - terrainHeight(x - 0.5, z)) * d
          pose.elements[9] = (terrainHeight(x, z + 0.5) - terrainHeight(x, z - 0.5)) * d
        }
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
  return Object.assign(update, { clearance: trunkClearance(stems) })
}
