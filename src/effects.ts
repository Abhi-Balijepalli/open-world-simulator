import * as T from 'three'
import { emitter, integrate, type SecondaryContact } from './particles'
import { clamp, land, random, terrainHeight, type Player } from './world'

// Low frequency turbulence and fine soot share a single mipmapped sprite.
// Generate it once, then rotate and fade each cloud on the GPU.
function smokeMask() {
  const rand = random(942)
  const n = 128
  const field = new Float32Array(n * n)
  for (let scale = 32; scale >= 1; scale /= 2) {
    const row = n / scale + 1
    const noise = Float32Array.from({ length: row * row }, () => rand() - 0.5)
    const mix = T.MathUtils.lerp
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = Math.floor(y / scale) * row + Math.floor(x / scale)
        const a = (x % scale) / scale,
          b = (y % scale) / scale
        field[y * n + x] +=
          mix(mix(noise[i], noise[i + 1], a), mix(noise[i + row], noise[i + row + 1], a), b) *
          Math.pow(scale / 32, 0.47)
      }
  }
  const data = Uint8Array.from(field, (value, i) => {
    const r = Math.hypot((i % n) - n / 2, Math.floor(i / n) - n / 2) / (n / 2)
    return r >= 1 ? 0 : clamp((0.95 - r + 0.42 * value) * (1 - r) * 276, 0, 255)
  })
  const map = new T.DataTexture(data, n, n, T.RedFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipMapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

function billboards(capacity: number) {
  const geo = new T.PlaneGeometry()
  const fade = new T.InstancedBufferAttribute(new Float32Array(capacity), 1)
  geo.setAttribute('fade', fade)
  const material = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    uniforms: { mask: { value: smokeMask() } },
    vertexShader: `attribute float fade;
      varying vec4 tint;
      varying vec2 st;
      void main(){
        st=uv;
        tint=vec4(instanceColor,fade);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `uniform sampler2D mask;
      varying vec4 tint;
      varying vec2 st;
      void main(){
        gl_FragColor=vec4(tint.rgb*(.75+.4*st.y),texture2D(mask,st).r*tint.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  return { mist: new T.InstancedMesh(geo, material, capacity), fade }
}

export function particles(scene: T.Scene) {
  const capacity = 1800
  const { emit, pool } = emitter(capacity)
  const data = new T.Object3D()
  const solid = new T.InstancedMesh(
    new T.DodecahedronGeometry(0.59),
    new T.MeshLambertMaterial(),
    capacity,
  )
  const panes = new T.InstancedMesh(
    new T.TetrahedronGeometry(0.72),
    new T.MeshStandardMaterial({
      metalness: 0.4,
      roughness: 0.13,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    }),
    capacity,
  )
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(0.64),
    new T.MeshBasicMaterial({
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
    capacity,
  )
  const { mist, fade } = billboards(capacity)
  const colors = {
    steel: 0x686969,
    smoke: 0x625953,
    glass: 0xcde4f1,
    concrete: 0x978677,
    dust: 0xb6a798,
    spray: 0xcfffff,
    spark: 0xffab58,
    bubble: 0xb3ffff,
  }
  const color = new T.Color(),
    up = new T.Vector3(0, 1, 0),
    velocity = new T.Vector3()
  const meshes = [solid, mist, panes, sparks]
  for (const m of meshes) {
    m.frustumCulled = false
    m.count = 0
    m.setColorAt(0, color)
    scene.add(m)
  }
  const ring = new T.Mesh(
    new T.RingGeometry(0.94, 1, 96),
    new T.MeshBasicMaterial({
      color: 0xeafcff,
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
    }),
  )
  ring.visible = false
  scene.add(ring)
  let wave = 0,
    maxRadius = 0,
    duration = 0
  function pressure(
    x: number,
    y: number,
    z: number,
    radius: number,
    life: number,
    axis: T.Vector3,
  ) {
    ring.position.set(x, y, z)
    ring.quaternion.setFromUnitVectors(velocity.set(0, 0, 1), axis)
    ring.visible = true
    maxRadius = radius
    wave = duration = life
  }

  let remainder = 0,
    wake = 0,
    supersonic = false
  function propulsion(dt: number, p: Player) {
    const mach = p.speed / (343 - 48 * clamp(p.y / 11000, 0, 1))
    if (!supersonic && mach >= 1) {
      pressure(p.x, p.y, p.z, 24, 0.65, new T.Vector3(p.vx, p.vy, p.vz).normalize())
      emit('spray', p.x, p.y, p.z, 52, 10)
    }
    supersonic = mach >= (supersonic ? 0.94 : 1)
    wake += dt
    if (wake < 0.04) return
    wake %= 0.04
    if (p.grounded) return
    if (p.y < 0) {
      if (p.speed > 1) emit('bubble', p.x, p.y - 0.72, p.z, 6, 3)
    } else if (!land(p.x, p.z)) {
      if (p.y < 3) emit('spray', p.x, 0.1, p.z, 4, 3 - p.y * 0.5)
    } else {
      const floor = terrainHeight(p.x, p.z)
      if (p.y - floor < 3.1 && Math.abs(p.vy) > 1) emit('dust', p.x, floor + 0.4, p.z, 1, 3)
    }
  }
  function tick(dt: number, camera: T.Camera, contact?: SecondaryContact, player?: Player) {
    if (player) propulsion(dt, player)
    if (ring.visible) {
      wave = Math.max(0, wave - dt)
      ring.scale.setScalar(maxRadius * (1 - (wave / duration) ** 2))
      ring.material.opacity = 0.57 * (wave / duration) ** 2
      ring.visible = wave > 0
    }
    remainder += dt
    while (remainder >= 1 / 120) {
      for (const q of pool) if (q.age < q.life) integrate(q, 1 / 120, contact)
      remainder -= 1 / 120
    }
    for (const m of meshes) m.count = 0
    for (const q of pool) {
      if (q.age >= q.life) continue
      const dust = q.kind === 'dust' || q.kind === 'smoke'
      const fog = dust || q.kind === 'spray' || q.kind === 'bubble'
      const mesh = fog ? mist : q.kind === 'spark' ? sparks : q.kind === 'glass' ? panes : solid
      const life = 1 - q.age / q.life
      const s = q.size * clamp((q.life - q.age) * 2, 0, 1)
      data.position.set(q.x, q.y, q.z)
      color.set(colors[q.kind]).multiplyScalar(0.86 + q.spin * 0.065)
      if (fog) {
        data.quaternion.copy(camera.quaternion)
        data.rotateZ(q.spin * (1 + 0.19 * q.age))
        data.scale.setScalar(dust ? q.size * (1.3 + 1.15 * q.age) : s * 2.4)
        fade.setX(mesh.count, dust ? life ** 2 * 0.35 : life * 0.83)
      } else if (mesh === sparks) {
        velocity.set(q.vx, q.vy, q.vz)
        data.scale.set(s, s + 0.025 * velocity.length(), s)
        data.quaternion.setFromUnitVectors(up, velocity.normalize())
        color.multiplyScalar(0.9 + 2.8 * life)
      } else {
        const t = q.sleep ? 1 : q.age
        data.rotation.set(t * q.spin, t * 0.63 * q.spin, q.spin)
        if (q.kind === 'steel') data.scale.set(s * 0.21, s * 0.18, s * 1.35)
        else if (q.kind === 'glass') data.scale.set(s * 0.66, s * 0.06, s * 1.6)
        else data.scale.set(s * 0.79, s * 0.64, s)
      }
      data.updateMatrix()
      mesh.setMatrixAt(mesh.count, data.matrix)
      mesh.setColorAt(mesh.count++, color)
    }
    for (const m of meshes) {
      m.visible = m.count > 0
      if (!m.visible) continue
      m.instanceMatrix.needsUpdate = true
      m.instanceColor!.needsUpdate = true
    }
    if (mist.count) fade.needsUpdate = true
  }
  function splash(p: Player, speed = p.speed) {
    const force = clamp(Math.abs(speed) * 0.22, 5, 44)
    emit('spray', p.x, 0.1, p.z, Math.round(force * 9), force)
    emit('bubble', p.x, -2, p.z, 90, force * 0.22)
    pressure(p.x, 0.08, p.z, force * 0.66, 1.45, up)
  }
  return {
    emit,
    tick,
    splash,
    clear() {
      for (const q of pool) q.age = q.life
      ring.visible = supersonic = false
      remainder = wake = 0
    },
  }
}
