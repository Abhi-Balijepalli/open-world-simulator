import * as T from 'three'

// The city has hundreds of static light poles. Send only the two closest
// luminaires to the pilot's materials, including camera-space gauntlets.
// Positions stay in world space during banking and camera changes.
const bulbs = [new T.Vector3(0, -1000, 0), new T.Vector3(0, -1000, 0)]
export function nearestLights(lamps: T.Vector3[], pilot: T.Vector3) {
  let first = 25 ** 2,
    second = first
  bulbs[0].set(0, -1000, 0)
  bulbs[1].set(0, -1000, 0)
  for (const lamp of lamps) {
    if (lamp.y < pilot.y - 1.1) continue
    const d = lamp.distanceToSquared(pilot)
    if (d >= second) continue
    if (d < first) {
      bulbs[1].copy(bulbs[0])
      second = first
      bulbs[0].copy(lamp)
      first = d
    } else {
      bulbs[1].copy(lamp)
      second = d
    }
  }
  return bulbs[0]
}

// Evaluate Three's own direct-light BRDF for the local warm reflectors.
// A finite emitter and soft beam cutoff avoid a flash when flying past a bulb.
const lighting = `
  #include <lights_fragment_begin>
  vec3 pilotWorld = cameraPosition+(vec4(geometryPosition,0.)*viewMatrix).xyz;
  for (int i=0;i<2;++i) {
    vec3 delta=pilotLamp[i]-pilotWorld;
    float d2=dot(delta,delta);
    if(d2>576.||delta.y<0.) continue;
    IncidentLight lamp;
    float cone=smoothstep(.27,.76,delta.y*inversesqrt(d2+.03));
    float watts=cone*238./(d2+2.6)*(1.-smoothstep(225.,576.,d2));
    lamp.color=vec3(1.,.555,.236)*watts;
    lamp.direction=normalize(mat3(viewMatrix)*delta+vec3(0.,.00001,0.));
    lamp.visible=true;
    RE_Direct(lamp,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
  }
`
const finished = new WeakSet<T.Material>()
export function lightPilot(...objects: T.Object3D[]) {
  for (const group of objects)
    group.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        if (!(mat instanceof T.MeshStandardMaterial) || finished.has(mat)) continue
        finished.add(mat)
        const build = mat.onBeforeCompile,
          key = mat.customProgramCacheKey()
        mat.customProgramCacheKey = () => key + '-pilot-lamp'
        mat.onBeforeCompile = (program, renderer) => {
          build.call(mat, program, renderer)
          program.uniforms.pilotLamp = { value: bulbs }
          program.fragmentShader =
            'uniform vec3 pilotLamp[2];\n' +
            program.fragmentShader.replace('#include <lights_fragment_begin>', lighting)
        }
      }
    })
}
