import test from 'node:test'
import assert from 'node:assert/strict'
import { sole } from '../src/world.ts'
import {
  curbLitter,
  pickupTarget,
  basketTarget,
  throwPath,
  canCollect,
  pickRange,
  throwRange,
} from '../src/litter.ts'

const p = { x: 0, y: sole + 10, z: 0, yaw: 0, speed: 0, grounded: true }
const bin = { x: 0, y: 10, z: 2, dx: 1, dz: 0, setting: 'stop' }
const piece = { x: 0, y: 10, z: 1, kind: 'cup', disposed: false }
const open = () => true

test('placement follows sidewalk elevation and stays stable as other districts load', () => {
  const height = (x, z) => 10 + x * 0.08 + z * 0.02
  const [a] = curbLitter([bin], height)
  assert.deepEqual(a, curbLitter([{ ...bin, x: -30 }, bin], height)[1])
  assert.deepEqual(a.pieces.map((q) => q.kind).sort(), ['bag', 'can', 'carton', 'cup'])
  for (const q of a.pieces) {
    assert.equal(q.y, height(q.x, q.z))
    for (const v of a.pieces) if (q !== v) assert.ok(Math.hypot(q.x - v.x, q.z - v.z) >= 0.5)
  }
  for (const ground of [() => undefined, () => 11])
    assert.deepEqual(curbLitter([bin], ground)[0].pieces, [])
})
test('only a slow, grounded pilot can pick up or throw', () => {
  assert.ok(canCollect(p))
  for (const pilot of [
    { ...p, grounded: false },
    { ...p, y: -1 },
    { ...p, speed: 8 },
  ]) {
    assert.equal(canCollect(pilot), false)
    assert.equal(pickupTarget(pilot, [piece], open), undefined)
    assert.equal(basketTarget(pilot, [bin], open), undefined)
  }
})
test('reach excludes other floors, collected pieces, walls and objects behind the pilot', () => {
  const behind = { ...piece, z: -1 }
  const side = { ...piece, x: 1, z: 0 }
  assert.equal(pickupTarget(p, [side, piece], open), piece)
  assert.equal(
    pickupTarget(p, [piece, side], (_p, q, bin) => q !== piece && !bin),
    side,
  )
  assert.equal(
    pickupTarget(
      p,
      [behind, { ...piece, z: pickRange + 0.01 }, { ...piece, y: 8 }, { ...piece, disposed: true }],
      open,
    ),
    undefined,
  )
  assert.equal(pickupTarget({ ...p, yaw: Math.PI }, [piece, behind], open), behind)
  const underfoot = { ...piece, z: -0.18 }
  assert.equal(pickupTarget(p, [underfoot], open), underfoot)
  const far = { ...bin, z: throwRange }
  assert.equal(
    basketTarget(p, [bin, far], (_p, q, isBin) => q !== bin && isBin),
    far,
  )
  assert.equal(basketTarget(p, [far, bin], open), bin)
  assert.equal(
    basketTarget(
      p,
      [
        { ...bin, z: throwRange + 0.01 },
        { ...bin, y: 12 },
      ],
      open,
    ),
    undefined,
  )
})
test('a walking hint can point to a visible item beyond reach without allowing pickup', () => {
  const distant = { ...piece, z: 3.6 }
  assert.equal(pickupTarget(p, [distant], open), undefined)
  assert.equal(pickupTarget(p, [distant], open, 5.5), distant)
  assert.equal(
    pickupTarget(p, [distant], () => false, 5.5),
    undefined,
  )
})
test('throws clear the opening, drop vertically inside and score only at the liner floor', () => {
  for (const d of [0.32, 1.9, throwRange]) {
    const start = { x: 0.32, y: 11.14, z: bin.z - d }
    const arc = throwPath(start, bin)
    const dt = 0.01
    const acc = (arc(dt * 2).y - 2 * arc(dt).y + arc(0).y) / dt ** 2
    assert.ok(Math.abs(acc + 9.81) < 1e-6)
    let entered = false,
      done = false
    for (let i = 0; i < 150; i++) {
      const q = arc(i * dt)
      if (q.progress < 1) {
        assert.ok(q.y > bin.y + 1.05)
        assert.equal(q.done, false)
      } else {
        assert.equal(q.x, bin.x)
        assert.equal(q.z, bin.z)
        if (!entered) assert.ok(q.y > bin.y + 1.05)
        entered = true
        assert.equal(q.done, q.y <= bin.y + 0.13)
        if (q.done) {
          done = true
          break
        }
      }
    }
    assert.ok(entered && done)
  }
})
