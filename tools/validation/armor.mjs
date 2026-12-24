import * as T from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { loadModule } from '../../src/pipeline.ts'

export async function verify() {
  const { scene: model, animations } = await loadModule('/kestrel.validation.glb')
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(innerWidth, innerHeight)
  document.body.append(renderer.domElement)
  const camera = new T.PerspectiveCamera(35, innerWidth / innerHeight, 0.02, 30)
  const scene = new T.Scene()
  scene.background = new T.Color(0x233043)
  scene.add(model)
  const room = new RoomEnvironment()
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(room, 0.03).texture
  scene.environmentIntensity = 0.7
  pmrem.dispose()
  room.dispose()
  const sun = new T.DirectionalLight(0xffead1, 2.4)
  sun.position.set(1, 3, -2)
  scene.add(sun, new T.HemisphereLight(0xd9eaff, 0x7c827c, 1.15))
  const { y: height } = new T.Box3().setFromObject(model, true).getSize(new T.Vector3())
  if (!(height > 1.85 && height < 2.08)) throw new Error('Unexpected rig height: ' + height)
  const get = (name) => {
    const node = model.getObjectByName(name)
    if (!node) throw new Error('Missing rig node ' + name)
    return node
  }
  const surface = get('Crown_Plates').material
  if (
    !surface.vertexColors ||
    !surface.clearcoatMap ||
    !surface.emissiveMap ||
    !surface.metalnessMap ||
    !surface.roughnessMap
  )
    throw new Error('PBR finish missing after GLB roundtrip')
  const mixer = new T.AnimationMixer(model)
  if (animations.length !== 1) throw new Error('Expected a single synchronized animation')
  mixer.clipAction(animations[0]).play()
  const flap = get('WingL')
  const before = flap.quaternion.clone()
  mixer.setTime(47 / 24)
  if (flap.quaternion.angleTo(before) < 0.15) throw new Error('Wing animation missing')
  let opened = 0
  model.traverse((o) => {
    if (o.morphTargetInfluences?.[0] > 0.9) opened++
  })
  if (opened !== 6) throw new Error('Expected six active morph primitives in two iris nozzles')
  mixer.setTime(23 / 24)
  camera.position.set(1.26, 0.22, -3.51)
  camera.lookAt(0, -0.04, 0)
  renderer.render(scene, camera)
  const gl = renderer.getContext()
  if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error')
  return {
    height,
    triangles: renderer.info.render.triangles,
    draws: renderer.info.render.calls,
    opened,
  }
}
