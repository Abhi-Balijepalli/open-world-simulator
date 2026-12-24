import type { StreetEmitter } from './streetParticles'
import type * as T from 'three'
import { furniture } from './urbanFixtures'
import { districtRoads, campusWalks } from './urbanNetwork'
import { pavement } from './urbanSurface'
import { visitors } from './needle-visitors'
import { cityTraffic } from './urbanTraffic'

export function urban(scene: T.Scene, emit: StreetEmitter) {
  const roads = districtRoads()
  const walks = campusWalks()
  pavement(scene, roads, walks)
  const fixtures = furniture(scene, roads, walks)
  const terrace = visitors(scene)
  const traffic = cityTraffic(scene, roads, walks, emit)
  return (t: number, camera: T.Camera, quality: number) => {
    fixtures(t, camera, quality)
    traffic(t, camera, quality)
    terrace(t, camera, quality)
  }
}
