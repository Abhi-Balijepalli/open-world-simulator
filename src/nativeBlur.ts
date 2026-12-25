import type { speedBlur } from './speedBlur.ts'

// Three's WebGPU backend configures its swapchain with COPY_SRC. Use the
// resolved color on the same device after renderer.render. No second scene
// pass or CPU readback. Allocate the copy only on the first sonic transition.
const shader = `
  struct Motion { flow: vec4f, pilot: vec4f }
  @group(0) @binding(0) var frame: texture_2d<f32>;
  @group(0) @binding(1) var linearSampler: sampler;
  @group(0) @binding(2) var<uniform> motion: Motion;

  @vertex fn vertex(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
    let p=vec2f(f32((i<<1u)&2u), f32(i&2u));
    return vec4f(p*2.-vec2f(1.),0.,1.);
  }

  @fragment fn fragment(@builtin(position) pixel: vec4f) -> @location(0) vec4f {
    let sharp=textureLoad(frame,vec2i(pixel.xy),0);
    let uv=pixel.xy/vec2f(textureDimensions(frame));
    let st=vec2f(uv.x,1.-uv.y);
    let flow=motion.flow;
    let pilot=motion.pilot;
    let r=st-vec2f(.5);
    let field=smoothstep(.20,.56,length(r));
    let mask=select(smoothstep(1.,1.55,length((st-pilot.xy)*pilot.zw)),
                    smoothstep(.39,.57,st.y),pilot.z<0.);
    let gain=flow.x*field*mask;
    if (gain<.003) { return sharp; }
    let stepUV=(r*flow.y+flow.zw)*vec2f(.0047,-.0047)*gain;
    var trail=vec3f(0.);
    for (var i=1;i<=7;i++) {
      let t=f32(i);
      trail+=textureSampleLevel(frame,linearSampler,uv-stepUV*t,0.).rgb*(8.-t);
    }
    return vec4f(mix(sharp.rgb,trail/28.,.83*gain),1.);
  }
`

export function nativeBlur(
  canvas: HTMLCanvasElement,
  device: GPUDevice,
  motion: ReturnType<typeof speedBlur>,
) {
  const context = canvas.getContext('webgpu')!
  const data = new Float32Array(8)
  let pipeline: GPURenderPipeline, params: GPUBuffer, sampler: GPUSampler
  let copy: GPUTexture | undefined, bindings: GPUBindGroup
  function resize() {
    copy?.destroy()
    copy = undefined
  }
  async function prepare() {
    const format = context.getConfiguration?.()?.format ?? navigator.gpu.getPreferredCanvasFormat()
    const module = device.createShaderModule({ label: 'Flight blur', code: shader })
    pipeline = await device.createRenderPipelineAsync({
      layout: 'auto',
      vertex: { module, entryPoint: 'vertex' },
      fragment: { module, entryPoint: 'fragment', targets: [{ format }] },
    })
    params = device.createBuffer({
      size: data.byteLength,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })
    sampler = device.createSampler({ magFilter: 'linear', minFilter: 'linear' })
  }
  function draw() {
    if (!motion.flow.x || !pipeline) return
    const output = context.getCurrentTexture()
    if (!copy || output.width !== copy.width || output.height !== copy.height) {
      resize()
      copy = device.createTexture({
        label: 'Resolved flight frame',
        size: [output.width, output.height],
        format: output.format,
        usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
      })
      bindings = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: copy.createView() },
          { binding: 1, resource: sampler },
          { binding: 2, resource: { buffer: params } },
        ],
      })
    }
    motion.flow.toArray(data)
    motion.guard.toArray(data, 4)
    device.queue.writeBuffer(params, 0, data)
    const encoder = device.createCommandEncoder()
    encoder.copyTextureToTexture({ texture: output }, { texture: copy }, [
      output.width,
      output.height,
    ])
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        { view: output.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] },
      ],
    })
    pass.setPipeline(pipeline)
    pass.setBindGroup(0, bindings)
    pass.draw(3)
    pass.end()
    device.queue.submit([encoder.finish()])
  }
  return { prepare, resize, draw }
}
