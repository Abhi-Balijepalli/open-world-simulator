import type { Building } from './buildings'
import type { StreetEmitter } from './streetParticles'
import type * as T from 'three'
import { furniture } from './urbanFixtures'
import { districtRoads, campusWalks } from './urbanNetwork'
import { pavement } from './urbanSurface'
import { visitors } from './needle-visitors'
import { cityTraffic } from './urbanTraffic'
import type { Basket } from './litter'
import { occupiedLots } from './curbFixtures'
import { streetClutter } from './streetClutter'

export function urban(scene: T.Scene, emit: StreetEmitter, buildings: Building[]) {
  const roads = districtRoads()
  const walks = campusWalks()
  pavement(scene, roads, walks)
  const baskets: Basket[] = []
  const fixtures = furniture(scene, roads, walks, buildings, baskets)
  const lots = occupiedLots(buildings, 1.4)
  const clutter = streetClutter(scene, roads, fixtures, baskets, lots)
  const terrace = visitors(scene)
  const traffic = cityTraffic(scene, roads, walks, emit, buildings, clutter.areas)
  function update(t: number, camera: T.Camera, quality: number, dt: number) {
    fixtures.update(t, camera, quality)
    clutter.tick(dt, camera.position, quality)
    traffic(t, camera, quality)
    terrace(t, camera, quality)
  }
  return { update, baskets, lots, clutter }
}
