import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { gutterGeometry } from '../src/gutter.ts'

for (const [kind, [length, height, width, budget]] of Object.entries({
  leaf: [156, 13, 126, 149],
  receipt: [194, 17, 74, 600],
  wrapper: [164, 38, 90, 600],
  bottle: [231, 65, 76, 1200],
})) {
  test(kind + ' has pavement contact, usable vertex materials and one indexed draw', () => {
    const g = gutterGeometry(kind)
    const { position, uv, color, normal } = g.attributes
    assert.ok(g.index.count % 3 === 0 && g.index.count / 3 <= budget)
    assert.equal(g.groups.length, 0)
    const bounds = g.boundingBox
    const center = bounds.getCenter(new T.Vector3())
    assert.ok(Math.abs(center.x) + Math.abs(center.z) < 1e-6)
    assert.ok(Math.abs(bounds.min.y) < 1e-6)
    const size = bounds.getSize(new T.Vector3()).multiplyScalar(1000)
    assert.ok(size.distanceTo(new T.Vector3(length, height, width)) < 3)
    assert.ok(g.boundingSphere.radius > 0)
    const foot = []
    for (const attr of [uv, color, normal]) assert.equal(attr.count, position.count)
    for (const c of color.array) assert.ok(c >= 0 && c <= 1)
    const v = new T.Vector3()
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < 1e-6) foot.push(position.getX(i))
      assert.ok(uv.getX(i) >= 0.32 && uv.getX(i) <= 0.95)
      assert.ok(uv.getY(i) === 0 || uv.getY(i) === -1)
      assert.ok(Math.abs(v.fromBufferAttribute(normal, i).length() - 1) < 1e-5)
    }
    assert.ok(Math.max(...foot) - Math.min(...foot) > length * 0.0005)
    const triangle = new T.Triangle()
    for (let i = 0; i < g.index.count; i += 3) {
      triangle.setFromAttributeAndIndices(
        position,
        g.index.getX(i),
        g.index.getX(i + 1),
        g.index.getX(i + 2),
      )
      assert.ok(triangle.getArea() > 1e-9)
    }
  })
}

const mesh = (kind) => new T.Mesh(gutterGeometry(kind), new T.MeshBasicMaterial())
function vertical(m, x, z, sign = -1) {
  const ray = new T.Raycaster(new T.Vector3(x, -sign * 0.2, z), new T.Vector3(0, sign, 0))
  return ray.intersectObject(m)[0]
}

test('the blade and paper have visible backs with front-side culling', () => {
  for (const kind of ['leaf', 'receipt']) {
    const m = mesh(kind)
    for (const [x, z] of [
      [0, 0.005],
      [-0.024, -0.014],
      [0.023, 0.008],
    ]) {
      const front = vertical(m, x, z),
        back = vertical(m, x, z, 1)
      assert.ok(front.face.normal.y > 0 && back.face.normal.y < 0)
      assert.ok(Math.abs(front.point.y - back.point.y) < 0.001)
    }
  }
})

test('barcode ink remains above the curled paper and alternates with exposed stock', () => {
  const m = mesh('receipt')
  let last = false,
    bars = 0
  for (let i = -60; i <= 60; i++) {
    const { face } = vertical(m, 0.065, i * 0.0005 + 0.00015)
    const dark = m.geometry.attributes.color.getX(face.a) < 0.05
    if (dark && !last) bars++
    last = dark
  }
  assert.equal(bars, 22)
})

test('foil is open at the lip and reflective inside, with a matte print band', () => {
  const m = mesh('wrapper')
  const lip = vertical(m, 0.073, 0)
  assert.ok(lip.point.y < 0.01 && lip.uv.y === -1)
  assert.equal(vertical(m, -0.02, 0).uv.y, 0)
})

test('drink has a crushed label below the shoulder and a capped end', () => {
  const m = mesh('bottle')
  const dent = vertical(m, -0.02, 0),
    shoulder = vertical(m, 0.047, 0)
  assert.ok(shoulder.point.y - dent.point.y > 0.012)
  assert.equal(dent.uv.y, 0)
  assert.equal(shoulder.uv.y, -1)
  const ray = new T.Raycaster(new T.Vector3(0.2, 0.033, 0), new T.Vector3(-1, 0, 0))
  assert.ok(ray.intersectObject(m)[0].point.x > 0.11)
})
