// Four vec4s per mote. The CPU fallback and WebGPU storage buffer share this
// layout so an unavailable or lost device never interrupts a street visit.
export const stride = 16
export const capacity = 1536
// [x, y, z, remaining], [vx, vy, vz, lifetime], [floor, dx, dz, drag],
// [type (grit, dust, leaf), diameter, color seed, bounces].
export function stepStreet(state: Float32Array, dt: number) {
  const steps = Math.max(1, Math.ceil(dt * 90))
  const h = dt / steps
  for (let i = 0; i < state.length; i += stride) {
    if (state[i + 3] <= 0) continue
    let [x, y, z, left, vx, vy, vz] = [
      state[i],
      state[i + 1],
      state[i + 2],
      state[i + 3],
      state[i + 4],
      state[i + 5],
      state[i + 6],
    ]
    const kind = state[i + 12],
      slopeX = state[i + 9],
      slopeZ = state[i + 10]
    const fall = kind === 1 ? 0.55 : kind === 2 ? 4.2 : 9.81
    let ground = state[i + 8]
    for (let j = 0; j < steps && left > 0; j++) {
      left -= h
      if (state[i + 15] > 0 && vx === 0 && vy === 0 && vz === 0) continue
      const drag = 1 / (1 + h * state[i + 11] * Math.sqrt(vx * vx + vy * vy + vz * vz))
      const wind = kind === 0 ? 0 : 1 - drag
      vx = vx * drag + 0.93 * wind
      vz = vz * drag + 0.26 * wind
      vy = vy * drag - fall * h
      x += vx * h
      z += vz * h
      y += vy * h
      const rise = vx * slopeX + vz * slopeZ
      ground += rise * h
      const limit = ground + (kind === 1 ? 0.025 : 0.004)
      if (y < limit) {
        y = limit
        if (vy < rise) {
          const rebound = (rise - vy) * (kind === 0 ? 0.28 : 0.092)
          vx *= 0.58
          vz *= 0.58
          vy = rise * 0.58 + rebound
          state[i + 15]++
          if (rebound < 0.1) {
            vx = vy = vz = 0
            left = Math.min(left, 0.15)
          }
        }
      }
    }
    state[i] = x
    state[i + 1] = y
    state[i + 2] = z
    state[i + 3] = left
    state[i + 4] = vx
    state[i + 5] = vy
    state[i + 6] = vz
    state[i + 8] = ground
  }
}

export const integrateStreet = /* wgsl */ `
struct Mote { position:vec4f, velocity:vec4f, surface:vec4f, appearance:vec4f }
@group(0) @binding(0) var<storage,read_write> motes:array<Mote>;
@group(0) @binding(1) var<uniform> timing:vec4f;
@compute @workgroup_size(64) fn integrate(@builtin(global_invocation_id) id:vec3u) {
  if(id.x>=arrayLength(&motes)) { return; }
  var m=motes[id.x];
  if(m.position.w<=0.) { return; }
  let kind=m.appearance.x;
  let fall=select(select(9.81,4.2,kind==2.),.55,kind==1.);
  let h=timing.x;
  for(var i=0u; i<u32(timing.y) && m.position.w>0.; i++){
    m.position.w-=h;
    if(m.appearance.w>0. && all(m.velocity.xyz==vec3f(0.))){continue;}
    let drag=1./(1.+h*m.surface.w*length(m.velocity.xyz));
    let wind=select(1.-drag,0.,kind==0.);
    let v=m.velocity.xyz*drag+vec3f(.93*wind,-fall*h,.26*wind);
    m.velocity=vec4f(v,m.velocity.w);
    m.position+=vec4f(v*h,0.);
    let rise=dot(v.xz,m.surface.yz);
    m.surface.x+=rise*h;
    let ground=m.surface.x+select(.004,.025,kind==1.);
    if(m.position.y<ground) {
      m.position.y=ground;
      if(v.y<rise) {
        let rebound=(rise-v.y)*select(.092,.28,kind==0.);
        m.velocity=vec4f(.58*v.x,.58*rise+rebound,.58*v.z,m.velocity.w);
        m.appearance.w+=1.;
        if(rebound<.1){
          m.velocity=vec4f(0.,0.,0.,m.velocity.w);
          m.position.w=min(m.position.w,.15);
        }
      }
    }
  }
  motes[id.x]=m;
}
`

export async function gpuDynamics(
  device: GPUDevice,
  output: Float32Array,
  onFailure: (error: unknown) => void,
) {
  const size = output.byteLength
  const label = 'Street contact physics'
  const pipeline = await device.createComputePipelineAsync({
    label,
    layout: 'auto',
    compute: {
      module: device.createShaderModule({ label, code: integrateStreet }),
      entryPoint: 'integrate',
    },
  })
  const state = device.createBuffer({
    label,
    size,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
  })
  const timing = device.createBuffer({
    label,
    size: 16,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  const group = device.createBindGroup({
    label,
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: state } },
      { binding: 1, resource: { buffer: timing } },
    ],
  })
  const readback = Array.from({ length: 3 }, () =>
    device.createBuffer({ label, size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }),
  )
  const time = new Float32Array(4)
  let submit = 0,
    latest = 0,
    closed = false
  function dispose() {
    if (closed) return
    closed = true
    for (const b of [...readback, state, timing]) b.destroy()
  }
  device.lost.then((reason) => {
    if (!closed) onFailure(reason)
  })
  return {
    dispose,
    step(dt: number, spawn: Float32Array<ArrayBuffer>, start: number, count: number) {
      const steps = Math.max(1, Math.ceil(dt * 90))
      time[0] = dt / steps
      time[1] = steps
      device.queue.writeBuffer(timing, 0, time)
      // Upload only new contacts, including a wrapped batch at the end.
      const end = Math.min(count, capacity - start)
      if (end)
        device.queue.writeBuffer(state, start * stride * 4, spawn, start * stride, end * stride)
      if (end < count) device.queue.writeBuffer(state, 0, spawn, 0, (count - end) * stride)
      const encoder = device.createCommandEncoder({ label })
      const pass = encoder.beginComputePass({ label })
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      pass.dispatchWorkgroups(Math.ceil(capacity / 64))
      pass.end()
      const slot = readback.find((b) => b.mapState === 'unmapped')
      if (slot) encoder.copyBufferToBuffer(state, 0, slot, 0, size)
      device.queue.submit([encoder.finish()])
      // Consume snapshots asynchronously. Keep drawing the last complete
      // result while the GPU is busy instead of blocking the animation loop.
      if (!slot) return
      const serial = ++submit
      slot
        .mapAsync(GPUMapMode.READ)
        .then(() => {
          if (closed) return
          if (serial > latest) {
            output.set(new Float32Array(slot.getMappedRange()))
            latest = serial
          }
          slot.unmap()
        })
        .catch((error) => {
          if (!closed) onFailure(error)
        })
    },
  }
}
