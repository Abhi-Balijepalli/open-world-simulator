import test from 'node:test'
import assert from 'node:assert/strict'
import { walkCycle, kneeFlex, femur, shin, stride } from '../src/urbanStride.ts'
import { landmarkFootprint } from '../src/campus-sites.ts'
import { footprints } from '../src/footprints.ts'
import { inside, grid } from '../src/world.ts'
import { campusWalks, districtRoads } from '../src/urbanNetwork.ts'
import { advance, circuits, lightState, phaseFor } from '../src/urbanRoutes.ts'
import { terrainHeight } from '../src/world.ts'

const roads = districtRoads()

test('street frames preserve SDOT widths and stay on Seattle Center surface streets', () => {
  assert.ok(roads.length >= 200)
  const broad = roads.find((r) => r.name === 'BROAD ST' && r.begin.name === 'DENNY WAY')
  assert.ok(broad)
  const junction = broad.frame(0, 0)
  assert.ok(Math.hypot(junction.x + 176, junction.z - 145) < 1)
  for (const r of roads) {
    assert.doesNotMatch(r.name, /TUNNEL|RP$|WALKWAY/)
    for (const piece of r.pieces) {
      const at = (piece.start + piece.end) / 2
      const a = r.frame(at, -r.width / 2),
        b = r.frame(at, r.width / 2)
      assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - r.width) < 1e-6)
      assert.ok(Number.isFinite(terrainHeight(a.x, a.z)))
    }
  }
})

test('traffic curves stay inside street bounds including their turns', () => {
  const routes = circuits(roads)
  assert.equal(routes.length, 3)
  const edges = roads.flatMap((r) =>
    r.pieces.map((piece) => ({ ...piece, radius: r.width / 2 - 1 })),
  )
  for (const route of routes) {
    assert.ok(route.length > 2200)
    assert.ok(route.curve.getPointAt(0).distanceTo(route.curve.getPointAt(1)) < 1e-6)
    for (let t = 0; t < route.length; t += 2) {
      const { x, z } = route.curve.getPointAt(t / route.length)
      assert.ok(
        edges.some(({ a, dx, dz, start, end, radius }) => {
          const u = Math.max(0, Math.min(end - start, (x - a.x) * dx + (z - a.z) * dz))
          return (x - a.x - u * dx) ** 2 + (z - a.z - u * dz) ** 2 < radius * radius
        }),
        'vehicle footprint outside road at ' + [x, z],
      )
    }
  }
  assert.deepEqual(circuits(roads.filter((r) => r.name !== '5TH AVE N')), [])
})

test('five minutes of traffic respect alternating signals and maintain headway', () => {
  assert.equal(lightState(0, phaseFor('BROAD ST')), 'green')
  assert.equal(lightState(0, phaseFor('5TH AVE N')), 'red')
  for (const route of circuits(roads)) {
    let stopped = 0,
      travel = 0
    for (let n = 0; n < 3000; n++) {
      const t = n / 10
      const previous = route.cars.map((c) => c.at)
      advance(route, t, 0.1)
      const wrap = (distance) => (distance + route.length) % route.length
      for (const [i, c] of route.cars.entries()) {
        const leader = route.cars[(i + 1) % route.cars.length]
        assert.ok(wrap(leader.at - c.at) >= 6.4 - 1e-6)
        const distance = wrap(c.at - previous[i])
        travel += distance
        for (const signal of route.stops) {
          const until = wrap(signal.at - previous[i])
          if (until > 2 || lightState(t, signal.phase) === 'green') continue
          assert.ok(distance <= until + 1e-6)
          if (distance < 1e-6) stopped++
        }
      }
    }
    assert.ok(stopped > 100)
    assert.ok(travel / route.cars.length > 600)
  }
})

test('stride holds the planted shoe still while the knee solves the ankle target', () => {
  for (let i = 0; i < 100; i++) {
    const p = i / 100,
      cycle = walkCycle(p)
    const { forward, hip, ankle } = cycle
    assert.ok(ankle >= 0.081)
    assert.ok(Math.abs(walkCycle(p + 0.5).hip - hip) < 1e-6)
    if (p < 0.55) assert.ok(Math.abs(forward + stride * p - walkCycle(0).forward) < 1e-6)
    const solved = kneeFlex(hip - ankle, forward)
    const down = femur * Math.cos(solved.thigh) + shin * Math.cos(solved.calf)
    const reach = femur * Math.sin(solved.thigh) + shin * Math.sin(solved.calf)
    assert.ok(Math.hypot(down - hip + ankle, reach - forward) < 0.015)
  }
})

test('campus promenades stay clear of mapped buildings and custom landmarks', () => {
  const rings = footprints
    .filter(([, p]) => Math.abs(p[0][0] - 47.6205) < 0.004 && Math.abs(p[0][1] + 122.3493) < 0.007)
    .map(([, ring]) => ring.map(([lat, lon]) => grid(lat, lon)))
  const walks = campusWalks()
  assert.equal(walks.length, 15)
  for (const path of walks) {
    for (let s = 0; s < path.length; s += 0.85)
      for (const side of [-0.7, 0, 0.7]) {
        const p = path.frame(s, side)
        assert.equal(landmarkFootprint(p.x, p.z), false, path.name)
        assert.equal(
          rings.some((r) => inside(r, p)),
          false,
          path.name,
        )
      }
  }
})
