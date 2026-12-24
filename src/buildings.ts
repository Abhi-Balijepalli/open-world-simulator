import type { RoofFixture } from './roofscape'
import { districtLighting } from './skylineLight'
import { wheelStation } from './waterfront'
import { plazaDetails, plazaDistrict } from './plaza'
import { belltownHeight, belltownDetails, belltownStyle } from './belltown'
import { towerStyle, towerHeight, towerDetails } from './towers'
import { details } from './envelope'
import * as T from 'three'
import { campusSites, landmarkFootprint } from './campus-sites'
import { footprints } from './footprints'
import { grid, terrainHeight, land, random, inside, type Block } from './world.ts'
import { facade, roofMaterial } from './facades'

type Point = { x: number; z: number }
export type Building = Block & {
  base: number
  wall: T.Material
  roof: T.Material
  ring: Point[]
  hp: number
  fixtures?: RoofFixture[]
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
  colors: number[] = []
  faces: number[][] = [[], [], [], [], [], [], []]
  geometry = new T.BufferGeometry()
  originalY!: Float32Array
  add(
    ring: Point[],
    h: number,
    style: number,
    base: number,
    x: number,
    z: number,
    fixtures: RoofFixture[],
  ) {
    const begin = this.positions.length / 3
    const seed = Math.floor(x * 253447 + z * 12413)
    const rand = random(seed)
    const top = base + h
    const roof = 0.52 + rand() * 1.07
    const tone = 0.48 + rand() * 0.78
    const wall =
      style === 0
        ? [tone * (0.49 + rand() * 0.44), tone * (0.72 + rand() * 0.32), tone]
        : [tone * 1.01, tone * (0.85 + rand() * 0.21), tone * (0.71 + rand() * 0.5)]
    const bottom = Math.min(base, ...ring.map((p) => terrainHeight(p.x, p.z))) - 2
    if (
      !plazaDetails(this, ring, x, z, base, h, bottom) &&
      !belltownDetails(this, ring, x, z, base, h, bottom) &&
      !towerDetails(this, ring, x, z, base, h, bottom)
    ) {
      const points = ring.map((p) => new T.Vector2(p.x, p.z))
      if (!T.ShapeUtils.isClockWise(points)) points.reverse()
      for (const pt of points) {
        this.positions.push(pt.x, top, pt.y)
        this.uv.push(pt.x, pt.y)
        this.colors.push(roof, roof, roof * 1.045)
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
        for (const shade of [0.56, 0.56, 1, 1])
          this.colors.push(wall[0] * shade, wall[1] * shade, wall[2] * shade)
        this.faces[style].push(j, j + 1, j + 2, j, j + 2, j + 3)
      }
      details(this, ring, x, z, base, h, style, seed, begin, fixtures)
    }
    const end = this.positions.length / 3
    return (hp: number) => {
      const pos = this.geometry.getAttribute('position')
      for (let i = begin; i < end; i++) pos.setY(i, hp ? this.originalY[i] : -300)
      pos.needsUpdate = true
    }
  }
  mesh(materials: T.Material[]) {
    const g = this.geometry
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    let start = 0
    this.faces.forEach((f, i) => {
      if (f.length) g.addGroup(start, f.length, i)
      start += f.length
    })
    g.setIndex(this.faces.flat())
    g.computeVertexNormals()
    // A repaired facade only needs its original heights. Release the JS
    // staging arrays once the indexed typed buffers are ready for upload.
    const positions = g.getAttribute('position')
    this.originalY = new Float32Array(positions.count)
    for (let i = 0; i < positions.count; i++) this.originalY[i] = positions.getY(i)
    this.positions = []
    this.colors = []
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
  const materials: T.Material[] = [
    ...[0, 1, 2, 3].map(facade),
    roofMaterial(),
    new T.MeshStandardMaterial({
      flatShading: true,
      vertexColors: true,
      metalness: 0.26,
      roughness: 0.52,
    }),
    new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  ]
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
    if (
      !land(x, z) ||
      wheelStation(x, z, w, d, height) ||
      landmarkFootprint(x, z) ||
      (Math.abs(x) < 600 && Math.abs(z) < 600 && campusSites.some((s) => inside(ring, s)))
    )
      continue
    const h =
      belltownHeight(x, z, towerHeight(x, z, height, w, d), w, d) ||
      ((w * d > 900 ? 3 : 1) + Math.floor(rand() * 3)) * 3.5
    const draw = rand()
    const style =
      (plazaDistrict(x, z, h) ? 0 : undefined) ??
      belltownStyle(x, z, h) ??
      towerStyle(x, z, h) ??
      (h > 58
        ? draw < 0.82
          ? 0
          : 2
        : h > 22
          ? draw < 0.34
            ? 0
            : draw < 0.63
              ? 2
              : 1
          : draw < 0.21
            ? 3
            : draw < 0.58
              ? 1
              : 2)
    const key = [Math.floor(x / 740), Math.floor(z / 740)].join()
    if (!batches.has(key)) batches.set(key, new Batch())
    const base = terrainHeight(x, z)
    const fixtures: RoofFixture[] = []
    const paint = batches.get(key)!.add(ring, h, style, base, x, z, fixtures)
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
      fixtures: fixtures.length ? fixtures : undefined,
      paint,
    })
  }
  districtLighting(materials, buildings)
  for (const batch of batches.values()) scene.add(batch.mesh(materials))
  return buildings
}
