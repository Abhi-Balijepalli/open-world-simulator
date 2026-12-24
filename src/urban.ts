import * as T from 'three'
import { furniture } from './urbanFixtures'
import { districtRoads } from './urbanNetwork'
import { pavement } from './urbanSurface'
export function urban(scene: T.Scene) {
  const roads = districtRoads()
  pavement(scene, roads)
  return furniture(scene, roads)
}
