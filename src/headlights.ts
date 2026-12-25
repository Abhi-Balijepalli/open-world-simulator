import * as T from 'three'

// Use the actual wheel-contact transforms. Every pair of low beams follows
// the vehicle's centerline through turns, including while it waits at a light.
const count = 10
export const headlightDecl = 'uniform vec4 trafficBeam[' + count + '];\n'
export const illuminate = `
  if (hazeQuality>.5 && length(vViewPosition)<135.) {
    vec3 roadLight=vec3(0.);
    for(int i=0;i<${count};i++){
      vec4 pose=trafficBeam[i];
      vec2 offset=streetP.xz-pose.xy;
      float range=dot(offset,pose.zw);
      if (range < 1.76 || range>29.) continue;
      float crossRoad=abs(dot(offset,vec2(pose.w,-pose.z)));
      float width=.28+.175*range;
      float r=max(.0,crossRoad-.12);
      float m=(r-.59)/width;
      float n=(r+.59)/width;
      float pattern=exp(-m*m*1.7)+exp(-n*n*1.7);
      float power=smoothstep(1.9,4.6,range)*(1.-smoothstep(12.,29.,range))/(1.+range*range*.016);
      roadLight+=vec3(.93,.946,1.)*power*pattern;
    }
    outgoingLight+=roadLight*(.103+diffuseColor.rgb*1.37)*(1.-smoothstep(85.,135.,length(vViewPosition)));
  }
`
export function headlights(scene: T.Scene) {
  const fleets = scene.children.filter(
    (o) => o instanceof T.InstancedMesh && o.name === 'District traffic',
  ) as T.InstancedMesh[]
  const poses = Array.from({ length: count }, () => new T.Vector4())
  const cars = Array.from(
    { length: fleets.reduce((n, f) => n + f.instanceMatrix.count, 0) },
    () => ({ distance: Infinity, matrix: new T.Matrix4() }),
  )
  const points = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 4 * 3), 3)
  const data = new T.BufferAttribute(new Float32Array(count * 4 * 2), 2)
  points.setAttribute('position', position)
  points.setAttribute('lens', data)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { pixels: { value: 900 } },
    vertexShader: `
      attribute vec2 lens; varying vec2 light;
      uniform float pixels;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        light=lens;
        p.xyz*=1.-.085/max(.25,length(p.xyz));
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(pixels*1.25/max(.1,-p.z),3.,102.);
      }`,
    fragmentShader: `
      varying vec2 light;
      void main(){
        vec2 uv=abs(gl_PointCoord-.5)*2.;
        float d=length(uv);
        float halo=.23*exp(-6.*d*d)+.62*exp(-48.*d*d)+.165*exp(-uv.y*26.-uv.x*3.);
        gl_FragColor=vec4(mix(vec3(1.,.058,.016),vec3(.84,.92,1.),light.y),halo*light.x);
      }`,
  })
  const lights = new T.Points(points, material)
  lights.name = 'Running lights'
  lights.visible = false
  lights.frustumCulled = false
  scene.add(lights)
  const temp = new T.Vector3()
  return {
    poses,
    update(eye: T.Vector3, pixels: number) {
      material.uniforms.pixels.value = pixels
      let n = 0
      for (const fleet of fleets)
        for (let j = 0; j < fleet.count; j++) {
          const c = cars[n]
          fleet.getMatrixAt(j, c.matrix)
          c.distance = temp.setFromMatrixPosition(c.matrix).distanceToSquared(eye)
          if (c.distance < 140 * 140) n++
        }
      for (let i = n; i < cars.length; i++) cars[i].distance = Infinity
      if (n) cars.sort((a, b) => a.distance - b.distance)
      let v = 0
      for (let i = 0; i < count; i++) {
        if (i >= n) {
          poses[i].set(0, 0, 0, 0)
          continue
        }
        const { matrix, distance } = cars[i]
        const a = matrix.elements,
          x = a[12],
          z = a[14],
          dx = -a[8],
          dz = -a[10]
        poses[i].set(x, z, dx, dz)
        const facing = ((eye.x - x) * dx + (eye.z - z) * dz) / Math.max(1, Math.sqrt(distance))
        for (const front of [true, false])
          for (const side of [-1, 1]) {
            temp
              .set((front ? 0.593 : 0.674) * side, front ? 0.606 : 0.71, front ? -2.245 : 2.23)
              .applyMatrix4(matrix)
            position.setXYZ(v, temp.x, temp.y, temp.z)
            const angle = T.MathUtils.smoothstep(front ? facing : -facing, 0.18, 0.96)
            const falloff = 1 - T.MathUtils.smoothstep(distance, 75 * 75, 140 * 140)
            data.setXY(v++, angle * falloff * (front ? 1 : 0.48), front ? 1 : 0)
          }
      }
      points.setDrawRange(0, v)
      lights.visible = v > 0
      if (v) position.needsUpdate = data.needsUpdate = true
    },
  }
}
