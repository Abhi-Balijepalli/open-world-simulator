import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { bedHeight } from '../src/bathymetry.ts'
import { bedWash } from '../src/bedWash.ts'
import { caustics } from '../src/caustics.ts'
import { chase } from '../src/chase.ts'
import { move, sole } from '../src/world.ts'
import { viewpoints, startingView } from '../src/viewpoints.ts'
import { swell } from '../src/waterColumn.ts'

const site = viewpoints[startingView('elliott-bay-dive')].player

test('a deliberate dive trims to neutral with controls released and resumes ascent on Space', () => {
  const p = { ...site }
  for (let i = 0; i < 720; i++) move(p, 0, 0, 0, false, 1 / 120)
  assert.equal(p.y, -7)
  for (let i = 0; i < 120; i++) move(p, 0, 0, 1, false, 1 / 120)
  assert.ok(p.y > 0 && !p.grounded)
})

test('the underwater camera clears the seabed in both views and recovers after looking up', () => {
  const p = { ...site, y: bedHeight(site.x, site.z) + sole }
  const camera = new T.PerspectiveCamera()
  const follow = chase(camera)
  const show = (pitch, first) => {
    p.pitch = pitch
    const helmet = follow(p, 1 / 60, first, (a, b) => a.distanceTo(b), 4.5, false)
    const { x, y, z } = camera.position
    assert.ok(y < 0 && y > bedHeight(x, z) + 0.35)
    return helmet
  }
  assert.equal(show(1.4, false), true)
  for (let k = 0; k < 20; k++) show(0, false)
  assert.equal(show(0, false), false)
  for (let j = 0; j < 8; j++) {
    p.yaw = (j * Math.PI) / 4
    for (let k = -15; k <= 15; k++) show(k / 10, false)
  }
  assert.ok(show(1.4, true))
})

test('a moving wave field projects changing illumination with bounded updates', () => {
  const group = new T.Group()
  const update = caustics(group)
  const light = group.getObjectByName('Wave caustics')
  const eye = new T.Vector3(site.x, site.y, site.z)
  update(0, eye, 1, 2)
  const { map } = light
  const first = map.image.data.slice(),
    version = map.version
  assert.ok(
    first.some((x, i) => i % 4 === 0 && x > 150) && first.some((x, i) => i % 4 === 0 && x < 10),
  )
  update(0.008, eye, 1, 2)
  assert.equal(map.version, version)
  update(0.12, eye, 1, 2)
  assert.notDeepEqual(first, map.image.data)
  update(0.2, eye, 1, 0)
  assert.equal(light.intensity, 0)
  assert.equal(map.version, version + 1)
})

test('only thrust close to the bed stirs sediment and the wake clears on reset', () => {
  const group = new T.Group()
  const update = bedWash(group, swell())
  const cloud = group.getObjectByName('Disturbed sediment')
  const camera = new T.PerspectiveCamera()
  const p = { ...site }
  const engine = {
    position: new T.Vector3(site.x, p.y - 1, site.z),
    axis: new T.Vector3(0, -1, 0),
    level: 0.64,
  }
  const tick = (dt) => update(dt, camera, p, [engine])
  tick(1 / 10)
  assert.equal(cloud.visible, false)
  p.y = bedHeight(p.x, p.z) + sole
  engine.position.y = p.y - 1
  tick(1 / 10)
  assert.ok(cloud.visible && cloud.count > 0)
  engine.axis.y = 1
  for (let i = 0; i < 40; i++) tick(0.1)
  assert.equal(cloud.visible, false)
  engine.axis.y = -1
  tick(0.1)
  tick(0)
  assert.equal(cloud.visible, false)
})
