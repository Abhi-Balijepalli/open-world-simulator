import * as T from 'three'
import { bedHeight, bedVertex, shorelines } from './bathymetry.ts'
import { random } from './world.ts'

// Four metre seamless tidal ripples, loose grit and small embedded pebbles.
// Differentiate the same relief used to shade the edges of the grains.
function sediment() {
  const n = 256,
    rand = random(491)
  const heights = new Float32Array(n * n),
    tone = new Float32Array(n * n)
  const index = (x: number, z: number) => (x & 255) + n * (z & 255)
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const u = (x * Math.PI * 2) / n,
        v = (z * Math.PI * 2) / n
      const bend = 1.3 * Math.sin(2 * u + v) + 0.65 * Math.sin(4 * u - 2 * v)
      const ripple =
        Math.cos(7 * v + 3 * u + bend) * 0.66 + 0.34 * Math.sin(14 * v + 6 * u + 2 * bend)
      const i = index(x, z)
      heights[i] = 0.85 * ripple + 0.17 * rand()
      tone[i] = 147 + 17 * ripple + 38 * (rand() - 0.5) + 6 * Math.cos(u - 4 * v)
    }
  for (let i = 0; i < 3100; i++) {
    const cx = rand() * n,
      cz = rand() * n,
      size = 0.5 + 3.4 * rand() ** 4,
      stretch = 0.52 + 0.44 * rand()
    const shade = 70 + 136 * rand(),
      r = Math.ceil(size + 0.5)
    for (let a = -r; a <= r; a++)
      for (let b = -r; b <= r; b++) {
        const x = Math.floor(cx) + a,
          z = Math.floor(cz) + b
        const q = 1 - ((x - cx) ** 2 + ((z - cz) / stretch) ** 2) / (size * size)
        if (q < -0.42) continue
        const j = index(x, z)
        tone[j] = q > 0 ? shade * (0.76 + 0.31 * q) : tone[j] * 0.73
        if (q > 0) heights[j] += Math.sqrt(q) * size * 0.5
      }
  }
  const color = new Uint8Array(n * n * 4),
    normal = new Uint8Array(n * n * 4)
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const i = index(x, z)
      const a = heights[index(x - 1, z)] - heights[index(x + 1, z)]
      const b = heights[index(x, z + 1)] - heights[index(x, z - 1)]
      const f = 127 / Math.sqrt(a * a + b * b + 1)
      const light = tone[i]
      const offset = i * 4
      color[offset] = light * 1.08
      color[offset + 1] = light
      color[offset + 2] = light * 0.83
      normal[offset] = 128 + a * f
      normal[offset + 1] = 128 + b * f
      normal[offset + 2] = 128 + f
      normal[offset + 3] = color[offset + 3] = 255
    }
  const texture = (data: Uint8Array) => {
    const t = new T.DataTexture(data, n, n)
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.magFilter = T.LinearFilter
    t.minFilter = T.LinearMipmapLinearFilter
    t.anisotropy = 4
    t.generateMipmaps = t.needsUpdate = true
    return t
  }
  const map = texture(color)
  map.colorSpace = T.SRGBColorSpace
  return { map, normalMap: texture(normal) }
}

// End the submerged view at the same shoreline that stops the pilot.
function quay(map: T.Texture) {
  const xyz: number[] = [],
    uv: number[] = [],
    ix: number[] = [],
    colors: number[] = []
  for (const line of shorelines) {
    let s = 0,
      a = line.at(-1)!
    for (const b of line) {
      const n = xyz.length / 3,
        t = s + Math.hypot(b.x - a.x, b.z - a.z) / 4
      xyz.push(a.x, 0, a.z, a.x, -12, a.z, b.x, 0, b.z, b.x, -12, b.z)
      uv.push(s, 3, s, 0, t, 3, t, 0)
      for (let i = 0; i < 2; i++) colors.push(0.49, 0.61, 0.45, 0.24, 0.21, 0.17)
      ix.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
      a = b
      s = t
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  return new T.Mesh(g, new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide }))
}

function scallop() {
  const p = [0, 0, 0],
    indices: number[] = []
  for (let i = 0; i <= 16; i++) {
    const a = (i - 8) * 0.145
    p.push(Math.sin(a), 0.18 + (i % 2) * 0.11, 0.38 + Math.cos(a))
    if (i) indices.push(0, i, i + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

const radius = 40
const cells = (radius / 2) ** 2 // one repeatable cluster per 4 m square

function eelgrass() {
  const capacity = cells * 6 * 10
  const g = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(capacity * 3), 3)
  const normals = new T.BufferAttribute(new Float32Array(capacity * 3), 3)
  const base = new Float32Array(capacity * 3)
  const phase = new Float32Array(capacity / 10),
    amplitude = new Float32Array(capacity / 10)
  const indices: number[] = []
  for (let i = 0; i < capacity; i += 10)
    for (let j = i; j < i + 8; j += 2) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
  g.setIndex(indices)
  g.setAttribute('position', xyz)
  g.setAttribute('color', colors)
  g.setAttribute('normal', normals)
  const mesh = new T.Mesh(g, new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }))
  mesh.name = 'Eelgrass'
  mesh.frustumCulled = false
  let count = 0
  function clump(x: number, z: number, rand: () => number) {
    const height = 0.45 + 1.92 * rand() ** 2
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + rand(),
        dx = Math.cos(a),
        dz = Math.sin(a)
      const px = x + dx * 0.14,
        pz = z + dz * 0.14,
        y = bedHeight(px, pz) - 0.07
      const h = height * (0.46 + 0.67 * rand()),
        w = h * 0.034 + 0.02
      phase[count] = a * 0.18 + 0.45 * x + 0.27 * z
      amplitude[count] = h * 0.113
      const green = 0.21 + 0.21 * rand(),
        red = green * (0.38 + 0.45 * rand())
      for (let j = 0; j <= 4; j++) {
        const u = j * 0.25,
          spread = h * u * (0.44 - 0.14 * u),
          width = w * (j === 4 ? 0.08 : 0.8 + 0.2 * Math.sin(j))
        const value = 0.24 + u * 0.89
        for (let k = 0; k <= 1; k++) {
          const v = count * 10 + j * 2 + k,
            side = width * (k ? 1 : -1)
          xyz.setXYZ(
            v,
            px + dx * spread + u * u * h * 0.24 - dz * side,
            y + h * (u - 0.14 * u ** 3),
            pz + dz * spread + dx * side,
          )
          colors.setXYZ(v, red * value, green * value, 0.054 * value)
          normals.setXYZ(v, -dx * 0.91, 0.415, -dz * 0.91)
        }
      }
      count++
    }
  }
  function finish() {
    mesh.visible = count > 0
    if (mesh.visible) {
      g.setDrawRange(0, count * 24)
      normals.needsUpdate = true
      colors.needsUpdate = true
      base.set(xyz.array)
    }
  }
  function wave(t: number) {
    if (!mesh.visible) return
    for (let i = 0; i < count; i++) {
      const amount = amplitude[i] * Math.sin(1.43 * t + phase[i])
      for (let j = 1; j <= 4; j++) {
        const v = (i * 10 + 2 * j) * 3
        const d = amount * j * j * 0.0625
        xyz.array[v] = base[v] + d
        xyz.array[v + 3] = base[v + 3] + d
      }
    }
    xyz.needsUpdate = true
  }
  return {
    mesh,
    clump,
    finish,
    wave,
    clear: () => {
      count = 0
    },
  }
}

export function seabed(parent: T.Object3D) {
  const surface = sediment()
  const side = radius * 2
  const g = new T.PlaneGeometry(side, side, side, side).rotateX(-Math.PI / 2)
  const xyz = g.attributes.position,
    uv = g.attributes.uv
  const albedo = new T.BufferAttribute(new Float32Array(xyz.count * 3), 3)
  g.setAttribute('color', albedo)
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * side) / 4, (uv.getY(i) * side) / 4)
  const floor = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ ...surface, roughness: 0.93, vertexColors: true }),
  )
  floor.name = 'Tidal sediment'
  floor.frustumCulled = false
  const wall = quay(surface.map)
  wall.name = 'Submerged shoreline'
  const grass = eelgrass()
  function bedforms(shape: T.BufferGeometry, max: number, name: string) {
    const mesh = new T.InstancedMesh(shape, new T.MeshLambertMaterial({ side: T.DoubleSide }), max)
    mesh.name = name
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0, new T.Color())
    mesh.visible = false
    return mesh
  }
  // Darker mineral bands near the buried foot, weathered upper faces.
  function rock(level: number) {
    const geo = new T.IcosahedronGeometry(1, level)
    const positions = geo.attributes.position
    const tint = new T.BufferAttribute(new Float32Array(positions.count * 3), 3)
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        z = positions.getZ(i)
      const factor = 1 + 0.12 * Math.sin(4 * x + 2 * z) * Math.cos(5 * y + x)
      positions.setXYZ(i, x * factor, y * (1 + 0.11 * Math.sin(4 * z - x)), z * factor)
      const v = 0.52 + 0.42 * y + 0.072 * Math.sin(14 * y + 2 * x)
      tint.setXYZ(i, v, v + 0.024, v)
    }
    geo.computeVertexNormals()
    geo.setAttribute('color', tint)
    return geo
  }
  const boulders = bedforms(rock(1), cells, 'Glacial erratics')
  const stones = bedforms(rock(0), cells * 7, 'Shingle')
  const shells = bedforms(scallop(), cells * 4, 'Shell fragments')
  boulders.material.vertexColors = stones.material.vertexColors = true
  const objects = [boulders, stones, shells]
  parent.add(floor, wall, ...objects, grass.mesh)
  grass.mesh.visible = false
  const pose = new T.Object3D(),
    color = new T.Color()
  let oldX = Infinity,
    oldZ = Infinity,
    oldQuality = -1

  // Shade the fine sediment at the toe of larger rocks in the same draw.
  function contact(x: number, z: number, r: number) {
    const reach = r + 0.95
    for (let j = Math.max(0, Math.ceil(z - reach)); j <= Math.min(side, z + reach); j++)
      for (let i = Math.max(0, Math.ceil(x - reach)); i <= Math.min(side, x + reach); i++) {
        const depth = 1 - ((i - x) ** 2 + (j - z) ** 2) / reach ** 2
        if (depth <= 0) continue
        const index = j * (side + 1) + i,
          f = 1 - 0.58 * depth ** 2 * Math.min(1, r)
        albedo.setXYZ(index, albedo.getX(index) * f, albedo.getY(index) * f, albedo.getZ(index) * f)
      }
  }

  function scatter(cx: number, cz: number, quality: number, recentered: boolean) {
    for (const mesh of objects) mesh.count = 0
    grass.clear()
    for (let x = cx - radius; x < cx + radius; x += 4)
      for (let z = cz - radius; z < cz + radius; z += 4) {
        const rand = random(Math.imul(x, 73856093) ^ Math.imul(z, 19349663))
        const patch =
          0.5 + 0.25 * Math.sin(x * 0.27 + z * 0.11) + 0.25 * Math.cos(x * 0.095 - z * 0.38)
        const distance = (x + 2 - cx) ** 2 + (z + 2 - cz) ** 2
        function place(mesh: typeof boulders, a: number, b: number, r: number) {
          const shell = mesh === shells
          const ratio = shell ? 1 : 0.44 + 0.48 * rand()
          pose.scale.set(r, r * ratio, r * (0.48 + 0.67 * rand()))
          pose.rotation.set(
            (rand() - 0.5) * 0.45,
            rand() * Math.PI * 2,
            (rand() - 0.5) * 0.32,
            'YXZ',
          )
          pose.position.set(a, bedHeight(a, b) + (shell ? 0.006 : -r * 0.11), b)
          pose.updateMatrix()
          const v = shell ? 0.56 + 0.36 * rand() : 0.16 + 0.55 * rand()
          color.setRGB(
            v * (0.9 + rand() * 0.19),
            v * (shell ? 0.88 : 0.99),
            v * (shell ? 0.68 : 0.77 + 0.3 * rand()),
          )
          mesh.setMatrixAt(mesh.count, pose.matrix)
          mesh.setColorAt(mesh.count++, color)
        }
        const a = x + 0.4 + rand() * 3.2,
          b = z + 0.4 + rand() * 3.2
        if (rand() < 0.19 + patch * 0.45) {
          const r = 0.2 + 1.03 * rand() ** 2
          place(boulders, a, b, r)
          if (recentered) contact(a - cx + radius, b - cz + radius, r)
        }
        const density = rand()
        const depth = -bedHeight(a, b)
        if (depth < 30 && density < (0.32 + 0.52 * patch) * Math.min(1, (30 - depth) / 9))
          grass.clump(a + 0.82, b - 0.57, rand)
        if (distance > [17, 21, 27, 31][quality] ** 2) continue
        const count = 2 + Math.floor(rand() * 6)
        for (let i = 0; i < count; i++)
          place(
            stones,
            a + (rand() - 0.5) * 2.53,
            b + (rand() - 0.5) * 2.53,
            0.04 + 0.19 * rand() ** 2,
          )
        if (rand() > 0.7) continue
        const ox = x + rand() * 4,
          oz = z + rand() * 4
        for (let i = 0; i < 4; i++)
          place(
            shells,
            ox + (rand() - 0.5) * 1.87,
            oz + (rand() - 0.5) * 1.87,
            0.024 + 0.079 * rand(),
          )
      }
    for (const mesh of objects) {
      mesh.visible = mesh.count > 0
      mesh.instanceMatrix.needsUpdate = true
      mesh.instanceColor!.needsUpdate = true
    }
    grass.finish()
  }

  return (t: number, camera: T.Camera, quality: number) => {
    // The nearest boundary is 36 m away, beyond the visibility in water.
    // Multiples of the texture and cluster period keep the bed fixed.
    const cx = 8 * Math.round(camera.position.x / 8),
      cz = 8 * Math.round(camera.position.z / 8)
    const recentered = cx !== oldX || cz !== oldZ
    if (recentered) {
      floor.position.set(cx, 0, cz)
      for (let i = 0; i < xyz.count; i++) {
        const x = xyz.getX(i) + cx,
          z = xyz.getZ(i) + cz
        const y = bedVertex(x, z)
        xyz.setY(i, y)
        const tint =
          0.88 + 0.17 * Math.sin(0.48 * x - 0.36 * z) + 0.1 * Math.sin(1.05 * z + 0.44 * x)
        const algae = 0.18 * Math.sin(x * 0.194 + z * 0.134)
        albedo.setXYZ(i, tint - algae, tint, tint - 0.45 * algae)
      }
      xyz.needsUpdate = albedo.needsUpdate = true
      g.computeVertexNormals()
      g.boundingSphere = null
    }
    if (recentered || quality !== oldQuality) scatter(cx, cz, quality, recentered)
    oldX = cx
    oldZ = cz
    oldQuality = quality
    grass.wave(t)
  }
}
