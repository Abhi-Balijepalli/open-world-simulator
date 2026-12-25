import * as T from 'three'
import type { Building } from './buildings'
import { grids } from './elevation'
import { pavementKind } from './urbanSurface'
import { elliottPaved, elliottLawn } from './elliottBayPark.ts'
import { commonsPaved, plantCommons } from './ballardCommons'
import { terrainHeight } from './world'
import { blades, lawnSampler, scatter } from './grassPatch'

/** The same ten curved blades are instanced in irregular clumps around the eye.
 * Coarse and fine clumps overlap and taper at different distances. */
export function grassland(scene: T.Scene, buildings: Building[]) {
  plantCommons(scene)
  const maps = new Map<string, T.Texture>()
  for (const m of scene.children) {
    if (!(m instanceof T.Mesh)) continue
    const region = m.material.userData?.terrainSurface?.region
    if (region) maps.set(region, m.material.map)
  }
  const sample = lawnSampler(grids, maps)
  const paving = (x: number, z: number) =>
    commonsPaved(x, z) || elliottPaved(x, z) ? 'concrete' : pavementKind(x, z)
  const { geometry, roots, variation } = blades()
  const time = { value: 0 }
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  material.userData.terrainSurface = { wind: time }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.lawnTime = time
    shader.vertexShader =
      'attribute vec4 root, tuft; uniform float lawnTime;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          '#include <beginnormal_vertex>\nobjectNormal.xz=mat2(tuft.x,tuft.y,-tuft.y,tuft.x)*objectNormal.xz;',
        )
        .replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float phase=dot(root.xz,vec2(.71,.46))+lawnTime*1.74;
        float bend=sin(phase)*.068+sin(phase*1.7+root.x*2.2)*.035;
        float d=distance(cameraPosition,root.xyz);
        float fade=1.-smoothstep(.62*tuft.z,tuft.z,d);
        vec2 lean=mat2(tuft.x,tuft.y,-tuft.y,tuft.x)*position.xz;
        lean+=vec2(1.,.51)*bend*position.y*position.y*11.;
        transformed=root.xyz+vec3(lean.x,position.y*fade,lean.y)*root.w;
        vColor.rgb*=mix(vec3(.71,.86,.84),vec3(1.48,1.15,.79),tuft.w);
        `,
        )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal*=faceDirection;',
      )
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight+=diffuseColor.rgb*vec3(.166,.166,.221);\n#include <opaque_fragment>',
      )
  }
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'Lawn blades'
  mesh.visible = false
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  scene.add(mesh)
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  let previous = -1
  const neighborhood = new T.Vector3(Infinity, Infinity, Infinity)
  let lots: Building[] = []
  return (elapsed: number, camera: T.Camera, quality: number) => {
    time.value = elapsed
    const eye = camera.position
    if (previous === quality && eye.distanceToSquared(last) < 0.64) return
    if (Math.abs(eye.y - terrainHeight(eye.x, eye.z)) > 20) {
      mesh.visible = false
      previous = -1
      return
    }
    const cover = sample(eye.x, eye.z)
    if (!cover) {
      mesh.visible = false
      previous = -1
      return
    }
    previous = quality
    last.copy(eye)
    // The largest blade patch reaches 15 m. Cache another 32 m of
    // surrounding footprints for the next forty placement updates.
    if (eye.distanceToSquared(neighborhood) > 32 ** 2) {
      neighborhood.copy(eye)
      lots = buildings.filter(
        (b) => Math.abs(b.x - eye.x) < b.w * 0.5 + 48 && Math.abs(b.z - eye.z) < b.d * 0.5 + 48,
      )
    }
    const nearBay = eye.x < -700 && eye.x > -1470 && eye.z > -1570 && eye.z < 0
    const lawn = nearBay
      ? (x: number, z: number) => (elliottLawn(x, z) ? 0.89 : cover(x, z))
      : cover
    const count = scatter(eye, quality, lawn, paving, lots, roots, variation)
    mesh.visible = count > 0
    geometry.instanceCount = count
    if (!count) return
    for (const attribute of [roots, variation]) {
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(0, count * 4)
      attribute.needsUpdate = true
    }
  }
}
