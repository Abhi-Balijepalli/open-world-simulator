import { positionWorld, texture, vec2 } from 'three/tsl'
import type { Texture } from 'three'
import { lampGrid } from './lampField'

export function lampEnergy(pools: Texture) {
  const { west, north, span } = lampGrid
  return texture(pools, positionWorld.xz.sub(vec2(west, north)).div(span)).r
}
