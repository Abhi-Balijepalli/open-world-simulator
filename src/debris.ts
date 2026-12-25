import { failureZone } from './fracture.ts'
import { inside, random, terrainHeight, type Point } from './world.ts'
import type { Strike } from './structure.ts'
import type { emitter, Material, Particle } from './particles.ts'

type Vector = Point & { y: number }
type Shell = { ring: Point[]; base: number; h: number }

// Sample a disc in the actual struck wall (or the roof), then launch out of
// the opening. Shaping precedes the emitter's kinetic energy limit.
export function debris(emit: ReturnType<typeof emitter>['emit']) {
  const rand = random(917)
  function breach(source: number, hit: Strike, radius: number, n: Vector, b?: Shell) {
    const width = Math.hypot(n.x, n.z)
    const tx = width > 1e-6 ? n.z / width : 1,
      tz = width > 1e-6 ? -n.x / width : 0
    // Limit the ejection fan to the struck segment. A corner hit on a
    // narrow frontage should not create glass in a neighbouring building.
    let lo = -radius,
      hi = radius,
      best = Infinity,
      recess = 0
    if (b && width > 0.1)
      for (let i = 0; i < b.ring.length; i++) {
        const a = b.ring[i],
          c = b.ring[(i + 1) % b.ring.length]
        const dx = c.x - a.x,
          dz = c.z - a.z
        if (Math.abs(dx * tx + dz * tz) < 0.97 * Math.hypot(dx, dz)) continue
        const u = (a.x - hit.x) * tx + (a.z - hit.z) * tz
        const v = (c.x - hit.x) * tx + (c.z - hit.z) * tz
        const offset = (a.x - hit.x) * n.x + (a.z - hit.z) * n.z
        const distance = Math.abs(offset)
        if (distance >= best || u * v > 0.001) continue
        lo = Math.max(-radius, Math.min(u, v))
        hi = Math.min(radius, Math.max(u, v))
        best = distance
        // Later shots can reach the dark core behind an earlier opening.
        // Carry the visible fragments out to that opening before release.
        recess = offset > 0 && offset <= 7.25 ? offset : 0
      }
    function launch(q: Particle) {
      const a = rand() * Math.PI * 2
      const r = Math.sqrt(rand()) * radius
      const u = lo + (hi - lo) * (0.5 + (0.5 * Math.cos(a) * r) / radius),
        v = Math.sin(a) * r
      const dx = u * tx + v * tz * n.y,
        dy = v * width,
        dz = u * tz - v * tx * n.y
      q.x += dx + n.x * (0.32 + recess)
      q.y += dy + n.y * 0.32
      q.z += dz + n.z * (0.32 + recess)
      if (b && width < 0.1) {
        for (let j = 0; j < 6 && !inside(b.ring, q); j++) {
          q.x = (q.x + hit.x) * 0.5
          q.z = (q.z + hit.z) * 0.5
        }
      }
      if (b && width > 0.1) {
        const top = b.base + b.h
        const grade = Math.min(top - 0.1, terrainHeight(q.x, q.z) + 0.2)
        if (q.y < grade || q.y > top) {
          const from = Math.max(grade, hit.y - radius)
          const to = Math.min(top, hit.y + radius)
          q.y = from + rand() * (to - from)
        }
      }
      const velocity = Math.hypot(q.vx, q.vz)
      const push = velocity * (0.55 + rand() * 0.55)
      q.vx = q.vx * 0.24 + n.x * push + (velocity * 0.81 * dx) / radius
      q.vy = q.vy * 0.43 + n.y * push + (velocity * 0.81 * dy) / radius
      q.vz = q.vz * 0.24 + n.z * push + (velocity * 0.81 * dz) / radius
    }
    const count = Math.ceil(Math.min(10, radius) * 10)
    const burst = (kind: Material, amount: number, power: number, share: number) =>
      emit(
        kind,
        hit.x,
        hit.y,
        hit.z,
        Math.ceil(count * amount),
        power,
        hit.joules * share,
        source,
        launch,
      )
    // The other 58% goes into the fracture, deformation and heat.
    burst('glass', 1.75, 34, 0.09)
    burst('concrete', 0.84, 30, 0.17)
    burst('panel', 0.085, 25, 0.07)
    burst('steel', 0.14, 20, 0.07)
    burst('spark', 1.3, 46, 0.01)
    burst('dust', 0.45, 17, 0.005)
    burst('smoke', 0.18, 10, 0.005)
  }

  function collapse(
    source: number,
    b: Shell,
    height: number,
    age: number,
    settled: boolean,
    hits: readonly Strike[] = [],
  ) {
    const { ring } = b
    let area = 0,
      perimeter = 0
    const ends = ring.map((p, i) => {
      const next = ring[(i + 1) % ring.length]
      area += p.x * next.z - next.x * p.z
      return (perimeter += Math.hypot(next.x - p.x, next.z - p.z))
    })
    if (!perimeter) return
    const zone = failureZone(b, hits)
    const { low, high } = zone.interval(height)
    // The top edge of the compacted band is the seam where whole
    // storeys meet the wreckage. The first jets of dust originate there,
    // reaching street level only when the damage propagates to grade.
    const seam = b.base + high - (b.h - height)
    let origin = 0,
      best = Infinity
    if (zone.point)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i],
          c = ring[(i + 1) % ring.length],
          len = ends[i] - (ends[i - 1] ?? 0)
        if (!len) continue
        const dx = (c.x - a.x) / len,
          dz = (c.z - a.z) / len
        const offset = Math.min(
          len,
          Math.max(0, (zone.point.x - a.x) * dx + (zone.point.z - a.z) * dz),
        )
        const dist = Math.hypot(a.x + offset * dx - zone.point.x, a.z + offset * dz - zone.point.z)
        if (dist < best) {
          best = dist
          origin = ends[i] - len + offset
        }
      }
    const count = settled ? 16 : 5
    const focused = zone.point && !settled ? 2 : 0
    const work = 0.5 * 3500 * (9.81 * age) ** 2
    for (let j = 0; j < count; j++) {
      // Stratified perimeter samples avoid bunching at short survey edges.
      const d =
        j < focused
          ? (origin + (rand() - 0.5) * Math.min(12, perimeter) + perimeter) % perimeter
          : ((j - focused + rand()) * perimeter) / (count - focused)
      const idx = ends.findIndex((end) => end > d)
      const p = ring[idx],
        next = ring[(idx + 1) % ring.length]
      const length = ends[idx] - (ends[idx - 1] ?? 0)
      const dx = (next.x - p.x) / length,
        dz = (next.z - p.z) / length
      const nx = Math.sign(area) * dz,
        nz = -Math.sign(area) * dx
      const x = next.x - dx * (ends[idx] - d) + nx * 0.38,
        z = next.z - dz * (ends[idx] - d) + nz * 0.38
      const grade = Math.max(b.base, terrainHeight(x, z))
      const floor = grade + Math.min(height, 0.11 * (b.h - height), 4.5) + 0.55
      const ceiling = b.base + height
      const band = Math.max(grade + 0.3, Math.min(ceiling - 0.18, seam))
      const edge = zone.point
        ? Math.max(grade + 0.32, band - rand() * 0.83)
        : Math.max(floor, ceiling - rand() * 2)
      const falling = zone.point ? Math.min(23, 9.81 * age) : 0
      const outward = (q: Particle) => {
        const speed = Math.hypot(q.vx, q.vz)
        const spread = (rand() - 0.5) * speed
        q.vx = nx * speed + dx * spread
        q.vz = nz * speed + dz * spread
        q.vy *= 0.53
        if (q.kind === 'dust') {
          q.y = (low > 1 && !settled ? band : grade) + 0.35 + rand() * 1.7
          q.vy = Math.abs(q.vy) * 0.7
        } else if (zone.point && !settled && q.kind !== 'smoke') {
          q.vy -= falling * (0.28 + 0.44 * rand())
          if (q.kind === 'panel') q.spin *= 0.53
          q.life = Math.max(q.life, Math.sqrt((2 * Math.max(0, q.y - grade)) / 9.81) + 0.57)
        }
      }
      const spray = (kind: Material, y: number, n: number, v: number, share: number) =>
        emit(kind, x, y, z, n, v, (work * share) / count, source, outward)
      spray('dust', floor, settled ? 5 : 3, settled ? 20 : 14, 0.025)
      spray('concrete', zone.point ? band : floor, 3, 17, 0.19)
      if (settled) spray('smoke', floor, 1, 9, 0.005)
      else {
        spray('glass', edge, 4, 14, 0.02)
        spray('panel', edge, 1, 11, 0.12)
        if (j < focused) spray('steel', edge, 1, 9, 0.055)
        if (j === 0) spray('smoke', edge, 2, 6, 0.005)
      }
    }
  }
  return { breach, collapse }
}
