import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as T from 'three'
import { dumpsterGeometry } from '../src/dumpster.ts'

for (const recycling of [false, true]) {
  const name = recycling ? 'recycling' : 'refuse'
  test(name + ' dumpster is grounded on four casters and usable as one packed street mesh', () => {
    const g = dumpsterGeometry(recycling)
    const { position, normal, color, uv } = g.attributes
    const size = g.boundingBox.getSize(new T.Vector3())
    const center = g.boundingBox.getCenter(new T.Vector3())
    assert.ok(Math.abs(center.x) + Math.abs(center.z) < 1e-6)
    assert.ok(Math.abs(size.x - 1.9) < 0.06 && Math.abs(size.z - 1.12) < 0.04)
    assert.ok(Math.abs(size.y - 1.35) < 0.04)
    assert.ok(g.boundingSphere.radius < 1.4)
    assert.equal(g.boundingBox.min.y, 0)
    assert.equal(g.groups.length, 0)
    assert.ok(g.index.count / 3 >= 4000 && g.index.count / 3 <= 8000)
    for (const attribute of [normal, color, uv]) assert.equal(position.count, attribute.count)
    for (const c of color.array) assert.ok(c >= 0 && c <= 1)
    const contacts = new Set(),
      modes = new Set()
    const v = new T.Vector3()
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(v.fromBufferAttribute(normal, i).length() - 1) < 1e-5)
      assert.ok(uv.getX(i) >= 0.32 && uv.getX(i) <= 0.95)
      modes.add(uv.getY(i))
      if (position.getY(i) < 1e-6) {
        assert.ok(Math.abs(position.getX(i)) > 0.54 && Math.abs(position.getZ(i)) > 0.18)
        contacts.add(Math.sign(position.getX(i)) * 2 + Math.sign(position.getZ(i)))
      }
    }
    assert.equal(contacts.size, 4)
    assert.deepEqual(modes, new Set([0, -1]))
    const tri = new T.Triangle()
    for (let i = 0; i < g.index.count; i += 3) {
      tri.a.fromBufferAttribute(position, g.index.getX(i))
      tri.b.fromBufferAttribute(position, g.index.getX(i + 1))
      tri.c.fromBufferAttribute(position, g.index.getX(i + 2))
      assert.ok(tri.getArea() > 1e-9)
    }
  })
  test(
    name + ' has two unobstructed lifting pockets and an independently ribbed lid on each half',
    () => {
      const mesh = new T.Mesh(
        dumpsterGeometry(recycling),
        new T.MeshBasicMaterial({ side: T.DoubleSide }),
      )
      const ray = (x, y, z, dy, dz) =>
        new T.Raycaster(new T.Vector3(x, y, z), new T.Vector3(0, dy, dz)).intersectObject(mesh)
      const top = (x, z) => ray(x, 2, z, -1, 0)[0].point.y
      for (const sign of [-1, 1]) {
        const x = 0.417 * sign
        assert.ok(top(x, -0.3) > top(x, 0.3) + 0.04)
        assert.ok(top(x, 0) > top(x + 0.074, 0) + 0.024)
        assert.ok(top(x, 0) > top(0, 0) + 0.07)
        for (const y of [0.707, 0.763, 0.818]) {
          for (const u of [0.826, 0.878, 0.922]) assert.equal(ray(sign * u, y, 1, 0, -1).length, 0)
        }
        for (const u of [0.795, 0.949]) assert.ok(ray(sign * u, 0.763, 1, 0, -1).length > 0)
        for (const y of [0.667, 0.859]) assert.ok(ray(sign * 0.878, y, 1, 0, -1).length > 0)
      }
      const gap = Math.abs(top(-0.417, 0.16) - top(0.417, 0.16))
      assert.ok(recycling ? gap < 0.001 : gap > 0.02)
    },
  )
}

test('weathering and sorting graphics are deterministic and distinguish the two streams', () => {
  const waste = dumpsterGeometry(),
    blue = dumpsterGeometry(true)
  const again = dumpsterGeometry()
  for (const channel of ['position', 'uv', 'color'])
    assert.deepEqual(waste.attributes[channel].array, again.attributes[channel].array)
  const sample = (g, x, y) => {
    const ray = new T.Raycaster(new T.Vector3(x, y, 1), new T.Vector3(0, 0, -1))
    const surface = ray.intersectObject(new T.Mesh(g))[0]
    return new T.Color().fromBufferAttribute(g.attributes.color, surface.face.a)
  }
  const green = sample(waste, 0, 0.55),
    navy = sample(blue, 0, 0.55)
  assert.ok(green.g > green.b && navy.b > navy.g)
  // The waste can's centre flute is bright and the space beside it is
  // dark. The same point lies in the white centre of the three arrows.
  assert.ok(sample(waste, 0, 0.775).r > 0.6)
  assert.ok(sample(waste, 0.017, 0.775).r < 0.05)
  assert.ok(sample(blue, 0.017, 0.775).r > 0.6)
})
