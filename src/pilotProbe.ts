import * as T from 'three'
import { skyUniforms } from './climate'
import { localSky } from './pilotLighting'

// Reflect the visible sky gradient. The source HDR by itself is a different
// colour and contains no skyline. Reuse the world buffers without the city
// materials, water pass, pilot, headlights or particles in the capture.
export function pilotProbe(renderer: T.WebGLRenderer, scene: T.Scene) {
  const env = new T.Scene()
  const sky = scene.getObjectByName('Dusk sky')!.clone()
  env.add(sky)
  const backdrop = new T.ShaderMaterial({
    uniforms: { solar: skyUniforms.solar, mist: skyUniforms.storm, darkness: skyUniforms.darkness },
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 p, n;
      void main(){
        p=(modelMatrix*vec4(position,1.)).xyz;
        n=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 p,n;
      uniform vec3 solar;
      uniform float mist,darkness;
      void main(){
        vec3 side=normalize(n);
        float lit=max(dot(side,solar),0.);
        vec3 base=mix(vec3(.059,.071,.09),vec3(.128,.143,.165),abs(side.y));
        vec2 room=vec2((p.x+p.z)*.31,p.y*.307);
        float pane=fract(sin(dot(floor(room),vec2(13.2,67.3)))*415.27);
        vec2 frame=abs(fract(room)-.5);
        float lamp=step(.81,pane)*step(max(frame.x,frame.y),.35)*(1.-abs(side.y));
        vec3 color=base+vec3(1.,.49,.19)*(.25*lit*(1.-mist)+2.42*lamp*darkness);
        gl_FragColor=vec4(color,1.);
      }`,
  })
  const campus: T.Mesh[] = []
  const districts: T.Mesh[] = []
  scene.updateMatrixWorld()
  scene.traverse((o) => {
    if (
      !(o instanceof T.Mesh) ||
      o instanceof T.InstancedMesh ||
      !(o.userData.district || o.userData.campusSolid)
    )
      return
    // The 128 px cube faces cannot resolve distant window trim. The
    // facade batches put wall and roof faces first. Share their buffers,
    // but never change the main camera's draw range or material groups.
    let geometry = o.geometry
    if (o.userData.district) {
      const source: T.BufferGeometry = o.geometry
      const trim = source.groups.find((group) => (group.materialIndex ?? 0) >= 5)
      if (trim) {
        geometry = new T.BufferGeometry()
        geometry.setAttribute('position', source.getAttribute('position'))
        geometry.setAttribute('normal', source.getAttribute('normal'))
        geometry.setIndex(source.index)
        geometry.setDrawRange(0, trim.start)
        geometry.boundingSphere = source.boundingSphere
      }
    }
    const mesh = new T.Mesh(geometry, backdrop)
    if (o.userData.campusSolid) campus.push(mesh)
    if (o.userData.district) districts.push(mesh)
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(o.matrixWorld)
    env.add(mesh)
  })
  const ground = new T.Mesh(
    new T.PlaneGeometry(14000, 14000),
    new T.MeshBasicMaterial({ color: 0x424757 }),
  )
  ground.rotateX(-Math.PI / 2)
  env.add(ground)
  const map = new T.WebGLCubeRenderTarget(128, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  map.texture.name = 'Pilot • local sky'
  const probe = new T.CubeCamera(0.12, 250000, map)
  const capturedSun = new T.Vector3()
  let last = -Infinity,
    mist = -1,
    loaded = false
  return (t: number, at: T.Vector3, floor: number, quality: number) => {
    if (quality === 0 || at.y < 0) {
      localSky.value = null
      last = -Infinity
      return
    }
    // Walking updates after a few paces. At speed, cap the capture rate
    // and refresh immediately on a change of viewpoint, light or visibility.
    const distance = at.distanceToSquared(probe.position)
    if (
      capturedSun.equals(skyUniforms.solar.value) &&
      mist === skyUniforms.storm.value &&
      loaded === skyUniforms.hasSky.value &&
      distance < 160 ** 2 &&
      t - last < 5 &&
      (t - last < 0.28 || distance < (at.y - floor < 13 ? 3 : 19) ** 2)
    )
      return
    for (const mesh of campus) {
      const a = mesh.matrix.elements
      mesh.visible = (a[12] - at.x) ** 2 + (a[14] - at.z) ** 2 < 540 ** 2
    }
    // One texel spans roughly 23 m at 1.5 km. Retain the downtown
    // silhouette farther out, but avoid submitting distant residential
    // blocks to all six faces at every reflection refresh.
    for (const mesh of districts) {
      const { center, radius } = mesh.geometry.boundingSphere!
      const horizon = center.y > 70 ? 3400 : 1500
      mesh.visible = at.distanceToSquared(center) < (horizon + radius) ** 2
    }
    probe.position.copy(at)
    sky.position.copy(at)
    ground.position.set(at.x, Math.min(at.y - 0.4, floor), at.z)
    probe.update(renderer, env)
    localSky.value = map.texture
    last = t
    capturedSun.copy(skyUniforms.solar.value)
    mist = skyUniforms.storm.value
    loaded = skyUniforms.hasSky.value
  }
}
