import type { Outlines } from './local.ts'

type Ring = number[][]

function bounds([height, ring]: Outlines[number]) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const [y, x] of ring) {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  return { minX, minY, maxX, maxY, ring, height }
}
type Footprint = ReturnType<typeof bounds>

// Intersect the interiors, not just bounding boxes. Integrate east-west spans at
// evenly spaced latitudes. Both areas use the same local degree-to-meter scale,
// so it cancels in the coverage fractions. Handles concave and reversed rings.
function spans(ring: Ring, y: number, hits: number[]) {
  hits.length = 0
  let a = ring[ring.length - 1]
  for (const b of ring) {
    if (a[0] > y !== b[0] > y) hits.push(a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]))
    a = b
  }
  hits.sort((a, b) => a - b)
  let width = 0
  for (let i = 0; i < hits.length; i += 2) width += hits[i + 1] - hits[i]
  return width
}

function coverage(local: Footprint, source: Footprint, samples = 64) {
  const south = Math.min(local.minY, source.minY)
  const step = (Math.max(local.maxY, source.maxY) - south) / samples
  const a: number[] = [],
    b: number[] = []
  let left = 0,
    right = 0,
    shared = 0
  for (let k = 0; k < samples; k++) {
    const y = south + (k + 0.5) * step
    left += spans(local.ring, y, a)
    right += spans(source.ring, y, b)
    for (let i = 0, j = 0; i < a.length && j < b.length;) {
      shared += Math.max(0, Math.min(a[i + 1], b[j + 1]) - Math.max(a[i], b[j]))
      if (a[i + 1] <= b[j + 1]) i += 2
      else j += 2
    }
  }
  const aShare = shared / (left || 1),
    bShare = shared / (right || 1)
  // A few samples near a long horizontal edge can tip a borderline match.
  // Spend the extra work only on candidates near an acceptance threshold.
  if (
    samples === 64 &&
    (Math.abs(Math.min(aShare, bShare) - 0.75) < 0.02 ||
      (source.height >= 35 && (Math.abs(bShare - 0.93) < 0.02 || Math.abs(aShare - 0.04) < 0.01)))
  )
    return coverage(local, source, 512)
  return { local: aShare, source: bShare }
}

function cells(box: Footprint, visit: (key: number) => void) {
  // A millidegree here is about 75 x 111 m. Keys only cover central Seattle.
  for (let x = Math.floor(box.minX * 1000); x <= Math.floor(box.maxX * 1000); x++)
    for (let y = Math.floor(box.minY * 1000); y <= Math.floor(box.maxY * 1000); y++)
      visit(x * 1000 + y)
}

export function matchHeights(imported: Outlines, known: Outlines) {
  const index = new Map<number, Footprint[]>()
  for (const row of known) {
    if (!row[0]) continue
    const box = bounds(row)
    cells(box, (key) => {
      if (!index.has(key)) index.set(key, [])
      index.get(key)!.push(box)
    })
  }
  let matched = 0
  const parts = new Set<Footprint>()
  const buildings: Outlines = imported.map(([height, ring]) => {
    if (height) return [height, ring]
    const box = bounds([height, ring])
    const candidates = new Set<Footprint>()
    cells(box, (key) => {
      for (const other of index.get(key) ?? []) candidates.add(other)
    })
    let best = 0
    const contained: Footprint[] = []
    for (const other of candidates) {
      if (
        box.maxX <= other.minX ||
        box.minX >= other.maxX ||
        box.maxY <= other.minY ||
        box.minY >= other.maxY
      )
        continue
      const overlap = coverage(box, other)
      const score = Math.min(overlap.local, overlap.source)
      if (score >= 0.75 && score > best) {
        best = score
        height = other.height
      } else if (
        other.height >= 35 &&
        overlap.source >= 0.93 &&
        overlap.local >= 0.04 &&
        overlap.local < 0.75
      ) {
        contained.push(other)
      }
    }
    if (height) matched++
    // Tall towers are often smaller than the connected street-level podium.
    // Retain their actual outlines rather than extruding an entire city block.
    for (const part of contained) if (part.height > height) parts.add(part)
    return [height, ring]
  })
  for (const part of parts) buildings.push([part.height, part.ring])
  return { buildings, matched, parts: parts.size }
}
