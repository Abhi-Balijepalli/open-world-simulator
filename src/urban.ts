import type * as T from 'three'
import { furniture } from './urbanFixtures'
import { districtRoads } from './urbanNetwork'
import { pavement } from './urbanSurface'
import { cityTraffic } from './urbanTraffic'

export function urban(scene: T.Scene) {
  const roads = districtRoads()
  pavement(scene, roads)
  const fixtures = furniture(scene, roads)
  const traffic = cityTraffic(scene, roads)
  return (t: number, camera: T.Camera, quality: number) => {
    fixtures(t, camera, quality)
    traffic(t, camera, quality)
  }
}
