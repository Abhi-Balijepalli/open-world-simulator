import type { Building } from './buildings'
import type { StreetEmitter } from './streetParticles'
import type * as T from 'three'
import { furniture } from './urbanFixtures'
import { districtRoads, campusWalks } from './urbanNetwork'
import { pavement } from './urbanSurface'
import { visitors } from './needle-visitors'
import { cityTraffic } from './urbanTraffic'
import type { Basket } from './litter'

export function urban(scene: T.Scene, emit: StreetEmitter, buildings: Building[]) {
  const roads = districtRoads()
  const walks = campusWalks()
  pavement(scene, roads, walks)
  const baskets: Basket[] = []
  const fixtures = furniture(scene, roads, walks, buildings, baskets)
  const terrace = visitors(scene)
  const traffic = cityTraffic(scene, roads, walks, emit, buildings)
  function update(t: number, camera: T.Camera, quality: number) {
    fixtures(t, camera, quality)
    traffic(t, camera, quality)
    terrace(t, camera, quality)
  }
  return { update, baskets }
}
