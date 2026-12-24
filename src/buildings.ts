import * as T from 'three'
import footprints from '../data/buildings.json' with { type: 'json' }
import { grid, terrainHeight, land, random, sites, inside, type Block } from './world.ts'
import { facade, roofMaterial } from './facades'

type Point = { x: number; z: number }
export type Building = Block & {
  base: number
  wall: T.Material
  roof: T.Material
  ring: Point[]
  hp: number
  paint: (hp: number) => void
}

// Narrow-phase ray test after the broad bounding-box pass. Check each wall and roof.
export function intersection(b: Building, ray: T.Ray, out: T.Vector3) {
  const { origin: o, direction: d } = ray
  let limit = Infinity
  if (d.y < 0) {
    const t = (b.base + b.h - o.y) / d.y
    if (t >= 0 && inside(b.ring, ray.at(t, out))) limit = t
  }
  for (let i = 0; i < b.ring.length; i++) {
    const a = b.ring[i],
      q = b.ring[(i + 1) % b.ring.length]
    const dx = q.x - a.x,
      dz = q.z - a.z
    const det = d.x * dz - d.z * dx
    if (Math.abs(det) < 1e-8) continue
    const x = a.x - o.x,
      z = a.z - o.z
    const t = (x * dz - z * dx) / det,
      u = (x * d.z - z * d.x) / det
    if (t < 0 || t >= limit || u < 0 || u > 1) continue
    const y = o.y + t * d.y
    if (y >= b.base - 5 && y <= b.base + b.h) limit = t
  }
  if (!Number.isFinite(limit)) return false
  ray.at(limit, out)
  return true
}

class Batch {
  positions: number[] = []
  uv: number[] = []
  faces: number[][] = [[], [], [], [], []]
  geometry = new T.BufferGeometry()
  add(ring: Point[], h: number, style: number, base: number) {
    const begin = this.positions.length / 3
    const top = base + h
    const bottom = Math.min(base, ...ring.map((p) => terrainHeight(p.x, p.z))) - 2
    const points = ring.map((p) => new T.Vector2(p.x, p.z))
    if (!T.ShapeUtils.isClockWise(points)) points.reverse()
    for (const pt of points) {
      this.positions.push(pt.x, top, pt.y)
      this.uv.push(pt.x, pt.y)
    }
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(points, [])) {
      this.faces[4].push(begin + a, begin + c, begin + b)
    }
    for (let i = 0; i < points.length; i++) {
      const a = points[i],
        b = points[(i + 1) % points.length],
        j = this.positions.length / 3
      const w = a.distanceTo(b)
      this.positions.push(a.x, bottom, a.y, b.x, bottom, b.y, b.x, top, b.y, a.x, top, a.y)
      this.uv.push(0, bottom - base, w, bottom - base, w, h, 0, h)
      this.faces[style].push(j, j + 1, j + 2, j, j + 2, j + 3)
    }
    const end = this.positions.length / 3
    return (hp: number) => {
      const pos = this.geometry.getAttribute('position')
      for (let i = begin; i < end; i++) pos.setY(i, hp ? this.positions[i * 3 + 1] : -300)
      pos.needsUpdate = true
      const col = this.geometry.getAttribute('color')
      for (let i = begin; i < end; i++) col.setXYZ(i, hp / 3, hp / 3, hp / 3)
      col.needsUpdate = true
    }
  }
  mesh(materials: T.Material[]) {
    const g = this.geometry
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute(
      'color',
      new T.BufferAttribute(new Float32Array(this.positions.length).fill(1), 3),
    )
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    let start = 0
    this.faces.forEach((f, i) => {
      if (f.length) g.addGroup(start, f.length, i)
      start += f.length
    })
    g.setIndex(this.faces.flat())
    g.computeVertexNormals()
    this.faces = []
    this.uv = []
    const m = new T.Mesh(g, materials)
    m.castShadow = m.receiveShadow = true
    m.userData.district = true
    g.computeBoundingSphere()
    return m
  }
}
export function skyline(scene: T.Scene, local?: import('./local').Outlines) {
  const materials = [0, 1, 2, 3].map(facade).concat(roofMaterial())
  for (const m of materials) m.vertexColors = true
  const batches = new Map<string, Batch>()
  const buildings: Building[] = [],
    rand = random(207)
  for (const [height, polygon] of (local ?? footprints) as [number, number[][]][]) {
    const ring = polygon.map(([lat, lon]) => grid(lat, lon))
    const xs = ring.map((p) => p.x),
      zs = ring.map((p) => p.z)
    const w = Math.max(...xs) - Math.min(...xs),
      d = Math.max(...zs) - Math.min(...zs)
    const x = Math.min(...xs) + w / 2,
      z = Math.min(...zs) + d / 2
    if (!land(x, z) || Math.hypot(x, z) < 25 || Math.hypot(x - sites[4].x, z - sites[4].z) < 64)
      continue
    const h = height || ((w * d > 900 ? 3 : 1) + Math.floor(rand() * 3)) * 3.5
    const style = h > 62 ? (rand() < 0.7 ? 0 : 2) : rand() < 0.42 ? 3 : rand() < 0.6 ? 1 : 2
    const key = [Math.floor(x / 740), Math.floor(z / 740)].join()
    if (!batches.has(key)) batches.set(key, new Batch())
    const base = terrainHeight(x, z)
    const paint = batches.get(key)!.add(ring, h, style, base)
    buildings.push({
      x,
      z,
      w,
      h,
      d,
      base,
      wall: materials[style],
      roof: materials[4],
      ring,
      hp: 3,
      paint,
    })
  }
  for (const batch of batches.values()) scene.add(batch.mesh(materials))
  return buildings
}
