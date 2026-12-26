import * as T from 'three'
import { beltCourse, pilaster, windowBay, windowGuard } from './bayGeometry.ts'
import { bayCounts, floorPitch, wallRun } from './wallLayout.ts'

// Stream only the trim close enough for parallax to read. The original
// facade remains the glazing plane at every distance. The same four
// district vertices supply the wall's position, height, UVs and tint.
// No duplicate footprints or per-window scene nodes.
type Source = {
  bounds: T.Sphere
  positions: T.TypedArray
  uv: T.TypedArray
  color: T.TypedArray
  runs: Uint32Array
}
type Run = { source: Source; id: number; distance: number }

function instances(name: string, geo: T.BufferGeometry, material: T.Material, capacity: number) {
  const mesh = new T.InstancedMesh(geo, material, capacity)
  mesh.name = name
  mesh.userData.relief = true
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  mesh.receiveShadow = true
  // Instances move with the eye. The first set's bounds would cull
  // everything after a long flight or a jump to another district.
  mesh.frustumCulled = false
  mesh.count = 0
  mesh.visible = false
  return mesh
}

function place(
  mesh: T.InstancedMesh,
  x: number,
  y: number,
  z: number,
  ux: number,
  uz: number,
  width: number,
  height: number,
  depth: number,
  red: number,
  green: number,
  blue: number,
) {
  if (mesh.count === mesh.instanceMatrix.count) return
  const k = mesh.count++
  const m = mesh.instanceMatrix.array
  const i = k * 16
  // The atlas is in metres. Scale along the wall and up to the eave
  // independently, then push the profile out along the face normal.
  m[i] = ux * width
  m[i + 2] = uz * width
  m[i + 5] = height
  m[i + 8] = -uz * depth
  m[i + 10] = ux * depth
  m[i + 12] = x
  m[i + 13] = y
  m[i + 14] = z
  mesh.instanceColor!.setXYZ(k, red, green, blue)
}

function upload(mesh: T.InstancedMesh) {
  mesh.visible = mesh.count > 0
  if (!mesh.visible) return
  for (const attr of [mesh.instanceMatrix, mesh.instanceColor!]) {
    attr.clearUpdateRanges()
    attr.addUpdateRange(0, mesh.count * attr.itemSize)
    attr.needsUpdate = true
  }
}

export function facadeRelief(scene: T.Scene, districts: T.Mesh[], camera: T.PerspectiveCamera) {
  const sources: Source[] = []
  for (const mesh of districts) {
    const runs: Uint32Array | undefined = mesh.userData.wallRuns
    if (!runs?.length) continue
    const g = mesh.geometry
    sources.push({
      bounds: g.boundingSphere!,
      positions: g.getAttribute('position').array,
      uv: g.getAttribute('uv').array,
      color: g.getAttribute('color').array,
      runs,
    })
  }
  const materials = districts[0]?.material
  if (!sources.length || !Array.isArray(materials)) return () => {}
  const relief = [0, 1, 2, 3, 2].map((style, index) =>
    instances('Window bays ' + index, windowBay(style, index === 4), materials[5], 2304),
  )
  const spines = instances('Fluted pilasters', pilaster(), materials[5], 1280)
  const ledges = instances('Stepped courses', beltCourse(), materials[5], 1536)
  const guards = instances('Juliet railings', windowGuard(), materials[5], 512)
  const meshes = [...relief, spines, ledges, guards]
  scene.add(...meshes)
  const skyline = materials[0].userData.skyline?.map
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  const forward = new T.Vector3()
  const heading = new T.Vector3()
  const candidates: Run[] = []
  let revision = -1,
    lastRange = -1,
    lastCone = 0

  return (eye: T.Vector3, quality: number, fast: boolean) => {
    const range = (fast ? [0, 0, 42, 60] : [0, 48, 85, 120])[quality]
    const changed = skyline?.userData.frontageRevision
    // Use the diagonal field of view plus a margin for turns between
    // updates. The camera's quaternion is current before updateMatrixWorld.
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion)
    const diagonal =
      (Math.hypot(1, camera.aspect) * Math.tan((camera.fov * Math.PI) / 360)) / camera.zoom
    const cone = Math.cos(Math.atan(diagonal) + 0.19)
    if (
      range === lastRange &&
      revision === changed &&
      (!range ||
        (eye.distanceToSquared(last) < (fast ? 12 : 4) ** 2 &&
          forward.dot(heading) > 0.987 &&
          Math.abs(cone - lastCone) < 0.06))
    )
      return
    last.copy(eye)
    heading.copy(forward)
    lastCone = cone
    lastRange = range
    revision = changed
    for (const mesh of meshes) mesh.count = 0
    if (!range) {
      for (const mesh of meshes) mesh.visible = false
      return
    }
    const far = range * 2.65
    const slack = fast ? 17 : 8
    candidates.length = 0
    for (const source of sources) {
      if (source.bounds.distanceToPoint(eye) > far) continue
      const p = source.positions
      for (const id of source.runs) {
        const j = Math.floor(id / wallRun.stride) * 3
        const lo = p[j + 1],
          hi = p[j + 7]
        // paint(0) parks the whole original wall at -300, even if a
        // partially damaged shell remains standing at this address.
        if (hi <= lo) continue
        const dx = eye.x - p[j],
          dz = eye.z - p[j + 2]
        const x = p[j + 3] - p[j],
          z = p[j + 5] - p[j + 2]
        const w2 = x * x + z * z
        if (!w2 || dz * x - dx * z < -2 * Math.sqrt(w2)) continue
        const t = Math.max(0, Math.min(1, (dx * x + dz * z) / w2))
        const distance =
          (dx - t * x) ** 2 + (dz - t * z) ** 2 + Math.max(0, lo - eye.y, eye.y - hi) ** 2
        if (distance >= far * far) continue
        const ahead =
          (x * 0.5 - dx) * forward.x +
          ((lo + hi) * 0.5 - eye.y) * forward.y +
          (z * 0.5 - dz) * forward.z
        if (ahead + (Math.sqrt(w2) + hi - lo) * 0.5 + slack < Math.sqrt(distance) * cone) continue
        candidates.push({ source, id, distance })
      }
    }
    // In dense intersections spend the fixed geometry budget on the
    // closest walls, regardless of the order in the source map.
    candidates.sort((a, b) => a.distance - b.distance)
    let budget = quality === 3 ? 2600 : quality === 2 ? 1450 : 620
    for (const { source, id, distance } of candidates) {
      const { positions: p, uv, color } = source
      const vertex = Math.floor(id / wallRun.stride)
      const j = vertex * 3,
        k = vertex * 2
      const style = id & 3
      const span = 16 / bayCounts[style]
      const pitch = floorPitch(style)
      const phase = Math.round(uv[k] / span)
      const columns = Math.round((uv[k + 2] - uv[k]) / span)
      const rows = Math.round(uv[k + 5] / pitch)
      const first = id & wallRun.shops ? 1 : 0
      const projecting = id & wallRun.projecting
      if (rows <= first || columns < 1) continue
      const top = p[j + 7]
      const height = ((top - p[j + 1]) * pitch) / (uv[k + 5] - uv[k + 1])
      const bottom = top - rows * height
      const ax = p[j],
        az = p[j + 2]
      const dx = p[j + 3] - ax,
        dz = p[j + 5] - az
      const width = Math.hypot(dx, dz)
      const ux = dx / width,
        uz = dz / width
      const size = width / columns
      const u = (eye.x - ax) * ux + (eye.z - az) * uz
      const depth = (eye.z - az) * ux - (eye.x - ax) * uz
      const seed = Math.abs(Math.round(ax * 37 + az * 97))
      const tone = 0.72 + (seed % 7) * 0.062
      const headingStart = (ax - eye.x) * forward.x + (az - eye.z) * forward.z
      const headingSlope = ux * forward.x + uz * forward.z
      const strength = Math.min(1, (far - Math.sqrt(distance)) / (0.35 * far))
      // Alternate narrow and broad stacks across the street elevation.
      // Never run a pilaster through an entry, or up a narrow return.
      if (!projecting && rows >= 3 && columns >= 3 && top - bottom > 9 && strength > 0.05) {
        const step = style === 0 ? 2 + (seed % 3) : style === 1 ? 2 : 3
        const side = style === 0 ? 0.161 : style === 1 ? 0.25 : style === 2 ? 0.245 : 0.402
        const start = bottom + Math.max(first * height, 3.94) + 0.15
        const shade = style === 0 ? 0.76 : style === 3 ? 0.67 : 1.15
        const c = tone * shade
        for (let col = step; col < columns; col += step) {
          const a = size * col
          if (Math.abs(u - a) > far) continue
          place(
            spines,
            ax + ux * a,
            start,
            az + uz * a,
            ux,
            uz,
            side,
            top - start - 0.21,
            strength * (0.29 + 0.074 * (seed % 4)),
            c * (0.7 + 0.4 * color[j + 6]),
            c * (0.7 + 0.4 * color[j + 7]),
            c * (0.7 + 0.4 * color[j + 8]),
          )
        }
        // Cornices always finish below the walkable roof. Deeper caps
        // frame groups of floors rather than repeating a single grid.
        const interval = style === 3 ? 4 : 2 + (seed % 3)
        for (let row = rows; row >= 2; row -= interval) {
          const cap = row === rows
          const y = bottom + height * row - (cap ? 0.45 : 0.145)
          const t = cap ? 0.42 : 0.28
          const d = (cap ? 0.68 : 0.43) * strength
          const brightness = c * (style === 0 && !cap ? 0.44 : 0.9)
          place(ledges, ax, y, az, ux, uz, width, t, d, brightness, brightness, brightness)
        }
      }
      if (distance >= range * range || budget <= 0) continue
      const left = Math.max(0, Math.floor((u - range) / size))
      const right = Math.min(columns, Math.ceil((u + range) / size))
      for (let col = left; col < right; col++) {
        const d2 = (u - (col + 0.5) * size) ** 2 + depth * depth
        if (d2 >= range * range) continue
        const ahead = headingStart + (col + 0.5) * size * headingSlope
        const mesh = relief[style === 2 && (phase + col) % 2 === 0 ? 4 : style]
        const dy = Math.sqrt(range * range - d2)
        const lo = Math.max(first, Math.ceil((eye.y - dy - bottom) / height - 0.5))
        const hi = Math.min(rows - 1, Math.floor((eye.y + dy - bottom) / height - 0.5))
        for (
          let row = lo;
          row <= hi && budget > 0 && mesh.count < mesh.instanceMatrix.count;
          row++
        ) {
          const y = bottom + height * row
          const d = Math.sqrt(d2 + (y + height * 0.5 - eye.y) ** 2)
          if (ahead + (y + height * 0.5 - eye.y) * forward.y + slack < d * cone) continue
          const amount = Math.min(1, (range - d) / (range * 0.33))
          if (amount < 0.04) continue
          const shade = tone * (0.94 + 0.018 * ((col * 17 + row * 13) % 7))
          place(
            mesh,
            ax + ux * col * size,
            y,
            az + uz * col * size,
            ux,
            uz,
            size / span,
            height / pitch,
            amount * (projecting ? 0.52 : row === 0 ? 0.61 : 1),
            shade,
            shade,
            shade,
          )
          if (
            !projecting &&
            id & wallRun.residential &&
            rows > 2 &&
            size >= 2.25 &&
            row > 0 &&
            y > bottom + 3.9 &&
            (col + seed) % 3 === 1
          ) {
            const a = (col + 0.5) * size
            place(
              guards,
              ax + ux * a,
              y + height * 0.085,
              az + uz * a,
              ux,
              uz,
              size * 0.89,
              1,
              amount * 0.62,
              shade,
              shade,
              shade,
            )
          }
          budget--
        }
      }
    }
    for (const mesh of meshes) upload(mesh)
  }
}
