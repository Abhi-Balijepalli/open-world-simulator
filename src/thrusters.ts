import * as T from 'three'

export function jets() {
  const power = { value: 1 },
    time = { value: 0 }
  const mat = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    uniforms: { power, time },
    vertexShader: `varying vec2 st;
      void main(){st=uv;
        // Cylindrical billboarding preserves the local nozzle axis.
        vec3 axis=normalize(mat3(modelViewMatrix)*vec3(0.,1.,0.));
        vec3 center=modelViewMatrix[3].xyz;
        vec3 across=cross(axis,normalize(-center));
        across=length(across)>.001 ? normalize(across) : vec3(1.,0.,0.);
        vec3 point=center + across*position.x*length(modelViewMatrix[0].xyz)
                          + axis*position.y*length(modelViewMatrix[1].xyz);
        gl_Position=projectionMatrix*vec4(point,1.);
      }`,
    side: T.DoubleSide,
    fragmentShader: `varying vec2 st;
      uniform float power, time;
      void main(){
        float v = 1.-st.y;
        float u = abs(2.*st.x-1.+.019*sin(v*23.-time*31.)*v);
        float shock = .76+.24*sin(v*30.-time*16.);
        float halo = exp(-u*u*4.)*pow(1.-v,3.);
        float plume = exp(-u*u*(29.+29.*v))*(1.-v);
        float core = exp(-u*u*94.)*pow(1.-v,2.)*shock;
        gl_FragColor = vec4(halo*vec3(.04,.35,.9)+plume*vec3(.23,.76,1.)+core*vec3(1.7,1.7,1.6),power*min(1.,halo*5.+plume*7.));
      }`,
  })
  const shape = new T.PlaneGeometry()
  const outputs: { jet: T.Mesh; y: number; length: number }[] = []
  return {
    nozzle(joint: T.Object3D, y: number, length: number, w: number) {
      const jet = new T.Mesh(shape, mat)
      jet.scale.x = w
      jet.userData.fx = true
      jet.visible = false
      joint.add(jet)
      outputs.push({ jet, y, length })
    },
    burn(t: number, lift: number, thrust: number) {
      power.value = lift
      time.value = t
      for (const { jet, y, length } of outputs) {
        jet.visible = lift > 0.015
        if (!jet.visible) continue
        jet.scale.y = lift * length * (0.95 + 0.055 * Math.sin(t * 47) + thrust * 1.39)
        jet.position.y = y - jet.scale.y * 0.5
      }
    },
  }
}
