import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { cardboardGeometry } from '../src/cardboard.ts'

for (const kind of ['open', 'tied', 'parcel']) {
  test(kind + ' cardboard fits street batches, face budget and pavement contact', () => {
    const g = cardboardGeometry(kind)
    assert.equal(g.groups.length, 0)
    assert.ok(g.index.count % 3 === 0 && g.index.count / 3 <= 2300)
    const { position, normal, color, uv } = g.attributes
    const center = g.boundingBox.getCenter(new T.Vector3())
    const size = g.boundingBox.getSize(new T.Vector3())
    assert.ok(size.x >= 0.45 && size.x <= 0.68)
    assert.ok(size.z > 0.3 && size.z < 0.55)
    if (kind === 'tied') assert.ok(size.y < 0.16)
    else assert.ok(size.y > 0.2)
    assert.ok(Math.abs(center.x) + Math.abs(center.z) < 1e-6)
    assert.ok(Math.abs(g.boundingBox.min.y) < 1e-6)
    for (const attr of [normal, color, uv]) assert.equal(attr.count, position.count)
    for (const c of color.array) assert.ok(c >= 0 && c <= 1)
    const n = new T.Vector3()
    const foot = new T.Box3()
    const finishes = new Set()
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-5)
      assert.equal(uv.getY(i), 0)
      assert.ok(uv.getX(i) > 0.32 && uv.getX(i) <= 1)
      finishes.add(uv.getX(i))
      if (position.getY(i) < 0.00001) foot.expandByPoint(n.fromBufferAttribute(position, i))
    }
    assert.ok(finishes.size >= 3)
    assert.ok(foot.min.x < -0.17 && foot.max.x > 0.17 && foot.min.z < -0.07 && foot.max.z > 0.07)
    const tri = new T.Triangle()
    for (let i = 0; i < g.index.count; i += 3) {
      tri.a.fromBufferAttribute(position, g.index.getX(i))
      tri.b.fromBufferAttribute(position, g.index.getX(i + 1))
      tri.c.fromBufferAttribute(position, g.index.getX(i + 2))
      assert.ok(tri.getArea() > 1e-9)
    }
  })
}

test('the open crate has a cut-through handhold and a real lined interior', () => {
  const mesh = new T.Mesh(
    cardboardGeometry('open'),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
  )
  const near = (y) =>
    new T.Raycaster(new T.Vector3(1, y, 0.06), new T.Vector3(-1, 0, 0)).intersectObject(mesh, false)
  assert.ok(near(0.107)[0].point.x < 0)
  const wall = near(0.15)
  assert.ok(wall[0].point.x > 0.24)
  const thickness = wall[1].distance - wall[0].distance
  assert.ok(thickness > 0.003 && thickness < 0.007)
  const floor = new T.Raycaster(new T.Vector3(0, 1, 0), new T.Vector3(0, -1, 0)).intersectObject(
    mesh,
    false,
  )
  assert.ok(floor[0].point.y < 0.02)
})

test('upper and front shipping labels expose both paper and ink above the box', () => {
  const g = cardboardGeometry('parcel')
  const mesh = new T.Mesh(g, new T.MeshBasicMaterial())
  const { color } = g.attributes
  for (const top of [false, true]) {
    let paper = 0,
      ink = 0
    for (let i = 0; i < 100; i++) {
      const x = -0.196 + i * 0.0011
      const ray = top
        ? new T.Raycaster(new T.Vector3(x, 1, 0.044), new T.Vector3(0, -1, 0))
        : new T.Raycaster(new T.Vector3(x, 0.093, 1), new T.Vector3(0, 0, -1))
      const hit = ray.intersectObject(mesh, false)[0]
      const red = color.getX(hit.face.a)
      if (red > 0.76) paper++
      if (red < 0.04) ink++
    }
    assert.ok(paper > 10 && ink > 10)
  }
})
