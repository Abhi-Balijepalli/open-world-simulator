import * as T from 'three'
import { stadiumSites } from './sodo.ts'
import { football } from './stadiumFootball.ts'
import { baseball } from './stadiumBaseball.ts'

export function stadiumDistrict(scene: T.Scene) {
  for (const [i, site] of stadiumSites.entries()) {
    const root = new T.Group()
    root.name = site.name
    root.position.set(site.x, 0, site.z)
    root.rotation.y = -Math.PI / 6
    scene.add(root)
    if (i === 0) football(root)
    else baseball(root)
  }
}

export function stadiumDetail(scene: T.Scene) {
  const venues = stadiumSites.map(({ name }) => scene.getObjectByName(name))
  return (eye: T.Vector3, range: number, fine: number) => {
    for (const venue of venues) {
      if (!venue) continue
      const distance = eye.distanceTo(venue.position)
      venue.visible = distance < range + 320 || eye.y > 1500
      for (const mesh of venue.children)
        if (mesh.userData.stadiumDetail) mesh.visible = distance < fine + 320
    }
  }
}
