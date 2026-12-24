import * as T from 'three'
import { districtRoads } from './urbanNetwork'
import { pavement } from './urbanSurface'
export function urban(scene: T.Scene) {
  const roads = districtRoads()
  pavement(scene, roads)
  return (_t: number, _camera: T.Camera, _quality: number) => {}
}
