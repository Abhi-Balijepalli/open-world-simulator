import * as T from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

/** Keep the GLB and the decoders off the critical path for first flight. */
export async function loadModule(url: string): Promise<GLTF> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/libs/meshopt_decoder.module.js'),
  ])
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url)
}

let engine: Promise<GLTF> | undefined

/** Share the immutable engine mesh and maps, but give each wing its own iris control. */
export function attachEngines(parent: T.Object3D, offsets: [number, number, number][]) {
  const irises: T.Mesh[] = []
  let started = false
  return (thrust: number, _time: number) => {
    if (!started) {
      started = true
      engine ??= loadModule(
        new URL('../assets/characters/armor/runtime/nozzle.glb', import.meta.url).href,
      )
      engine
        .then(({ scene }) => {
          for (const offset of offsets) {
            const module = scene.clone()
            module.position.set(...offset)
            module.userData.fx = true
            module.traverse((child) => {
              if (child instanceof T.Mesh && child.morphTargetInfluences?.length) irises.push(child)
            })
            parent.add(module)
          }
        })
        .catch((error) => console.warn('Engine detail unavailable', error))
    }
    for (const iris of irises) iris.morphTargetInfluences![0] = T.MathUtils.clamp(thrust, 0, 1)
  }
}
