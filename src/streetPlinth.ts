import * as T from 'three'
import { bayCounts, wallRun } from './wallLayout.ts'
import { terrainHeight } from './world.ts'

// Lowest sill moulding in windowBay, measured in the same vertical UV units.
// Leave room for a fine shadow joint below the first row of windows.
const sill = [0.853, 0.56, 0.693, 0.816]
const finish = [
  [0.134, 0.17, 0.197], // dark steel
  [0.296, 0.284, 0.261], // concrete
  [0.346, 0.351, 0.341], // granite
  [0.466, 0.383, 0.288], // sandstone
]

// Local X spans one panel. Each line gives height, outward projection and
// brightness. Recess the toe, cut a drip groove beneath the cap and slope
// its top away from the wall. Tapered end returns form the vertical joints.
function panel() {
  const position: number[] = [],
    color: number[] = [],
    faces: number[] = []
  for (const [y, d, light, back = y] of [
    [0, 0.53, 0.17],
    [0.29, 0.53, 0.34],
    [0.32, 0.78, 0.71],
    [0.735, 0.78, 1],
    [0.763, 0.66, 0.49],
    [0.805, 0.66, 0.34],
    [0.831, 1, 0.84],
    [0.921, 1, 1.05],
    [0.952, 0.91, 1.15, 1],
  ]) {
    const n = position.length / 3
    // The joint returns receive little sky light. Separate the corners so a
    // bright sun grazing the stone cannot illuminate the inside of each joint.
    position.push(0, back, -0.04, 0.006, y, d)
    position.push(0.006, y, d, 0.994, y, d)
    position.push(0.994, y, d, 1, back, -0.04)
    for (const value of [0.07, 0.23, light, light, 0.23, 0.07]) color.push(value, value, value)
    if (n) for (let i = n - 6; i < n; i += 2) faces.push(i, i + 1, i + 7, i, i + 7, i + 6)
  }
  const k = position.length / 3 - 6
  faces.push(k, k + 2, k + 3, k, k + 3, k + 5)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

type Source = {
  bounds: T.Sphere
  p: T.TypedArray
  uv: T.TypedArray
  color: T.TypedArray
  runs: Uint32Array
}

// One batch for the visible stonework. Sample the actual paving just outside
// the wall so a grade change at the sidewalk never opens a gap underneath.
export function streetPlinth(
  scene: T.Scene,
  districts: T.Mesh[],
  camera: T.PerspectiveCamera,
  surface = terrainHeight,
) {
  const sources: Source[] = []
  for (const mesh of districts) {
    const runs = mesh.userData.wallRuns
    if (!runs?.length) continue
    const g = mesh.geometry
    sources.push({
      bounds: g.boundingSphere!,
      p: g.getAttribute('position').array,
      uv: g.getAttribute('uv').array,
      color: g.getAttribute('color').array,
      runs,
    })
  }
  const materials = districts[0]?.material
  if (!sources.length || !Array.isArray(materials)) return () => {}
  const skyline = materials[0].userData.skyline?.map
  const capacity = 880
  const panels = new T.InstancedMesh(panel(), materials[5], capacity)
  panels.name = 'Street plinths'
  panels.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  panels.frustumCulled = false
  panels.receiveShadow = true
  panels.visible = false
  panels.count = 0
  scene.add(panels)
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  const walls: { source: Source; id: number; distance: number }[] = []
  const matrix = new T.Matrix4()
  let revision = -1,
    previous = -1

  return (eye: T.Vector3, quality: number, fast: boolean) => {
    // Keep the full circle around the eye resident while turning in place.
    // Extend the range when zoomed in. The chase FOV changes every frame.
    const range = fast ? 0 : [0, 27, 44, 61][quality] * Math.min(1.35, camera.zoom)
    const changed = skyline?.userData.frontageRevision
    if (changed === revision && previous === range && (!range || last.distanceToSquared(eye) < 16))
      return
    previous = range
    revision = changed
    last.copy(eye)
    panels.count = 0
    panels.visible = false
    if (!range) return
    walls.length = 0
    for (const source of sources) {
      if (source.bounds.distanceToPoint(eye) > range) continue
      const { p } = source
      for (const id of source.runs) {
        // Shop and house entries have their own thresholds and returns.
        if (id & wallRun.shops) continue
        const j = Math.floor(id / wallRun.stride) * 3
        // Fracture and collapse both retract the original wall into the ground.
        if (p[j + 7] <= p[j + 1]) continue
        const x = p[j + 3] - p[j],
          z = p[j + 5] - p[j + 2]
        const dx = eye.x - p[j],
          dz = eye.z - p[j + 2]
        const w2 = x * x + z * z
        if (!w2 || dz * x - dx * z < -4 * Math.sqrt(w2)) continue
        const t = Math.max(0, Math.min(1, (dx * x + dz * z) / w2))
        const distance =
          (dx - x * t) ** 2 +
          (dz - z * t) ** 2 +
          Math.max(0, p[j + 1] - eye.y, eye.y - p[j + 7]) ** 2
        if (distance < range * range) walls.push({ source, id, distance })
      }
    }
    walls.sort((a, b) => a.distance - b.distance)
    const budget = [0, 180, 440, capacity][quality]
    for (const { source, id } of walls) {
      if (panels.count >= budget) break
      const { p, uv, color } = source
      const v = Math.floor(id / wallRun.stride),
        style = id & 3
      const j = v * 3,
        k = v * 2
      const scale = (p[j + 7] - p[j + 1]) / (uv[k + 5] - uv[k + 1])
      const ceiling = p[j + 1] + (sill[style] - uv[k + 1]) * scale - 0.028
      if (eye.y > ceiling + range) continue
      const x = p[j],
        z = p[j + 2]
      const dx = p[j + 3] - x,
        dz = p[j + 5] - z
      const width = Math.hypot(dx, dz),
        ux = dx / width,
        uz = dz / width
      const u = (eye.x - x) * ux + (eye.z - z) * uz
      const depth = (eye.z - z) * ux - (eye.x - x) * uz
      const bays = Math.round(((uv[k + 2] - uv[k]) * bayCounts[style]) / 16)
      if (bays < 1) continue
      const count = bays * (style === 0 ? 1 : style === 1 ? 3 : 2)
      const step = width / count
      const start = Math.max(0, Math.floor((u - range) / step))
      const end = Math.min(count, Math.ceil((u + range) / step))
      const reach = [0.126, 0.137, 0.179, 0.202][style]
      const tx = x - uz * reach,
        tz = z + ux * reach
      const rgb = finish[style]
      let edge = surface(tx + start * step * ux, tz + start * step * uz)
      for (let i = start; i < end && panels.count < budget; i++) {
        const a = i * step,
          mid = a + step / 2
        const left = edge
        edge = surface(tx + (a + step) * ux, tz + (a + step) * uz)
        const center = surface(tx + mid * ux, tz + mid * uz)
        const low = Math.min(left, center, edge)
        const high = Math.max(left, center, edge)
        // Keep courses level across a slope and step down in stone lifts.
        // Stop short of buried sills rather than building over the glass.
        const top = ceiling - 0.28 * Math.max(0, Math.floor((ceiling - high - 0.6) / 0.28))
        if (top < low + 0.09) continue
        const bottom = low - 0.14
        const d = Math.hypot(u - mid, depth, eye.y - top)
        const projection = reach * Math.min(1, (range - d) / (0.29 * range))
        if (projection < 0.009) continue
        matrix.set(
          ux * step,
          0,
          -uz * projection,
          x + a * ux,
          0,
          top - bottom,
          0,
          bottom,
          uz * step,
          0,
          ux * projection,
          z + a * uz,
          0,
          0,
          0,
          1,
        )
        const n = panels.count++
        panels.setMatrixAt(n, matrix)
        const shade = 0.89 + 0.035 * ((i * 5 + v) % 7)
        panels.instanceColor!.setXYZ(
          n,
          shade * rgb[0] * (0.72 + color[j + 6] * 0.28),
          shade * rgb[1] * (0.72 + color[j + 7] * 0.28),
          shade * rgb[2] * (0.72 + color[j + 8] * 0.28),
        )
      }
    }
    if (!panels.count) return
    panels.visible = true
    for (const attr of [panels.instanceMatrix, panels.instanceColor!]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, panels.count * attr.itemSize)
      attr.needsUpdate = true
    }
  }
}
