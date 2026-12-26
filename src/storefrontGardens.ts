import * as T from 'three'
import type { Building } from './buildings'
import { sharedStreetProfiles, streetKind } from './streetProfiles.ts'
import { nearby } from './streets.ts'
import { random } from './world.ts'

// One local metre frame per trough. +X follows the glass, +Z faces the
// sidewalk. The plinth extends below grade to meet a slightly sloping walk.
function trough(cedar: boolean) {
  const xyz: number[] = [],
    rgb: number[] = [],
    faces: number[] = []
  const rand = random(cedar ? 6577 : 37182)
  const tint = new T.Color()
  function point(x: number, y: number, z: number, light: number) {
    xyz.push(x, y, z)
    rgb.push(tint.r * light, tint.g * light, tint.b * light)
  }
  const unit = new T.BoxGeometry()
  function board(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    const i = xyz.length / 3
    tint.setHex(color)
    const p = unit.attributes.position
    for (let k = 0; k < p.count; k++) {
      const lift = p.getY(k)
      point(x + p.getX(k) * w, y + lift * h, z + p.getZ(k) * d, 0.84 + lift * 0.32)
    }
    for (const v of unit.index!.array) faces.push(i + v)
  }
  const trim = cedar ? 0x42443f : 0x9e744c
  board(0, -0.018, 0, 1.15, 0.15, 0.3, 0x272322)
  board(0, 0.218, 0, 1.23, 0.344, 0.352, cedar ? 0x462d1d : 0x684834)
  board(0, 0.392, 0, 1.19, 0.01, 0.328, 0x38291e)
  if (cedar) {
    for (const [i, wood] of [0x97613e, 0xb6784e, 0xa5653c, 0xc28357].entries()) {
      const y = 0.094 + 0.082 * i
      board(0, y, 0, 1.247, 0.074, 0.387, wood)
      for (const x of [-0.554, 0.554]) board(x, y, 0.195, 0.014, 0.014, 0.006, trim)
    }
  } else {
    // Raised ribs and a rolled bronze lip around the dark inset panel.
    board(0, 0.08, 0, 1.254, 0.041, 0.381, trim)
    for (let j = -8; j <= 8; j++)
      board(0.067 * j, 0.229, 0.18, 0.014, 0.267, 0.014, j % 3 ? 0x895e3d : 0x775338)
  }
  for (const s of [-1, 1]) {
    board(s * 0.608, 0.224, 0, 0.044, 0.357, 0.401, trim)
    board(s * 0.616, 0.39, 0, 0.048, 0.035, 0.415, trim)
    board(0, 0.39, s * 0.188, 1.19, 0.035, 0.039, trim)
  }

  // Each leaf has a raised vein and two shaded halves. Arch the tips of
  // broad outer leaves over the lip and keep the new central shoots upright.
  function leaf(
    x: number,
    z: number,
    angle: number,
    reach: number,
    rise: number,
    arc: number,
    w: number,
  ) {
    const dx = Math.cos(angle),
      dz = Math.sin(angle)
    for (let j = 0; j <= 4; j++) {
      const t = j / 4
      const bulge = 4 * t * (1 - t)
      const width = w * (0.07 + bulge)
      const y = 0.389 + rise * t + arc * bulge
      const light = 0.39 + t * 0.88 + bulge * 0.21
      for (let k = -1; k <= 1; k++) {
        const u = x + dx * reach * t - dz * width * k
        const v = z + dz * reach * t + dx * width * k
        const i = xyz.length / 3
        point(u, y + (k ? 0 : width * 0.45), v, light * (k === 0 ? 1.26 : k < 0 ? 0.69 : 0.98))
        if (j && k > -1) faces.push(i - 4, i - 3, i, i - 4, i, i - 1)
      }
    }
  }
  const greens = cedar
    ? [0x639346, 0x95af53, 0x497a3e, 0xb9b85c]
    : [0x4e7959, 0x789353, 0x4a734d, 0x8a4345]
  for (let clump = 0; clump < 10; clump++) {
    const x = ((clump % 5) - 2) * 0.239 + (rand() - 0.5) * 0.067
    const back = clump < 5
    const z = back ? -0.058 : 0.093
    const scale = 0.7 + rand() * 0.49
    for (let j = 0; j < 10; j++) {
      const spread = (j + 1) / 10
      const reach = 0.062 + 0.159 * spread
      const rise = back ? (0.54 - 0.43 * spread) * scale : 0.277 - 0.36 * spread
      tint.setHex(greens[Math.floor(rand() * (back ? 3 : 4))])
      leaf(
        x,
        z,
        j * 2.4 + clump,
        reach,
        rise,
        (0.059 + rand() * 0.096) * scale,
        (back && cedar ? 0.012 : 0.022) + rand() * 0.022,
      )
    }
    // A few clusters of pale flower spikes and bronze seed heads.
    if (back && clump % 2 === 0) {
      for (let i = -1; i <= 1; i++) {
        const sx = x + i * 0.043
        const h = 0.39 + rand() * 0.21
        board(sx, 0.39 + h * 0.5, z, 0.006, h, 0.006, 0x6f8448)
        tint.setHex(cedar ? 0xebc896 : 0xeadbee)
        for (let k = 0; k < 6; k++) {
          const a = k * 2.4
          const y = 0.39 + h - k * 0.016
          const dx = Math.sin(a) * 0.018,
            dz = Math.cos(a) * 0.018
          const j = xyz.length / 3
          point(sx, y - 0.015, z, 0.66)
          point(sx + dx - dz * 0.44, y, z + dz + dx * 0.44, 1.14)
          point(sx + dx * 0.6, y + 0.021, z + dz * 0.6, 1.36)
          point(sx + dx + dz * 0.44, y, z + dz - dx * 0.44, 0.93)
          faces.push(j, j + 1, j + 2, j, j + 2, j + 3)
        }
      }
    }
  }
  unit.dispose()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  return geometry
}

type Pane = NonNullable<Building['windows']>[number]
type Bed = {
  building: Building
  pane: Pane
  x: number
  z: number
  ux: number
  uz: number
  width: number
  height: number
  cedar: boolean
  grade?: number
  slopeX: number
  slopeZ: number
  distance: number
}

// Keep the whole footprint and a walking strip clear of traffic. Reject
// terraces with a drop, a raised display, or too much cross slope.
function grade(bed: Bed, pavement: (x: number, z: number) => number) {
  const { x, z, ux, uz, width, pane } = bed
  const roads = sharedStreetProfiles()
  let lo = Infinity,
    hi = -Infinity
  for (const s of [-0.5, 0, 0.5]) {
    const cx = x + ux * width * s,
      cz = z + uz * width * s
    // Mesh roads near Seattle Center are absent from the terrain road table.
    if (nearby(cx, cz, 12).clearance < (s === 0 ? 1.44 : 1.16)) return NaN
    if (streetKind(roads, cx - uz * 1.49, cz + ux * 1.49) === 'asphalt') return NaN
    for (const side of [-0.21, 0.21]) {
      const px = cx - uz * side,
        pz = cz + ux * side
      if (streetKind(roads, px, pz) === 'asphalt') return NaN
      const h = pavement(px, pz)
      bed.slopeX += (h * s) / 1.28
      if (s === 0) bed.slopeZ += (Math.sign(side) * h) / 0.42
      lo = Math.min(lo, h)
      hi = Math.max(hi, h)
    }
  }
  if (hi - lo > 0.12 || pane.y < hi + 0.16 || pane.y > lo + 0.93) return NaN
  return (hi + lo) / 2
}

// Contact darkening fades across the outer ring of this small plane. Shear
// it to the local grade even though the rim of the planter stays level.
function planterShadows() {
  const geometry = new T.PlaneGeometry(1.64, 0.75, 4, 4).rotateX(-Math.PI / 2)
  const colors = []
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const edge = Math.abs(p.getX(i)) > 0.8 || Math.abs(p.getZ(i)) > 0.37
    if (Math.abs(p.getX(i)) < 0.8) p.setX(i, p.getX(i) * 1.45)
    colors.push(0, 0, 0, edge ? 0 : 0.57)
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const shadows = new T.InstancedMesh(geometry, material, 64)
  shadows.name = 'Window box contacts'
  return shadows
}

export function storefrontGardens(
  scene: T.Scene,
  buildings: Building[],
  pavementHeight: (x: number, z: number) => number,
) {
  const beds: Bed[] = []
  for (const building of buildings) {
    if (!building.windows) continue
    for (const pane of building.windows) {
      if (pane.door || pane.house) continue
      const span = Math.hypot(pane.dx, pane.dz)
      if (span < 1.43) continue
      const rand = random(Math.imul(Math.round(pane.x * 20), 331733) ^ Math.round(pane.z * 20))
      if (rand() > (pane.tile === 4 ? 0.71 : 0.29)) continue
      const ux = pane.dx / span,
        uz = pane.dz / span
      const x = pane.x - uz * 0.367,
        z = pane.z + ux * 0.367
      const width = Math.min(span - 0.38, 1.22 + rand() * 0.55)
      // This also checks doors on a returning wall at a corner shop.
      if (
        building.windows.some(
          (p) =>
            (p.door || p.house) &&
            Math.hypot(x - p.x, z - p.z) < (width + Math.hypot(p.dx, p.dz)) * 0.5 + 0.28,
        )
      )
        continue
      beds.push({
        building,
        pane,
        x,
        z,
        ux,
        uz,
        width,
        height: 0.91 + rand() * 0.25,
        cedar: rand() < 0.54,
        slopeX: 0,
        slopeZ: 0,
        distance: 0,
      })
    }
  }
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    side: T.DoubleSide,
  })
  const boxes = [false, true].map((cedar) => {
    const mesh = new T.InstancedMesh(trough(cedar), material, 32)
    mesh.name = cedar ? 'Cedar window boxes' : 'Bronze window boxes'
    mesh.receiveShadow = true
    return mesh
  })
  const shadows = planterShadows()
  const batches = [...boxes, shadows]
  for (const mesh of batches) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.count = 0
    mesh.visible = false
    scene.add(mesh)
  }
  const map = buildings[0]?.wall?.userData.skyline?.map
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  let lastRadius = -1,
    revision = -1
  const close: Bed[] = []
  const matrix = new T.Matrix4()
  return (eye: T.Vector3, quality: number, fast: boolean) => {
    const radius = (fast ? [0, 0, 31, 48] : [0, 36, 61, 83])[quality]
    if (
      radius === lastRadius &&
      map &&
      revision === map.userData.frontageRevision &&
      eye.distanceToSquared(last) < 9
    )
      return
    last.copy(eye)
    lastRadius = radius
    revision = map?.userData.frontageRevision
    close.length = 0
    if (radius)
      for (const bed of beds) {
        const d = (eye.x - bed.x) ** 2 + (eye.y - bed.pane.y) ** 2 + (eye.z - bed.z) ** 2
        if (d > radius * radius || bed.building.hp !== 3) continue
        bed.grade ??= grade(bed, pavementHeight)
        if (!Number.isFinite(bed.grade)) continue
        bed.distance = d
        close.push(bed)
      }
    close.sort((a, b) => a.distance - b.distance)
    for (const mesh of batches) mesh.count = 0
    for (const bed of close) {
      const mesh = boxes[+bed.cedar]
      if (mesh.count === mesh.instanceMatrix.count) continue
      const { x, z, ux, uz } = bed
      const s = bed.width / 1.28
      matrix.set(ux * s, 0, -uz, x, 0, bed.height, 0, bed.grade!, uz * s, 0, ux, z, 0, 0, 0, 1)
      mesh.setMatrixAt(mesh.count++, matrix)
      matrix.elements[1] = bed.slopeX
      matrix.elements[9] = bed.slopeZ
      matrix.elements[13] += 0.009
      shadows.setMatrixAt(shadows.count++, matrix)
    }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.clearUpdateRanges()
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16)
      mesh.instanceMatrix.needsUpdate = true
    }
  }
}
