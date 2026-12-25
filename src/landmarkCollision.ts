import * as T from 'three'
import { radius } from './structure.ts'
import { sole, type Player } from './world.ts'
import { submergedFaces } from './submerged.ts'

type Point = { x: number; y: number; z: number }
const cell = (v: number) => Math.floor(v / 8)
const key = (x: number, y: number, z: number) => x + 4096 * (z + 4096 * y)
const skin = 0.0002

// One immutable spatial index for the rendered shells. Separate triangles
// preserve holes in the Needle frame and clearance under elevated guideways.
export function landmarkCollision(scene: T.Scene) {
  const meshes: T.Mesh[] = []
  let count = 0
  scene.updateMatrixWorld(true)
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh) || !o.userData.campusSolid) return
    meshes.push(o)
    count += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
  })
  const data = new Float32Array(count * 9),
    seen = new Uint32Array(count)
  const names: string[] = []
  const cells = new Map<number, number[]>()
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  let serial = 0
  for (const mesh of meshes) {
    const {
      index,
      attributes: { position },
    } = mesh.geometry
    const vertices = index?.count ?? position.count
    const vertex = (p: T.Vector3, i: number) =>
      p.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld)
    for (let i = 0; i < vertices; i += 3) {
      const n = names.push(mesh.parent?.name || mesh.name || 'Landmark') - 1
      vertex(a, i).toArray(data, n * 9)
      vertex(b, i + 1).toArray(data, n * 9 + 3)
      vertex(c, i + 2).toArray(data, n * 9 + 6)
      // Quantization can move a value onto the next 8 m boundary.
      a.fromArray(data, n * 9)
      b.fromArray(data, n * 9 + 3)
      c.fromArray(data, n * 9 + 6)
      const x1 = cell(Math.max(a.x, b.x, c.x)),
        y1 = cell(Math.max(a.y, b.y, c.y)),
        z1 = cell(Math.max(a.z, b.z, c.z))
      const y0 = cell(Math.min(a.y, b.y, c.y)),
        z0 = cell(Math.min(a.z, b.z, c.z))
      for (let x = cell(Math.min(a.x, b.x, c.x)); x <= x1; x++)
        for (let y = y0; y <= y1; y++)
          for (let z = z0; z <= z1; z++) {
            const id = key(x, y, z)
            if (!cells.has(id)) cells.set(id, [])
            cells.get(id)!.push(n)
          }
    }
  }

  // Subdivide long scan rays only for bin traversal. Test each primitive
  // exactly once against the full motion, including its start and endpoint.
  function visit(from: Point, to: Point, r: number, h: number, fn: (id: number) => void) {
    if (++serial === 4294967296) {
      serial = 1
      seen.fill(0)
    }
    const steps = Math.max(
      1,
      Math.ceil(
        Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y), Math.abs(to.z - from.z)) / 8,
      ),
    )
    let x0 = from.x,
      y0 = from.y,
      z0 = from.z
    for (let i = 1; i <= steps; i++) {
      const t = i / steps
      const x1 = from.x + (to.x - from.x) * t,
        y1 = from.y + (to.y - from.y) * t,
        z1 = from.z + (to.z - from.z) * t
      const ex = cell(Math.max(x0, x1) + r),
        ey = cell(Math.max(y0, y1) + h),
        ez = cell(Math.max(z0, z1) + r)
      for (let x = cell(Math.min(x0, x1) - r); x <= ex; x++)
        for (let y = cell(Math.min(y0, y1) - h); y <= ey; y++)
          for (let z = cell(Math.min(z0, z1) - r); z <= ez; z++) {
            const ids = cells.get(key(x, y, z))
            if (!ids) continue
            for (const id of ids) {
              if (seen[id] === serial) continue
              seen[id] = serial
              a.fromArray(data, id * 9)
              b.fromArray(data, id * 9 + 3)
              c.fromArray(data, id * 9 + 6)
              fn(id)
            }
          }
      x0 = x1
      y0 = y1
      z0 = z1
    }
  }

  const ab = new T.Vector3(),
    ac = new T.Vector3(),
    bc = new T.Vector3(),
    face = new T.Vector3()
  // Continuous separating axes for an upright pilot box and a two-sided
  // triangle. A time interval survives only if projections overlap on the
  // three box axes, face normal and all nine edge cross products.
  function sweep(from: Point, to: Point, r = radius, h = sole) {
    const dx = to.x - from.x,
      dy = to.y - from.y,
      dz = to.z - from.z
    const hit = { t: 1, nx: 0, ny: 0, nz: 0, name: '' }
    let first = 0,
      last = 1,
      nx = 0,
      ny = 0,
      nz = 0
    function overlap(x: number, y: number, z: number) {
      const len = x * x + y * y + z * z
      if (len < 1e-16) return true
      const speed = dx * x + dy * y + dz * z
      const extent = r * (Math.abs(x) + Math.abs(z)) + h * Math.abs(y)
      const offset = from.x * x + from.y * y + from.z * z
      const u = a.x * x + a.y * y + a.z * z,
        v = b.x * x + b.y * y + b.z * z,
        w = c.x * x + c.y * y + c.z * z
      const lo = Math.min(u, v, w) - offset - extent,
        hi = Math.max(u, v, w) - offset + extent
      if (Math.abs(speed) < 1e-11) return lo < 0 && hi > 0
      const entering = (speed > 0 ? lo : hi) / speed
      last = Math.min(last, (speed > 0 ? hi : lo) / speed)
      if (entering > first) {
        first = entering
        const factor = (speed > 0 ? -1 : 1) / Math.sqrt(len)
        nx = x * factor
        ny = y * factor
        nz = z * factor
      }
      return first <= last
    }
    function edge(e: T.Vector3) {
      return overlap(0, e.z, -e.y) && overlap(-e.z, 0, e.x) && overlap(e.y, -e.x, 0)
    }
    visit(from, to, r, h, (id) => {
      first = -Infinity
      last = hit.t
      if (!overlap(0, 1, 0) || !overlap(1, 0, 0) || !overlap(0, 0, 1)) return
      ab.subVectors(b, a)
      ac.subVectors(c, a)
      bc.subVectors(c, b)
      face.crossVectors(ab, ac)
      if (
        face.lengthSq() < 1e-16 ||
        !overlap(face.x, face.y, face.z) ||
        !edge(ab) ||
        !edge(ac) ||
        !edge(bc)
      )
        return
      // Starting inside a mesh must permit exit. An exact touch blocks
      // approach, never travel away from the surface.
      if (first < -1e-7 || last < 0) return
      hit.t = Math.max(0, first)
      hit.nx = nx
      hit.ny = ny
      hit.nz = nz
      hit.name = names[id]
    })
    return hit
  }

  const start = new T.Vector3(),
    end = new T.Vector3(),
    point = new T.Vector3()
  function collide(
    p: Player,
    previous: T.Vector3,
    buildings?: (from: Point, to: Point) => { t: number },
  ) {
    start.copy(previous)
    let notice: string | undefined
    for (let step = 0; step < 3; step++) {
      const hit = sweep(start, p)
      const { t, name } = hit
      let { nx, ny, nz } = hit
      // Query buildings for priority only on an actual landmark strike.
      if (!name || (!step && buildings && t > buildings(previous, p).t)) break
      // A steep pane can deflect flight, but walking into it on a level
      // floor must not convert forward thrust into an uncommanded takeoff.
      if (ny > 0 && ny <= 0.68 && p.vy === 0) {
        end.set(start.x, start.y - 0.06, start.z)
        if (p.grounded || sweep(start, end).ny > 0.68) {
          const horizontal = Math.hypot(nx, nz)
          nx /= horizontal
          nz /= horizontal
          ny = 0
        }
      }
      const speed = Math.min(0, p.vx * nx + p.vy * ny + p.vz * nz)
      if (speed < -30) notice = name + ' • Impact'
      start.lerp(end.set(p.x, p.y, p.z), t)
      const remainder = (p.x - start.x) * nx + (p.y - start.y) * ny + (p.z - start.z) * nz
      start.x += nx * skin
      start.y += ny * skin
      start.z += nz * skin
      if (ny > 0.68 && p.vy <= 0) {
        p.y += (skin - remainder) / ny
        p.vy = 0
        p.grounded = p.y >= 0
      } else {
        p.x += (skin - remainder) * nx
        p.y += (skin - remainder) * ny
        p.z += (skin - remainder) * nz
        p.vx -= speed * nx
        p.vy -= speed * ny
        p.vz -= speed * nz
      }
      if (step === 2) {
        p.x = start.x
        p.y = start.y
        p.z = start.z
      }
      p.speed = Math.hypot(p.vx, p.vy, p.vz)
    }
    // move() only knows bare-earth support. Follow the contact surface
    // across small downhill changes and let positive thrust release it.
    if (p.y >= 0 && p.vy <= 0 && !p.grounded) {
      end.set(p.x, p.y - 0.06, p.z)
      const support = sweep(p, end)
      if (support.ny > 0.68) {
        p.y -= 0.06 * support.t - skin / support.ny
        p.vy = 0
        p.grounded = p.y >= 0
        p.speed = Math.hypot(p.vx, p.vz)
      }
    }
    return notice
  }

  function scan(ray: T.Ray, max: number) {
    let distance = max,
      name = ''
    visit(ray.origin, ray.at(max, end), 0, 0, (id) => {
      if (!ray.intersectTriangle(a, b, c, false, point)) return
      const d = point.distanceTo(ray.origin)
      if (d < distance) {
        distance = d
        name = names[id]
      }
    })
    return name ? { name, distance } : undefined
  }
  return { sweep, collide, scan, submerged: () => submergedFaces(data) }
}
