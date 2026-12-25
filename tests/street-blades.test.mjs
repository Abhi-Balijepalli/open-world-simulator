import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { bladeLabel, signJunctions, streetBlades } from '../src/streetBlades.ts'
import { districtRoads } from '../src/urbanNetwork.ts'
import { terrainHeight } from '../src/world.ts'

test('sign copy keeps Seattle directionals, title case and ordinal suffixes', () => {
  for (const [source, expected] of [
    ['BROAD ST', 'Broad St'],
    ['W MCGRAW ST', 'W McGraw St'],
    ['22ND AVE NW', '22nd Ave NW'],
    ['NW 63RD ST', 'NW 63rd St'],
    ['7TH NB AVE N', '7th Ave N'],
    ['ALASKAN WR WAY S', 'Alaskan Way S'],
    ['2ND AV ET S', '2nd Ave Ext S'],
    ['POST AL', 'Post Alley'],
  ])
    assert.equal(bladeLabel(source), expected)
})

test('Broad and John follow the two surveyed bearings at their diagonal intersection', () => {
  const roads = districtRoads()
  const crossing = signJunctions(roads)
  const broad = roads.find((r) => r.name === 'BROAD ST' && r.begin.name === 'JOHN ST').frame(0, 0)
  const john = crossing(broad, 'BROAD ST', broad)
  assert.equal(john.name, 'JOHN ST')
  assert.ok(Math.abs(john.dx * broad.dx + john.dz * broad.dz) > 0.55)
  const reverse = crossing(broad, 'JOHN ST', john)
  assert.equal(reverse.name, 'BROAD ST')
  assert.ok(Math.abs(reverse.dx * broad.dx + reverse.dz * broad.dz) > 0.99)
})

test('both faces read left to right, clear the signal pole and cull in one bounded index buffer', (t) => {
  const text = []
  const ctx = {
    measureText: (s) => ({ width: s.length * 26 }),
    scale() {},
    fillRect() {},
    beginPath() {},
    roundRect() {},
    stroke() {},
    fillText: (s) => text.push(s),
    arc() {},
    fill() {},
  }
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  t.after(() => {
    delete globalThis.document
  })
  const scene = new T.Scene()
  const blades = streetBlades(scene)
  const p = { name: '22ND AVE NW', dx: 0.5, dz: -Math.sqrt(0.75), x: 311, z: -5856, sign: 1 }
  const other = { dx: 0.44, dz: Math.sqrt(1 - 0.44 ** 2) }
  blades.add(p, 'BALLARD AVE NW', other, 0.15, true)
  blades.add({ ...p, x: p.x + 800 }, 'BALLARD AVE NW', other)
  blades.finish()
  assert.deepEqual(text.sort(), ['22nd Ave NW', 'Ballard Ave NW'])
  assert.equal(scene.children.length, 1)
  const [mesh] = scene.children
  const g = mesh.geometry
  const { position, uv, normal } = g.attributes
  const at = (i) => new T.Vector3().fromBufferAttribute(position, i)
  for (const [base, dir] of [
    [0, other],
    [16, p],
  ]) {
    const line = new T.Vector3(dir.dx, 0, dir.dz)
    for (const i of [base, base + 4]) {
      const right = at(i + 1)
        .sub(at(i))
        .normalize()
      assert.ok(Math.abs(right.dot(line)) > 0.999)
      assert.ok(uv.getX(i) < uv.getX(i + 1) && uv.getY(i) < uv.getY(i + 2))
      const n = new T.Vector3().fromBufferAttribute(normal, i)
      assert.ok(right.cross(new T.Vector3(0, 1, 0)).dot(n) > 0.999)
      for (const v of [at(i), at(i + 1)]) assert.ok(Math.hypot(v.x - p.x, v.z - p.z) > 0.11)
    }
    const thickness = at(base).distanceTo(at(base + 5))
    assert.ok(thickness > 0.02 && thickness < 0.024)
  }
  const camera = new T.PerspectiveCamera()
  camera.position.set(p.x, terrainHeight(p.x, p.z), p.z)
  blades.refresh(camera, 2)
  assert.ok(mesh.visible && g.drawRange.count === g.index.count / 2)
  assert.notEqual(g.index.usage, T.DynamicDrawUsage)
  assert.deepEqual(g.index.updateRanges, [{ start: 0, count: g.drawRange.count }])
  const version = g.index.version
  camera.position.x += 2
  blades.refresh(camera, 2)
  assert.equal(g.index.version, version)
  camera.position.y += 900
  blades.refresh(camera, 2)
  assert.ok(!mesh.visible && g.drawRange.count === 0)
})
