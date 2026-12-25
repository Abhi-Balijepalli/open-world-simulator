import { LoadingManager, TextureLoader } from 'three'

// Terrain requests can start at module evaluation, well before the renderer
// is ready. Track each wave, including the one created by city construction.
const manager = new LoadingManager()
let idle = Promise.resolve()
manager.onStart = () => {
  idle = new Promise<void>((resolve) => {
    manager.onLoad = resolve
  })
}
export const worldTextures = new TextureLoader(manager)
export const texturesReady = () => idle
