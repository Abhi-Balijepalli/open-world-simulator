import * as T from 'three'

// A small highlight filter in display space. Taking the samples after the
// native MSAA resolve avoids a second full-size multisampled HDR depth target
// and leaves all DOM instrumentation unaffected. No readback to the CPU.
export function optics(renderer: T.WebGLRenderer) {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const scene = new T.Scene()
  const uniforms = {
    frame: { value: null as T.FramebufferTexture | null },
    glare: { value: null as T.Texture | null },
    scale: { value: new T.Vector2() },
  }
  const plane = (fragmentShader: string) =>
    new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms,
      vertexShader: 'varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:
        'varying vec2 st; uniform sampler2D frame,glare;uniform vec2 scale;\n' + fragmentShader,
    })
  const down = plane(`
    void main() {
      vec3 glow=vec3(0.);
      for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
        vec3 c=texture2D(frame,st+vec2(i,j)*scale*1.44).rgb;
        float power=dot(c,vec3(.26,.63,.11));
        glow+=smoothstep(.64,.984,power)*c;
      }
      gl_FragColor=vec4(glow/9.,1.);
    }
  `)
  const finish = plane(`
    void main(){
      vec3 c=texture2D(frame,st).rgb;
      vec3 glow=texture2D(glare,st).rgb*.16;
      for(int i=0;i<8;i++){
        float phi=float(i)*.785398;
        vec2 offset=scale*vec2(cos(phi),sin(phi));
        glow+=.073*texture2D(glare,st+offset*4.7).rgb+
              .032*texture2D(glare,st+offset*10.3).rgb;
      }
      // Keep broad sunlit cloud banks below clipping and preserve dark glass.
      c+=.27*glow*(1.-c);
      vec2 r=st-.5;
      c*=1.-.28*dot(r,r);
      gl_FragColor=vec4(c,1.);
    }
  `)
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), down)
  quad.frustumCulled = false
  scene.add(quad)
  let small: T.WebGLRenderTarget | undefined
  function resize(w: number, h: number, enabled: boolean) {
    const tex = uniforms.frame.value
    if (enabled && tex?.image.width === w && tex.image.height === h) return
    tex?.dispose()
    small?.dispose()
    uniforms.frame.value = uniforms.glare.value = null
    small = undefined
    if (!enabled) return
    const image = new T.FramebufferTexture(w, h)
    // main.ts requests an opaque WebGL canvas. WebGL 2 requires a sized
    // RGB destination when copying from that framebuffer on Metal.
    image.format = T.RGBFormat
    image.internalFormat = 'RGB8'
    image.magFilter = image.minFilter = T.LinearFilter
    uniforms.frame.value = image
    uniforms.scale.value.set(1 / w, 1 / h)
    small = new T.WebGLRenderTarget(Math.ceil(w / 4), Math.ceil(h / 4), { depthBuffer: false })
    uniforms.glare.value = small.texture
  }
  return {
    resize,
    draw() {
      if (!small || !uniforms.frame.value) return
      renderer.copyFramebufferToTexture(uniforms.frame.value)
      quad.material = down
      renderer.setRenderTarget(small)
      renderer.render(scene, camera)
      renderer.setRenderTarget(null)
      quad.material = finish
      renderer.render(scene, camera)
    },
  }
}
