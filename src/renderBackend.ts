import * as T from 'three'

// Pick the API before requesting a context. Once a canvas has been bound to
// either API, the browser cannot hand that same canvas to a different one.
export async function renderBackend(canvas: HTMLCanvasElement) {
  const status = document.getElementById('arrivalStatus')!
  const requested = new URLSearchParams(location.search).get('renderer')
  if (requested === 'webgpu' && navigator.gpu) {
    status.textContent = 'Starting WebGPU…'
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
        status.textContent = 'Building Seattle Center with WebGPU…'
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
    document.getElementById('hud')?.remove()
    document.body.append(
      'Emerald City needs WebGL 2 or WebGPU. Enable hardware acceleration and reload.',
    )
    throw Error('No graphics context')
  }
  status.textContent = 'Building Seattle Center with WebGL 2…'
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, reversedDepthBuffer: true })
  return { renderer, name: 'WebGL 2', nativeScene: undefined, device: undefined }
}
