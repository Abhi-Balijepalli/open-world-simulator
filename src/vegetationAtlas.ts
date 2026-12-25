import * as T from 'three'
import { random } from './world'

// The six tiles are drawn once. Their alpha outlines survive all LODs and are
// also used when Three renders the sun's shadow map.
export function foliageAtlas() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size * 3
  canvas.height = size * 2
  const c = canvas.getContext('2d')!
  const rnd = random(4217)
  const tint = (level: number) =>
    'rgb(' +
    Math.round(level * 0.98) +
    ' ' +
    Math.round(level) +
    ' ' +
    Math.round(level * 0.91) +
    ')'
  const cell = (index: number, draw: () => void) => {
    c.save()
    c.translate((index % 3) * size, Math.floor(index / 3) * size)
    c.beginPath()
    c.rect(3, 3, size - 6, size - 6)
    c.clip()
    draw()
    c.restore()
  }
  function stroke(x: number, y: number, dx: number, dy: number, width: number, color: string) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + dx, y + dy)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  // Five-lobed leaf, with an offset lighter half along its central vein.
  const blade = new Path2D(
    'M0 0 L-5 -4 L-9 -4 L-7 -8 L-13 -13 L-6 -12 L-6 -18 L-3 -16 L0 -24 L3 -16 L7 -18 L6 -12 L13 -13 L8 -8 L9 -4 L5 -4 Z',
  )
  const ridge = new Path2D('M0 0 L0 -23 L3 -14 L6 -16 L5 -10 L10 -11 L5 -5 Z')
  // Five branches with alternating lateral shoots. Each leaf has a short
  // petiole tied to one of those shoots, leaving real sky gaps between them.
  function mapleSprig() {
    const vein = new Path2D('M0 0 L0 -19 M0 -6 L-9 -11 M0 -6 L9 -11')
    for (let j = 0; j < 5; j++) {
      const dx = (j - 2) * 82 + rnd() * 24 - 12
      const dy = -412 + Math.abs(j - 2) * 66 + rnd() * 32
      stroke(256, 490, dx, dy, 3.7, '#93836c')
      for (let k = 0; k < 10; k++) {
        const t = 0.18 + k * 0.081
        const x = 256 + dx * t,
          y = 490 + dy * t
        const side = k % 2 ? -1 : 1
        const a = Math.atan2(dy, dx) + side * (0.69 + rnd() * 0.64)
        const span = (42 + 64 * rnd()) * (1 - t * 0.26) * (side * dx > 110 ? 0.62 : 1)
        const sx = span * Math.cos(a),
          sy = span * Math.sin(a)
        stroke(x, y, sx, sy, 2.1, '#a49772')
        const light = 136 + 41 * t + 52 * rnd()
        for (let i = 0; i < 10; i++) {
          const u = 0.12 + 0.095 * i
          const theta = a + (i % 2 ? 1 : -1) * (0.43 + rnd() * 1.47)
          const size = 0.64 + 0.65 * rnd()
          c.save()
          c.translate(x + sx * u, y + sy * u)
          c.rotate(theta + Math.PI * 0.5)
          stroke(0, 0, 0, -9, 1.2, '#aca378')
          c.translate(0, -8)
          c.scale(size * (0.48 + rnd() * 0.65), size)
          c.fillStyle = tint(light + (rnd() - 0.5) * 82)
          c.fill(blade)
          c.fillStyle = 'rgba(255,250,181,.21)'
          c.fill(ridge)
          c.strokeStyle = 'rgba(255,235,174,.39)'
          c.lineWidth = 0.86
          c.stroke(vein)
          c.restore()
        }
      }
    }
  }
  function maple(count: number) {
    for (let j = 0; j < count; j++) {
      const a = j * 2.4,
        r = Math.sqrt(rnd())
      const x = 256 + 153 * Math.cos(a) * r
      const y = 254 + 156 * Math.sin(a) * r
      const luminance = 133 + rnd() * 57 + 36 * (1 - y / 512)
      for (let k = 0; k < 31; k++) {
        const angle = rnd() * 6.28,
          radius = Math.sqrt(rnd()) * 53
        const leafSize = 0.56 * (0.55 + rnd())
        c.save()
        c.translate(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)
        c.rotate(angle + 1.6 + (rnd() - 0.5) * 1.4)
        c.scale(leafSize, leafSize * (0.35 + rnd() * 0.85))
        c.fillStyle = tint(luminance + (rnd() - 0.44) * 105)
        c.fill(blade)
        c.fillStyle = 'rgba(255,250,181,.23)'
        c.fill(ridge)
        c.restore()
      }
    }
  }
  function spray(x: number, y: number, angle: number, length: number, level: number) {
    const dx = Math.cos(angle),
      dy = Math.sin(angle)
    stroke(x, y, dx * length, dy * length, 2.5, '#888371')
    for (let i = 0; i < length * 0.68; i++) {
      const t = i / (length * 0.68),
        scale = (10 + 10 * rnd()) * (1 - t * 0.66)
      const a = angle + (i % 2 ? 1 : -1) * (0.32 + rnd() * 0.94)
      stroke(
        x + t * length * dx,
        y + t * length * dy,
        scale * Math.cos(a),
        scale * Math.sin(a),
        1 + rnd() * 2,
        tint(level + rnd() * 86),
      )
    }
  }
  cell(0, mapleSprig)
  cell(1, () => {
    // Paired drooping spray fans on a fir branch.
    for (let j = 0; j < 7; j++) {
      const dx = (j - 3) * 54
      const dy = -445 + Math.abs(j - 3) * 61 + rnd() * 42
      stroke(256, 490, dx, dy, 5, '#756b58')
      for (let i = 0; i < 48; i++) {
        const t = i / 48
        spray(
          256 + dx * t,
          490 + dy * t,
          Math.atan2(dy, dx) + (i % 2 ? 1 : -1) * (0.56 + rnd() * 0.7),
          12 + 58 * (1 - t) + rnd() * 18,
          118 + 57 * t,
        )
      }
    }
  })
  cell(2, () => {
    c.fillStyle = '#908170'
    c.fillRect(0, 0, size, size)
    // Larger plates of outer bark under the narrower fissures.
    const relief = random(5621)
    for (let i = 0; i < 370; i++) {
      const x = size * relief(),
        y = size * relief()
      const width = 4 + relief() * 18
      const h = 18 + relief() * 72
      c.fillStyle = relief() < 0.42 ? '#452f2474' : '#bcb79370'
      c.beginPath()
      c.ellipse(x, y, width, h, 0.28 * relief() - 0.14, 0, 6.28)
      c.fill()
    }
    for (let i = 0; i < 6500; i++) {
      const x = rnd() * size,
        y = rnd() * size,
        len = 5 + rnd() * 49
      const lean = 4 * Math.sin(x * 0.072 + y * 0.04)
      stroke(x, y, lean, len, rnd() * 5, rnd() > 0.58 ? '#2c1b1960' : '#ecdda330')
      if (i % 8 === 0) stroke(x + 2, y, lean, len, 0.9, '#f2ece667')
    }
    // Pale lichen blooms break up long vertical bark fissures. A separate
    // seed keeps the foliage tiles independent of bark detail.
    for (let i = 0; i < 46; i++) {
      const x = size * relief(),
        y = size * relief()
      const span = 4 + relief() * 16
      for (let j = 0; j < 46; j++) {
        const theta = relief() * Math.PI * 2
        const r = span * relief()
        c.fillStyle = relief() > 0.53 ? '#9aab783d' : '#ced2b347'
        c.beginPath()
        c.arc(
          x + Math.cos(theta) * r,
          y + Math.sin(theta) * r * 1.2,
          0.5 + relief() * 3,
          0,
          Math.PI * 2,
        )
        c.fill()
      }
    }
  })
  cell(3, () => maple(120))
  cell(4, () => {
    for (let i = 0; i < 51; i++) {
      const t = i / 51
      for (const side of [-1, 1]) {
        const span = (166 * (1 - t) + 18) * (0.48 + rnd() * 0.58)
        const y = 410 - t * 370
        const slope = 0.54 + rnd() * 0.45
        for (let k = 0; k < 30; k++) {
          const u = k / 30
          spray(
            256 + side * span * u,
            y + span * slope * (u * u * 0.27 + u * 0.2),
            (side === 1 ? 0 : Math.PI) + side * (rnd() - 0.56) * 1.93,
            8 + span * 0.22 + rnd() * 12,
            105 + 74 * t + rnd() * 34,
          )
        }
      }
    }
  })
  cell(5, () => {
    for (let i = 0; i < 420; i++) {
      const x = 248 + (rnd() - 0.5) * 340,
        h = (52 + 338 * rnd()) * (1 - Math.abs(x - 248) * 0.0017)
      const bend = (x - 248) * 0.25 + (rnd() - 0.5) * 75
      c.beginPath()
      c.moveTo(x, 496)
      c.quadraticCurveTo(x + bend * 0.2, 496 - h * 0.8, x + bend, 496 - h)
      c.quadraticCurveTo(x + bend * 0.2 + 9, 496 - h * 0.75, x + 6, 496)
      c.fillStyle = tint(120 + rnd() * 128)
      c.fill()
    }
  })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
