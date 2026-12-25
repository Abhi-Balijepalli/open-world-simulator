import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { districtIndices, districtNormals } from '../src/districtGeometry.ts'
import { WallPlanes } from '../src/wallLayout.ts'
import { details } from '../src/envelope.ts'

test('packed district retains Three geometry for shared vertices, roof equipment and isolated points', () => {
  const ring = [
    { x: 23.007, z: 17.3 },
    { x: 61.825, z: 18.4 },
    { x: 62.5, z: 55 },
    { x: 23.59, z: 52.765 },
  ]
  const positions = ring.flatMap((p) => [p.x, 52.2, p.z])
  const data = {
    positions,
    uv: new Array(8).fill(0),
    colors: new Array(12).fill(0),
    faces: Array.from({ length: 8 }, () => []),
  }
  data.faces[4].push(0, 2, 1, 2, 0, 3)
  details(data, ring, 42, 34, 11.2, 41, 1, 7189, 0, [])
  // Include a collapsed triangle and an unused vertex as may occur with
  // explicitly closed outline rings in user-imported geometry.
  const last = positions.length / 3
  positions.push(400, 12, 37, 400, 12, 37, 402, 14, 38, 50, 10, 30)
  data.faces[7].push(last, last + 1, last + 2)
  const source = new T.Float32BufferAttribute(positions, 3)
  const expected = new T.BufferGeometry().setAttribute('position', source)
  expected.setIndex(data.faces.flat())
  expected.computeVertexNormals()
  const actual = new T.BufferGeometry().setAttribute('position', source)
  districtIndices(actual, data.faces)
  districtNormals(actual)
  assert.ok(actual.index.count > 300)
  assert.deepEqual(actual.index.array, expected.index.array)
  assert.deepEqual(actual.attributes.normal.array, expected.attributes.normal.array)
  let at = 0
  for (const group of actual.groups) {
    assert.equal(group.start, at)
    assert.equal(group.count, data.faces[group.materialIndex].length)
    assert.ok(group.count > 0)
    at += group.count
  }
  assert.equal(at, actual.index.count)
})

test('indices remain valid at the WebGL primitive restart threshold', () => {
  for (const count of [65535, 65536, 94765]) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3))
    districtIndices(g, [[], [0, 1, 2], [], [0, count - 2, count - 1]])
    assert.equal(g.index.array.constructor, count > 65535 ? Uint32Array : Uint16Array)
    assert.equal(g.index.getX(5), count - 1)
    assert.deepEqual(g.groups, [
      { start: 0, count: 3, materialIndex: 1 },
      { start: 3, count: 3, materialIndex: 3 },
    ])
  }
})

test('millimetre wall identity survives colliding corner keys and adjoining edges', () => {
  const planes = new WallPlanes()
  // (0,0) and (1,65537) mm occupy the same bucket.
  assert.equal(planes.register(0, 0, 5, 6), 0)
  assert.equal(planes.register(0.001, 65.537, 5, 6), 0)
  assert.equal(planes.register(0, 0, 7, 6), 0)
  assert.equal(planes.register(0.0002, -0.0004, 5, 6), 0.009)
  assert.equal(planes.register(0.001, 65.537, 5, 6), 0.009)
  for (let i = 0; i < 25; i++) planes.register(0, 0, 5, 6)
  assert.equal(planes.register(0, 0, 5, 6), 0.072)
})

test('cell packing keeps entire lots together and preserves trim and shop winding', () => {
  const lots = [
    { x: -720, z: -740, trim: 6, shop: 0 },
    { x: -30, z: -730, trim: 9, shop: 3 },
    { x: -728, z: -708, trim: 12, shop: 6 },
    { x: -25, z: -711, trim: 12, shop: 12 },
  ]
  const faces = [
    [],
    [0, 2, 1],
    [],
    [],
    [5, 4, 3],
    [0, 1, 2, 0, 2, 3, 4, 5, 6, 7, 8, 9],
    [7, 9, 8],
    [4, 6, 5, 7, 9, 8, 10, 11, 12, 10, 12, 13],
  ]
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(42), 3))
  districtIndices(g, faces, lots)
  assert.deepEqual(
    g.groups.map((group) => group.materialIndex),
    [1, 4, 5, 5, 6, 7, 7],
  )
  assert.deepEqual(
    g.groups.map(({ start, count }) => [...g.index.array.slice(start, start + count)]),
    [
      faces[1],
      faces[4],
      [0, 1, 2, 0, 2, 3, 7, 8, 9],
      [4, 5, 6],
      faces[6],
      [4, 6, 5, 10, 11, 12, 10, 12, 13],
      [7, 9, 8],
    ],
  )
  assert.equal(g.index.count, faces.flat().length)
})
