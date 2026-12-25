import * as T from 'three'

// Pick the API before requesting a context. Once a canvas has been bound to
// either API, the browser cannot hand that same canvas to a different one.
export async function renderBackend(canvas: HTMLCanvasElement) {
  const requested = new URLSearchParams(location.search).get('renderer')
  if (requested === 'webgpu' && navigator.gpu) {
    const surface = canvas.cloneNode(false) as HTMLCanvasElement
    try {
      const { WebGPURenderer } = await import('three/webgpu')
      const renderer = new WebGPURenderer({
        canvas: surface,
        antialias: true,
        alpha: false,
        logarithmicDepthBuffer: true,
      })
      await renderer.init()
      if ('isWebGPUBackend' in renderer.backend && renderer.backend.isWebGPUBackend) {
        const { nativeScene, nativeColumn } = await import('./nativeScene')
        canvas.replaceWith(surface)
        const device = (renderer.backend as unknown as { device: GPUDevice }).device
        return { renderer, name: 'WebGPU', nativeScene, nativeColumn, device }
      }
      renderer.dispose()
    } catch (error) {
      console.warn('WebGPU unavailable. Retrying in WebGL 2.', error)
    }
  }
  if (!canvas.getContext('webgl2', { antialias: true, alpha: false })) {
    throw Error('No graphics context')
  }
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, reversedDepthBuffer: true })
  return { renderer, name: 'WebGL 2', nativeScene: undefined, device: undefined }
}

// Wait once at launch, never in the flight loop. Poll the WebGL fence
// without blocking the browser on a synchronous GPU readback.
export async function firstFrame(backend: Awaited<ReturnType<typeof renderBackend>>) {
  if (backend.device) return backend.device.queue.onSubmittedWorkDone()
  const gl = backend.renderer.getContext() as WebGL2RenderingContext
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) throw Error('WebGL 2 context unavailable')
  gl.flush()
  try {
    for (;;) {
      const state = gl.clientWaitSync(fence, 0, 0)
      if (state === gl.WAIT_FAILED) throw Error('WebGL 2 frame interrupted')
      if (state !== gl.TIMEOUT_EXPIRED) return
      await new Promise(requestAnimationFrame)
    }
  } finally {
    gl.deleteSync(fence)
  }
}
