// Run against a fully initialized dev scene, including the filtered outlines
// and the actual collision surfaces used by the game. No framebuffer access.
import { streets } from '../src/streets.ts'
import { districtRoads } from '../src/urbanNetwork.ts'
import { roadbeds } from '../src/distantStreets.ts'
import { occupiedLots, blocks } from '../src/curbFixtures.ts'
import { inside, land, terrainHeight } from '../src/world.ts'
import { margin, survey } from '../src/flightArea.ts'
import { pavementKind, pavementHeight } from '../src/urbanSurface.ts'
import { pedestrianCoverage } from '../src/urbanTraffic.ts'

import passages from '../data/passages.json'
import { collisionGrid, footHeight, radius } from '../src/structure.ts'
import { Vector3 } from 'three'

// At stacked footprints the lowest ceiling must win. A ray and the pilot
// can graze different lips at entry, so use their respective radii.
function checkPassages(buildings, physics, faults) {
  const spans = buildings.filter((b) => b.passage)
  const sweep = collisionGrid(buildings)
  const counts = { spans: spans.length, transits: 0, ceilings: 0, minClearance: Infinity }
  const ceiling = (q, r) => {
    let height = Infinity
    for (const b of spans) if (blocks(q, b, r)) height = Math.min(height, b.passage.underside)
    return height
  }
  for (const record of passages) {
    if (!record.probes.length) continue
    let prev
    for (const [x, z] of record.probes) {
      const q = new Vector3(x, pavementHeight(x, z) + footHeight, z)
      const y = ceiling(q, radius)
      const target = new Vector3(x, y + 5, z)
      const hit = sweep(q, target)
      counts.ceilings++
      counts.minClearance = Math.min(counts.minClearance, y - q.y - footHeight)
      if (
        !Number.isFinite(y) ||
        hit.ny !== -1 ||
        Math.abs((target.y - q.y) * hit.t + q.y + footHeight - y) > 0.002
      )
        faults.push({ issue: 'Pilot ceiling', x, z })
      if (Math.abs(physics.cameraDistance(q, target) + q.y + 0.17 - ceiling(q, 0.17)) > 0.002)
        faults.push({ issue: 'Camera ceiling', x, z })
      if (prev && Math.hypot(x - prev.x, z - prev.z) <= 3.1) {
        counts.transits++
        if (
          sweep(prev, q).index >= 0 ||
          physics.cameraDistance(prev, q) + 0.001 < prev.distanceTo(q)
        )
          faults.push({ issue: 'Passage obstruction', x, z })
      }
      prev = q
    }
  }
  counts.minClearance = Number(counts.minClearance.toFixed(3))
  return counts
}

export function surveyCity({ buildings, scene, visits, physics }) {
  const records = [],
    problems = [],
    faults = []
  const mapped = new Set(roadbeds.map((r) => r.points[0]))
  const campus = new Set(districtRoads().map((r) => r.pieces[0].a))
  const lots = occupiedLots(buildings, 1)
  const rounded = (n) => Math.round(n * 100) / 100
  const where = (p) => ({ x: rounded(p.x), z: rounded(p.z) })
  const totals = {
    buildings: buildings.length,
    vertices: 0,
    frontages: 0,
    panes: 0,
    houses: 0,
    streets: streets.length,
    terrain: 0,
    campus: 0,
    excluded: 0,
    centers: 0,
    km: 0,
    covered: 0,
    destinations: 0,
    offshore: 0,
    outer: 0,
  }
  for (const [id, b] of buildings.entries()) {
    const { ring, base, x, z, h, w, d, windows } = b
    totals.vertices += ring.length
    if (windows?.length) {
      totals.frontages++
      totals.panes += windows.length
      if (windows.some((q) => q.house)) totals.houses++
    }
    let area = 0,
      clearance = Infinity
    for (const [i, a] of ring.entries()) {
      const next = ring[(i + 1) % ring.length]
      area += a.x * next.z - a.z * next.x
      clearance = Math.min(clearance, base + h - terrainHeight(a.x, a.z))
    }
    if (
      ![base, x, z, h, w, d, area, clearance].every(Number.isFinite) ||
      Math.min(h, w, d) <= 0 ||
      ring.length < 3 ||
      Math.abs(area) < 0.01
    ) {
      faults.push({ building: id, issue: 'Invalid outline', ...where(b) })
    } else if (clearance < 0 && margin(b).distance > 0)
      problems.push({
        building: id,
        issue: 'Uphill roof edge',
        ...where(b),
        clearance: rounded(clearance),
      })
  }

  const plan = scene.userData.curbFixtures
  const fixtureCounts = {}
  const assets = new Map()
  for (const [key, list] of Object.entries(plan)) {
    fixtureCounts[key] = list.length
    for (const item of list) {
      const source = roadbeds[item.road].points[0]
      const count = assets.get(source) ?? {}
      count[key] = (count[key] ?? 0) + 1
      assets.set(source, count)
      if (
        !land(item.x, item.z) ||
        lots(item).some((b) => blocks(item, b)) ||
        ![item.x, item.z, item.dx, item.dz].every(Number.isFinite)
      )
        faults.push({ issue: 'Fixture clearance', key, ...where(item) })
    }
  }
  for (const [id, r] of streets.entries()) {
    const { points, name, width } = r
    const mode = mapped.has(points[0]) ? 'terrain' : campus.has(points[0]) ? 'campus' : 'excluded'
    totals[mode]++
    let length = 0,
      checks = 0
    const flagged = new Set()
    const note = (issue, p, detail = {}) => {
      if (flagged.has(issue)) return
      flagged.add(issue)
      problems.push({ section: id, name, issue, ...where(p), ...detail })
    }
    if (
      !name ||
      !Number.isFinite(width) ||
      width <= 0 ||
      points.length < 2 ||
      points.some((p) => !Number.isFinite(p.x + p.z))
    )
      faults.push({ section: id, name, issue: 'Invalid street record' })
    for (let j = 1; j < points.length; j++) {
      const a = points[j - 1],
        b = points[j]
      const dx = b.x - a.x,
        dz = b.z - a.z,
        d = Math.hypot(dx, dz)
      length += d
      if (!d || mode === 'excluded') continue
      const steps = Math.ceil(d / 1.5)
      for (let i = 0; i < steps; i++) {
        const u = (i + 0.5) / steps
        const p = { x: a.x + u * dx, z: a.z + u * dz }
        if (margin(p).distance < 0) {
          totals.outer++
          continue
        }
        if (!land(p.x, p.z)) {
          totals.offshore++
          continue
        }
        checks++
        const kind = pavementKind(p.x, p.z)
        if (!Number.isFinite(pavementHeight(p.x, p.z)))
          faults.push({ section: id, issue: 'Invalid surface', ...where(p) })
        if (kind !== 'asphalt') note('Surface transition', p, { kind })
        for (const lot of lots(p)) {
          if (!inside(lot.ring, p)) continue
          const passage = lot.passage
          if (
            passage &&
            !passage.supports.some((r) => inside(r, p)) &&
            passage.underside - pavementHeight(p.x, p.z) > 4.5
          )
            totals.covered++
          else note('Centerline overlap', p, { building: buildings.indexOf(lot) })
        }
      }
    }
    totals.centers += checks
    if (mode !== 'excluded') totals.km += length / 1000
    const destination = visits.section(id)
    if (destination) totals.destinations++
    records.push({
      visit: !!destination,
      path: points.map((p) => {
        const { east, south } = survey(p)
        return [Math.round(east), Math.round(south)]
      }),
      id,
      name,
      mode,
      width: rounded(width),
      length: rounded(length),
      checks,
      ...assets.get(points[0]),
      review: [...flagged],
    })
  }
  totals.km = rounded(totals.km)
  return {
    totals,
    underpasses: checkPassages(buildings, physics, faults),
    fixtureCounts,
    walks: pedestrianCoverage(),
    faults,
    problems,
    records,
  }
}
