import { worldTextures } from './worldTextures.ts'
import * as T from 'three'

// Keep a single GPU copy of each surface across the campus and terrain.
// Three uses the repeat transform on campus meshes. The terrain shader
// samples these same maps directly, with its own world-space coordinates.
function tile(url: string, meters: number) {
  const texture = worldTextures.load(url)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 16
  texture.repeat.setScalar(1 / meters)
  return texture
}

let asphalt: T.Texture | undefined
let concrete: T.Texture | undefined

export function asphaltTexture() {
  return (asphalt ??= tile(
    new URL('../assets/infrastructure/roads/asphalt_02_diff_1k.jpg', import.meta.url).href,
    3,
  ))
}

export function concreteTexture() {
  return (concrete ??= tile(
    new URL('../assets/infrastructure/roads/concrete_floor_02_diff_1k.jpg', import.meta.url).href,
    2,
  ))
}
