// Evaluated by tests/realism.py, after the development server exposes window.sim.
;(() => {
  const { camera, scene, renderer, pavementHeight, terrainHeight } = sim
  const frame = () => new Promise(requestAnimationFrame)
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const percentile = (values, p) => values.sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]
  const particles = () => sim.particles?.stats?.() ?? null

  async function hardware() {
    const backend = renderer.backend
    const native = backend?.isWebGPUBackend === true
    const gl = !native && (renderer.isWebGLRenderer ? renderer.getContext() : backend?.gl)
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info')
    const device = {
      renderer: native ? 'webgpu' : gl ? 'webgl' : 'unknown',
      webgl: gl ? gl.getParameter(gl.VERSION) : null,
      gpu: gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : null,
      webgpu: { secure: isSecureContext, available: !!navigator.gpu, compute: false },
    }
    // Never ask the live canvas for another context. Verify compute on a
    // separate disposable device even if the game uses WebGL for the scene.
    let test
    try {
      const adapter = await navigator.gpu?.requestAdapter()
      if (!adapter) return device
      const { vendor, architecture, description, isFallbackAdapter } = adapter.info ?? {}
      Object.assign(device.webgpu, { vendor, architecture, description, isFallbackAdapter })
      test = await adapter.requestDevice()
      const src = test.createBuffer({
        size: 4,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      })
      const dst = test.createBuffer({
        size: 4,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      })
      const module = test.createShaderModule({
        code:
          '@group(0) @binding(0) var<storage,read_write> outValue:u32;' +
          '@compute @workgroup_size(1) fn main(){outValue=41u+1u;}',
      })
      const pipeline = await test.createComputePipelineAsync({
        layout: 'auto',
        compute: { module, entryPoint: 'main' },
      })
      const encoder = test.createCommandEncoder()
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(
        0,
        test.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [{ binding: 0, resource: { buffer: src } }],
        }),
      )
      pass.dispatchWorkgroups(1)
      pass.end()
      encoder.copyBufferToBuffer(src, 0, dst, 0, 4)
      test.queue.submit([encoder.finish()])
      await dst.mapAsync(GPUMapMode.READ)
      device.webgpu.compute = new Uint32Array(dst.getMappedRange())[0] === 42
      dst.unmap()
    } catch (e) {
      device.webgpu.error = e.message
    } finally {
      test?.destroy()
    }
    return device
  }

  function place([x, z, height, yaw, pitch]) {
    Object.assign(sim.p, {
      x,
      z,
      y: pavementHeight(x, z) + height,
      yaw,
      pitch,
      speed: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: false,
    })
  }

  // Probe actual instanced geometry and matrices after the game updates.
  // IDs may shift at LOD boundaries, so match nearby bodies by position.
  function instances(name, radius = 70) {
    const out = []
    scene.traverseVisible((mesh) => {
      if (mesh.name !== name || !mesh.isInstancedMesh) return
      for (let i = 0; i < mesh.count; i++) {
        const m = camera.matrix.clone()
        mesh.getMatrixAt(i, m)
        const a = m.premultiply(mesh.matrixWorld).elements
        const obj = { x: a[12], z: a[14], a, mesh, i }
        if (distance(obj, camera.position) <= radius) out.push(obj)
      }
    })
    return out
  }

  function movements(before, after) {
    const moved = []
    for (const item of after) {
      let nearest,
        d = 3
      for (const prev of before) {
        const delta = distance(item, prev)
        if (delta < d && item.mesh === prev.mesh) {
          d = delta
          nearest = prev
        }
      }
      if (nearest && d > 0.025) moved.push({ item, d, prev: nearest })
    }
    return moved
  }

  async function subject(walker) {
    const name = walker ? 'Sidewalk visitors' : 'District traffic'
    const before = instances(name)
    await wait(140)
    const candidates = movements(before, instances(name))
    candidates.sort((a, b) => distance(a.item, camera.position) - distance(b.item, camera.position))
    if (!candidates.length) return null
    const {
      item: { x, z, a },
      d,
    } = candidates[0]
    const norm = Math.hypot(a[8], a[10])
    const dx = -a[8] / norm,
      dz = -a[10] / norm
    const side = walker ? 2.6 : 5.7
    const lead = walker ? 2 : 5
    // Prefer viewing the subject from the street over a building or hedge.
    const eyes = [-side, side].map((s) => {
      const ex = x + dx * lead + s * dz,
        ez = z + dz * lead - s * dx
      return { ex, ez, score: Math.abs(pavementHeight(ex, ez) - terrainHeight(ex, ez) - 0.034) }
    })
    const { ex, ez } = eyes.sort((a, b) => a.score - b.score)[0]
    const aim = walker ? 0.7 : 3
    place([ex, ez, 1.16, Math.atan2(ex - x - dx * aim, z + dz * aim - ez), walker ? -0.26 : -0.17])
    return { x, z, travelM: d }
  }

  function gap({ mesh, a }) {
    const p = mesh.geometry.attributes.position
    let low = Infinity,
      x,
      z
    for (let j = 0; j < p.count; j++) {
      const u = p.getX(j),
        v = p.getY(j),
        w = p.getZ(j)
      const y = a[1] * u + a[5] * v + a[9] * w + a[13]
      if (y >= low) continue
      low = y
      x = a[0] * u + a[4] * v + a[8] * w + a[12]
      z = a[2] * u + a[6] * v + a[10] * w + a[14]
    }
    return low - pavementHeight(x, z)
  }

  async function contacts() {
    const tires = [],
      stance = [],
      lifted = []
    let prev = [],
      rolling = 0
    for (let j = 0; j < 10; j++) {
      const wheels = instances('Road wheels', 42)
      for (const wheel of wheels) tires.push(gap(wheel))
      for (const { item, prev: other } of movements(prev, wheels)) {
        const rotation = [4, 5, 6].reduce((s, k) => s + item.a[k] * other.a[k], 0)
        if (rotation < 0.985) rolling++
      }
      prev = wheels
      // Fleet emits adjacent left/right shoes for each walker. Sample both
      // soles and only grade the lower one for support during the swing.
      const feet = instances('Walking shoes', 42)
      for (let k = 1; k < feet.length; k++) {
        const l = feet[k - 1],
          r = feet[k]
        if (l.mesh !== r.mesh || l.i % 2 || r.i !== l.i + 1) continue
        const a = gap(l),
          b = gap(r)
        stance.push(Math.min(a, b))
        lifted.push(Math.max(a, b))
      }
      if (j < 9) await wait(89)
    }
    const summarize = (list) =>
      !list.length
        ? null
        : {
            samples: list.length,
            minM: Math.min(...list),
            maxM: Math.max(...list),
            p95AbsM: percentile(list.map(Math.abs), 0.95),
          }
    return {
      tires: summarize(tires),
      stance: summarize(stance),
      rolling,
      swingM: lifted.length ? Math.max(...lifted) : null,
    }
  }

  async function benchmark(ms) {
    const times = [],
      draws = [],
      triangles = []
    const start = performance.now()
    const origin = camera.position.clone()
    do {
      await frame()
      times.push(performance.now())
      const info = renderer.info.render
      draws.push(info.drawCalls ?? info.calls)
      triangles.push(info.triangles)
    } while (times.length < 12 || times.at(-1) - start < ms)
    const spans = times.slice(1).map((t, i) => t - times[i])
    return {
      frames: spans.length,
      fps: (1000 * spans.length) / (times.at(-1) - times[0]),
      p95Ms: percentile(spans, 0.95),
      maxMs: Math.max(...spans),
      draws: percentile(draws, 0.5),
      triangles: percentile(triangles, 0.5),
      travelM: camera.position.distanceTo(origin),
      particles: particles(),
    }
  }

  // Inspect the composited screenshot. A renderer may discard the drawing
  // buffer after presenting and still have delivered a correct browser frame.
  async function inspect(url) {
    const img = new Image()
    img.src = url
    await img.decode()
    const c = new OffscreenCanvas(320, 200).getContext('2d')
    c.drawImage(img, 0, 0, 320, 200)
    const { data } = c.getImageData(0, 0, 320, 200)
    let sum = 0,
      sum2 = 0,
      edges = 0,
      last = 0
    for (let i = 0; i < data.length; i += 4) {
      const y = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
      sum += y
      sum2 += y * y
      if (i % (320 * 4)) edges += Math.abs(y - last)
      last = y
    }
    const n = data.length / 4
    return {
      mean: sum / n,
      contrast: Math.sqrt(Math.max(0, sum2 / n - (sum / n) ** 2)),
      edgeDelta: edges / n,
    }
  }
  window.audit = { hardware, place, subject, contacts, benchmark, particles, inspect }
})()
