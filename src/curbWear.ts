import * as T from 'three'
import { random } from './world'
import { offset, type Patch } from './curbClutter'
import { pavementHeight } from './urbanSurface'

// Broken oil rings, grit, fragments of bark and the scuffs left by wheels.
// Four variants share an atlas. Surface dirt stays put when exhaust lifts
// paper and leaves. All dimensions in this function are atlas pixels.
function wearMap() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  const rand = random(51934)
  const tau = Math.PI * 2
  for (let variant = 0; variant < 4; variant++) {
    c.save()
    c.translate((variant % 2) * 512 + 256, Math.floor(variant / 2) * 512 + 256)
    c.scale(1, 2)
    const bin = variant < 2
    const pieces = bin ? 31 : 15
    for (let i = 0; i < pieces; i++) {
      const x = (rand() + rand() - 1) * 194,
        y = (rand() + rand() - 1) * 85
      const s = 10 + rand() ** 2 * (bin ? 76 : 51)
      const stain = c.createRadialGradient(x, y, 0, x, y, s)
      stain.addColorStop(0, 'rgba(29,18,10,.24)')
      stain.addColorStop(0.65, 'rgba(28,20,16,.1)')
      stain.addColorStop(1, 'rgba(15,12,6,0)')
      c.fillStyle = stain
      c.fillRect(x - s, y - s, s * 2, s * 2)
      for (let k = 0; k < 66; k++) {
        const r = rand() * s * 1.35,
          t = rand() * tau
        c.fillStyle = rand() < 0.8 ? '#190f0c52' : '#281b15a6'
        c.beginPath()
        c.ellipse(
          x + r * Math.cos(t),
          y + 0.67 * r * Math.sin(t),
          0.42 + rand() ** 4 * 2.8,
          0.24 + rand() ** 4 * 1.5,
          t,
          0,
          tau,
        )
        c.fill()
      }
    }
    if (bin) {
      for (let k = 0; k < 16; k++) {
        const x = (rand() - 0.5) * 274,
          y = (rand() - 0.5) * 98,
          d = rand() * 3.1
        c.strokeStyle = '#190f0b43'
        c.lineWidth = 0.5 + rand() * 2.3
        c.beginPath()
        c.arc(x, y, rand() * 34 + 5, d, d + rand() * 0.94)
        c.stroke()
      }
    }
    for (let i = 0; i < 96; i++) {
      const x = (rand() - 0.5) * 430,
        y = (rand() + rand() - 1) * 101
      const r = 0.7 + rand() ** 3 * 3.1
      c.save()
      c.translate(x, y)
      c.rotate(rand() * tau)
      c.fillStyle = ['#7463539e', '#9279508f', '#413024b1', '#1b120ab0', '#120f0de5'][i % 5]
      c.beginPath()
      c.moveTo(-r, 0.2 * r)
      c.lineTo(r * 0.6, r * 0.43)
      c.lineTo(r, -r * 0.43)
      c.lineTo(-r * 0.91, -r * 0.29)
      c.fill()
      c.restore()
    }
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// Keep the narrow patches flush on Seattle's sloped, triangulated paving.
// Rebuild the single visible batch on block changes, never per physics step.
export function curbWear(scene: T.Scene) {
  const count = 80,
    cols = 6,
    rows = 3,
    n = (cols + 1) * (rows + 1)
  const positions = new T.BufferAttribute(new Float32Array(count * n * 3), 3)
  const uv = new T.BufferAttribute(new Float32Array(count * n * 2), 2)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', positions)
  geometry.setAttribute('uv', uv)
  // The native scene material also expects a normal for unlit overlays.
  const normals = new T.BufferAttribute(new Float32Array(count * n * 3), 3)
  for (let i = 0; i < normals.count; i++) normals.setY(i, 1)
  geometry.setAttribute('normal', normals)
  const ix: number[] = []
  for (let slot = 0; slot < count; slot++)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = slot * n + j * (cols + 1) + i,
          b = a + cols + 1
        ix.push(a, b, a + 1, b, b + 1, a + 1)
      }
  geometry.setIndex(ix)
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      map: wearMap(),
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  )
  mesh.frustumCulled = false
  mesh.name = 'Curb wear'
  scene.add(mesh)
  return (areas: readonly Patch[]) => {
    let used = 0
    for (const p of areas) {
      if (used === count) break
      const full = p.source === 'service',
        small = !p.cargo.length
      const tile = (full ? 0 : 2) + (p.seed & 1)
      const width = full ? 3.9 : small ? 2.25 : 2.86,
        depth = full ? 1.6 : small ? 0.68 : 1.18
      const shift = p.source === 'grate' ? 0.57 : full ? 0.14 : small ? 0.45 : 0.04
      const start = used * n
      const y0 = pavementHeight(p.x - p.dz * shift, p.z + p.dx * shift)
      let fit = true
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= cols; i++) {
          const u = i / cols,
            v = j / rows
          const k = start + j * (cols + 1) + i
          const q = offset(p, (u - 0.5) * width, (v - 0.5) * depth + shift)
          const y = pavementHeight(q.x, q.z)
          if (Math.abs(y - y0) > 0.19) fit = false
          positions.setXYZ(k, q.x, y + 0.002, q.z)
          uv.setXY(
            k,
            ((tile % 2) + 0.01 + (p.seed & 4 ? u : 1 - u) * 0.98) / 2,
            (Math.floor(tile / 2) + 0.01 + v * 0.98) / 2,
          )
        }
      if (fit) used++
    }
    mesh.visible = used > 0
    geometry.setDrawRange(0, used * cols * rows * 6)
    if (used)
      for (const a of [positions, uv]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, used * n * a.itemSize)
        a.needsUpdate = true
      }
  }
}
