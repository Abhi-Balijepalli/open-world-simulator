import * as T from 'three'
import { bedHeight, bedVertex, shorelines } from './bathymetry.ts'
import { random } from './world.ts'
import { concreteTexture } from './streetTextures.ts'

// Four metre seamless tidal ripples, loose grit and small embedded pebbles.
// Differentiate the same relief used to shade the edges of the grains.
function sediment() {
  const n = 256,
    rand = random(491)
  const heights = new Float32Array(n * n),
    tone = new Float32Array(n * n)
  const index = (x: number, z: number) => (x & 255) + n * (z & 255)
  // Periodic multiscale grain. The broad patches modulate the ripple
  // shape and leave pockets of fines alongside the coarser shell hash.
  const field = new Float32Array(n * n)
  for (let span = 64; span >= 1; span /= 2) {
    const row = n / span
    const lattice = Float32Array.from({ length: row * row }, () => rand() - 0.5)
    const at = (i: number, j: number) => lattice[(i % row) + row * (j % row)]
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const i = Math.floor(x / span),
          j = Math.floor(z / span),
          u = (x % span) / span,
          v = (z % span) / span
        const a = at(i, j) * (1 - u) + at(i + 1, j) * u
        const b = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u
        field[index(x, z)] += a * (1 - v) + b * v
      }
  }
  for (let z = 0; z < n; z++)
    for (let x = 0; x < n; x++) {
      const u = (x * Math.PI * 2) / n,
        v = (z * Math.PI * 2) / n
      const f = field[index(x, z)]
      const bend = 1.3 * Math.sin(u + v) + 0.55 * Math.sin(3 * u - 2 * v) + 0.2 * f
      const ripple =
        Math.cos(6 * v + 3 * u + bend) * 0.74 + 0.26 * Math.sin(12 * v + 6 * u + 2 * bend)
      const i = index(x, z)
      heights[i] = 0.57 * ripple + 0.24 * f + 0.12 * rand()
      tone[i] = 144 + 16 * ripple + 21 * f + 29 * (rand() - 0.5)
    }
  for (let i = 0; i < 590; i++) {
    const cx = rand() * n,
      cz = rand() * n
    if (field[index(Math.floor(cx), Math.floor(cz))] < -0.15) continue
    const size = 0.5 + 2.3 * rand() ** 3,
      stroke = 0.5 + rand() * 0.47,
      shade = rand() * 101 + 87,
      turn = rand() * Math.PI
    for (let x = Math.floor(cx) - 3; x <= cx + 3; x++)
      for (let z = Math.floor(cz) - 3; z <= cz + 3; z++) {
        const a = (x - cx) * Math.cos(turn) + (z - cz) * Math.sin(turn)
        const b = (z - cz) * Math.cos(turn) - (x - cx) * Math.sin(turn)
        const q = 1 - (a * a + (b / stroke) ** 2) / (size * size)
        if (q <= 0) continue
        const j = index(x, z)
        tone[j] = tone[j] * (1 - q) + shade * q
        heights[j] += 0.26 * q * size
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
  // Curved two-ring valve with fluted rim, hinged into the sand.
  for (let i = 0; i <= 16; i++) {
    const a = (i - 8) * 0.136,
      rib = (i % 2) * 0.076
    p.push(0.55 * Math.sin(a), 0.24 + rib, 0.24 + 0.55 * Math.cos(a))
    p.push(Math.sin(a), 0.18 + rib, 0.36 + Math.cos(a))
    const k = 2 * i + 1
    if (i) indices.push(0, k - 2, k, k - 2, k - 1, k, k, k - 1, k + 1)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

const radius = 40
const cells = (radius / 2) ** 2 // one repeatable cluster per 4 m square

function eelgrass(sample: typeof bedHeight) {
  const segments = 6,
    stride = (segments + 1) * 2
  const capacity = 4096 * stride
  const g = new T.BufferGeometry()
  const xyz = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(capacity * 3), 3)
  const normals = new T.BufferAttribute(new Float32Array(capacity * 3), 3)
  const base = new Float32Array(capacity * 3)
  const phase = new Float32Array(capacity / stride),
    amplitude = new Float32Array(capacity / stride)
  const indices: number[] = []
  for (let i = 0; i < capacity; i += stride)
    for (let j = i; j < i + 2 * segments; j += 2) indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
  g.setIndex(indices)
  g.setAttribute('position', xyz)
  g.setAttribute('color', colors)
  g.setAttribute('normal', normals)
  const mesh = new T.Mesh(g, new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }))
  mesh.name = 'Eelgrass'
  mesh.frustumCulled = false
  let count = 0
  function clump(x: number, z: number, rand: () => number) {
    const height = 0.94 + 2.3 * rand() ** 2
    const leaves = 9 + Math.floor(8 * rand())
    for (let i = 0; i < leaves; i++) {
      const a = i * 2.4 + rand(),
        dx = Math.cos(a),
        dz = Math.sin(a)
      const cluster = i % 4
      const px = x + 0.53 * Math.sin(2 * cluster) + dx * 0.17,
        pz = z + 0.6 * Math.sin(4 * cluster) + dz * 0.19
      const y = sample(px, pz) - 0.068
      const h = Math.min(-y - 0.65, height * (0.32 + 0.87 * rand())),
        w = 0.016 + h * (0.012 + 0.03 * rand())
      phase[count] = a * 0.081 + 0.38 * x + 0.27 * z
      amplitude[count] = h * 0.145
      const green = 0.26 + 0.22 * rand(),
        red = green * (0.52 + 0.41 * rand())
      const curl = 0.14 + 0.39 * rand(),
        twist = rand() - 0.5
      for (let j = 0; j <= segments; j++) {
        const u = j / segments
        const spread = h * u * (0.08 + curl * u)
        const wave = twist * h * 0.2 * Math.sin(7 * u) * u
        const width = w * (0.04 + 0.95 * Math.sin(2.78 * u + 0.34))
        const value = 0.14 + u * 0.94
        const normal = 1 / Math.sqrt(1 + u * u)
        for (let k = 0; k <= 1; k++) {
          const v = count * stride + j * 2 + k,
            side = width * (k ? 1 : -1) + wave
          xyz.setXYZ(
            v,
            px + dx * spread + u * u * h * 0.33 - dz * side,
            y + h * (u - curl * 0.71 * u ** 3),
            pz + dz * spread + dx * side,
          )
          const light = value * (k ? 0.82 : 1)
          colors.setXYZ(v, red * light, green * light, 0.056 * light)
          normals.setXYZ(v, -dx * normal, u * normal, -dz * normal)
        }
      }
      count++
    }
  }
  function finish() {
    mesh.visible = count > 0
    if (mesh.visible) {
      g.setDrawRange(0, count * 6 * segments)
      normals.needsUpdate = true
      colors.needsUpdate = true
      base.set(xyz.array)
    }
  }
  function wave(t: number) {
    if (!mesh.visible) return
    for (let i = 0; i < count; i++) {
      const amount = amplitude[i] * Math.sin(1.43 * t + phase[i])
      const cross = 0.45 * amplitude[i] * Math.cos(1.16 * t + phase[i])
      for (let j = 1; j <= segments; j++) {
        const v = (i * stride + 2 * j) * 3
        const weight = (j / segments) ** 2
        const d = amount * weight
        xyz.array[v] = base[v] + d
        xyz.array[v + 3] = base[v + 3] + d
        xyz.array[v + 2] = base[v + 2] + cross * weight
        xyz.array[v + 5] = base[v + 5] + cross * weight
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

// Small stones are much narrower than a terrain triangle. Fit a feathered
// contact fan to the same triangulation so the dive light cannot shine
// through the underside of a shell on a sloped patch.
function contacts(sample: typeof bedHeight) {
  const capacity = 1800
  const g = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(capacity * 9 * 3), 3)
  // Even an unlit mesh can enter a native material pass that reads normals.
  const up = new T.BufferAttribute(new Float32Array(capacity * 9 * 3), 3)
  for (let i = 0; i < up.count; i++) up.setY(i, 1)
  g.setAttribute('normal', up)
  const colors = new T.BufferAttribute(new Float32Array(capacity * 9 * 4), 4)
  const ix: number[] = []
  const circle = Array.from({ length: 8 }, (_, i) => [
    Math.cos((i * Math.PI) / 4),
    Math.sin((i * Math.PI) / 4),
  ])
  for (let i = 0; i < capacity * 9; i += 9) {
    colors.setXYZW(i, 1, 1, 1, 0.86)
    for (let k = 0; k < 8; k++) {
      colors.setXYZW(i + k + 1, 1, 1, 1, 0)
      ix.push(i, i + 1 + ((k + 1) % 8), i + 1 + k)
    }
  }
  g.setIndex(ix)
  g.setAttribute('position', positions)
  g.setAttribute('color', colors)
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      vertexColors: true,
      color: 0x171513,
      transparent: true,
      depthWrite: false,
    }),
  )
  mesh.name = 'Seabed contacts'
  mesh.frustumCulled = mesh.visible = false
  let count = 0
  function mark(x: number, z: number, r: number) {
    if (count >= capacity) return
    const i = count++ * 9
    positions.setXYZ(i, x, sample(x, z) + 0.007, z)
    for (let k = 0; k < 8; k++) {
      const a = x + circle[k][0] * r,
        b = z + circle[k][1] * r
      positions.setXYZ(i + k + 1, a, sample(a, b) + 0.008, b)
    }
  }
  function finish() {
    mesh.visible = count > 0
    if (mesh.visible) {
      g.setDrawRange(0, count * 24)
      positions.needsUpdate = true
    }
    count = 0
  }
  return { mesh, mark, finish }
}

export function seabed(parent: T.Object3D, foundations?: T.BufferGeometry) {
  const surface = sediment()
  const side = radius * 2
  const g = new T.PlaneGeometry(side, side, side, side).rotateX(-Math.PI / 2)
  const xyz = g.attributes.position,
    uv = g.attributes.uv
  const albedo = new T.BufferAttribute(new Float32Array(xyz.count * 3), 3)
  g.setAttribute('color', albedo)
  const floor = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ ...surface, roughness: 0.93, vertexColors: true }),
  )
  floor.name = 'Tidal sediment'
  floor.frustumCulled = false
  const wall = quay(surface.map)
  wall.name = 'Submerged shoreline'
  if (foundations) {
    const supports = new T.Mesh(
      foundations,
      new T.MeshLambertMaterial({ map: concreteTexture(), vertexColors: true, side: T.DoubleSide }),
    )
    supports.name = 'Submerged foundations'
    parent.add(supports)
  }
  // Reuse the vertices for thousands of nearby scatter points instead
  // of evaluating the bathymetry function three times for each contact.
  function sample(x: number, z: number) {
    const u = x - floor.position.x + radius,
      v = z - floor.position.z + radius
    if (u < 0 || v < 0 || u >= side || v >= side) return bedHeight(x, z)
    const i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j
    const row = side + 1,
      k = i + j * row
    return a + b <= 1
      ? xyz.getY(k) * (1 - a - b) + xyz.getY(k + 1) * a + xyz.getY(k + row) * b
      : xyz.getY(k + row + 1) * (a + b - 1) +
          xyz.getY(k + 1) * (1 - b) +
          xyz.getY(k + row) * (1 - a)
  }
  const grass = eelgrass(sample),
    shade = contacts(sample)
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
      const v = 0.39 + 0.55 * y + 0.095 * Math.sin(12 * y + 2 * x)
      tint.setXYZ(i, Math.max(0.07, v), Math.max(0.08, v + 0.024), Math.max(0.06, v))
    }
    geo.computeVertexNormals()
    geo.setAttribute('color', tint)
    return geo
  }
  const boulders = bedforms(rock(1), cells * 4, 'Glacial erratics')
  const stones = bedforms(rock(0), cells * 7, 'Shingle')
  const shells = bedforms(scallop(), cells * 4, 'Shell fragments')
  boulders.material.vertexColors = stones.material.vertexColors = true
  boulders.material.map = stones.material.map = surface.map
  const objects = [boulders, stones, shells]
  parent.add(floor, wall, ...objects, grass.mesh, shade.mesh)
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
          pose.position.set(a, sample(a, b) + (shell ? -0.09 * r : -r * 0.16), b)
          pose.updateMatrix()
          const v = shell ? 0.56 + 0.36 * rand() : 0.62 + 0.94 * rand()
          color.setRGB(
            v * (0.9 + rand() * 0.19),
            v * (shell ? 0.88 : 0.99),
            v * (shell ? 0.68 : 0.77 + 0.3 * rand()),
          )
          mesh.setMatrixAt(mesh.count, pose.matrix)
          mesh.setColorAt(mesh.count++, color)
          if (distance < 21 ** 2 && r <= 0.64) shade.mark(a, b, r * (shell ? 1.5 : 1.75))
        }
        const a = x + 0.4 + rand() * 3.2,
          b = z + 0.4 + rand() * 3.2
        if (rand() < 0.19 + patch * 0.45) {
          const r = 0.38 + 1.22 * rand() ** 2
          place(boulders, a, b, r)
          if (recentered) contact(a - cx + radius, b - cz + radius, r)
          const n = Math.floor(rand() * 4)
          for (let i = 0; i < n; i++) {
            const angle = rand() * Math.PI * 2
            place(
              boulders,
              a + r * Math.cos(angle),
              b + r * Math.sin(angle),
              r * (0.35 + 0.42 * rand()),
            )
          }
        }
        const density = rand()
        const depth = -sample(a, b)
        if (
          distance < 34 ** 2 &&
          depth < 30 &&
          density < (0.32 + 0.52 * patch) * Math.min(1, (30 - depth) / 9)
        ) {
          grass.clump(a + 0.82, b - 0.57, rand)
          if (distance < 21 ** 2) shade.mark(a + 0.82, b - 0.57, 0.69)
        }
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
    shade.finish()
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
        uv.setXY(
          i,
          (x - cx) * 0.25 + 0.115 * Math.sin(0.33 * z + 0.42 * x),
          -(z - cz) * 0.25 + 0.135 * Math.sin(0.56 * x - 0.39 * z),
        )
        const tint =
          0.88 + 0.17 * Math.sin(0.48 * x - 0.36 * z) + 0.1 * Math.sin(1.05 * z + 0.44 * x)
        const algae = 0.18 * Math.sin(x * 0.194 + z * 0.134)
        albedo.setXYZ(i, tint - algae, tint, tint - 0.45 * algae)
      }
      xyz.needsUpdate = uv.needsUpdate = albedo.needsUpdate = true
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
