import * as T from 'three'
import { random } from './world.ts'

// Both the procedural painters and the building UVs work in meters.
// Cache these materials at the batch level, so the cost is per style.
function tile(width: number, seed: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 768
  const c = canvas.getContext('2d')!
  const rand = random(seed)
  const scale = canvas.width / width
  c.scale(scale, scale)
  function fill(color: string | CanvasGradient, x: number, y: number, w: number, h: number) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function ramp(y: number, h: number, ...colors: string[]) {
    const gradient = c.createLinearGradient(0, y, 0, y + h)
    colors.forEach((v, i) => gradient.addColorStop(i / (colors.length - 1), v))
    return gradient
  }
  function finish() {
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(1 / width, 1 / width)
    map.anisotropy = 4
    return new T.MeshLambertMaterial({ map })
  }
  return { fill, ramp, c, rand, finish }
}

// 0 curtain wall, 1 apartments, 2 office, 3 brick masonry.
export function facade(style: number): T.MeshLambertMaterial {
  const { fill, ramp, rand, finish } = tile(16, 913 + style * 41)
  const glass = style === 0,
    housing = style === 1,
    office = style === 2
  const floors = housing ? 5 : 4
  const bays = glass ? 10 : office ? 8 : housing ? 4 : 6
  const floor = 16 / floors,
    span = 16 / bays
  fill(glass ? '#435b66' : office ? '#bdb7ac' : housing ? '#d8cbb8' : '#be9681', 0, 0, 16, 16)
  if (style === 3) {
    const brick = ['#975647', '#a06450', '#995e49', '#894d41', '#aa6f5a']
    for (let row = 0; row < 192; row++) {
      for (let col = -1; col < 64; col++) {
        fill(
          brick[Math.floor(rand() * brick.length)],
          col * 0.25 + (row % 2) * 0.125,
          row / 12,
          0.237,
          0.072,
        )
      }
    }
  }
  function pane(x: number, y: number, w: number, h: number) {
    const warm = rand() < 0.073
    const tint = warm
      ? ['#866345', '#edbf85', '#a77e54']
      : glass
        ? ['#53748b', '#96b3bf', '#436177', '#344b59']
        : ['#354455', '#697d88', '#3a4a56', '#293642']
    fill('#222f37', x - 0.075, y - 0.075, w + 0.15, h + 0.15)
    fill(ramp(y, h, ...tint), x, y, w, h)
    // Reflected neighboring silhouettes, blinds, curtain folds and interior lights.
    const skyline = h * (0.51 + rand() * 0.25)
    fill('#1827344d', x, y + skyline, w, h - skyline)
    fill('#17253344', x + w * 0.65, y + skyline - h * 0.06, w * 0.34, h * 0.06)
    if (rand() < 0.35) {
      const shade = h * (0.14 + rand() * 0.76)
      fill(warm ? '#fdd99585' : '#ced1c174', x, y, w, shade)
      for (let i = 0.06; i < shade; i += 0.066) fill('#00000017', x, y + i, w, 0.022)
    }
    if (housing) {
      for (let i = 0; i < 3; i++) fill('#fff4d340', x + 0.06 * i, y, 0.043, h)
    }
    if (rand() < 0.18) fill('#ffe7bbcc', x + w * 0.19, y + h * 0.17, w * 0.51, 0.045)
    fill(rand() > 0.5 ? '#ffffff0f' : '#0000001f', x, y, w, h)
    fill('#070d1960', x, y, w, 0.08)
    fill('#ffffff66', x - 0.032, y, 0.027, h)
    fill('#101820a1', x + w - 0.052, y, 0.052, h)
    fill('#ffffff7a', x - 0.05, y + h + 0.065, w + 0.1, 0.035)
  }
  for (let row = 0; row < floors; row++) {
    const y = row * floor
    fill(ramp(y, 0.46, '#090e18a0', '#00000000'), 0, y, 16, 0.46)
    if (glass || office) {
      fill('#30434e', 0, y + 0.42, 16, 2.81)
      fill('#e1dad1', 0, y + 0.35, 16, 0.05)
      fill('#142638', 0, y + 3.24, 16, 0.073)
      for (let i = 0; i < bays; i++) {
        const x = span * i
        pane(x + 0.068, y + 0.56, span - 0.136, 2.49)
        fill(glass ? '#273e4c' : '#b8aea0', x, y, glass ? 0.08 : 0.16, floor)
        fill('#e2e6de', x, y, 0.031, floor)
        if (office && i % 2 === 0) {
          fill('#ded7ca', x, y, 0.31, floor)
          fill('#0e152040', x + 0.31, y, 0.09, floor)
        }
      }
    } else
      for (let i = 0; i < bays; i++) {
        const x = span * i
        if (housing) {
          fill(i % 2 ? '#c2b19a' : '#565856', x, y, span, floor)
          fill('#3f3936', x, y, 0.049, floor)
          pane(x + 0.55, y + 0.48, 1.42, 2.05)
          pane(x + 2.1, y + 0.48, 1.32, 2.05)
          if (i % 2 === 0) {
            fill('#090d1980', x + 0.1, y + 2.65, 3.8, 0.53)
            for (let j = 0; j < 20; j++) fill('#22272a', x + 0.2 + j * 0.185, y + 1.64, 0.04, 0.96)
            fill('#363737', x + 0.16, y + 1.59, 3.68, 0.08)
            fill('#ece3d2', x + 0.1, y + 2.57, 3.8, 0.18)
          }
        } else {
          const w = span - 1
          fill('#582f27', x + 0.4, y + 0.46, w + 0.25, 2.71)
          fill('#e4c9a3', x + 0.36, y + 0.43, w + 0.29, 0.22)
          pane(x + 0.52, y + 0.76, w, 2.15)
          fill('#36332f', x + 0.52, y + 1.5, w, 0.084)
          fill('#34322f', x + 0.5 + w * 0.5, y + 0.76, 0.078, 2.15)
          fill('#522f2c99', x + 0.36, y + 3.16, w + 0.3, 0.21)
          fill('#d2bba0', x + 0.35, y + 3.05, w + 0.3, 0.15)
        }
      }
    fill('#ffffff5c', 0, y + floor - 0.09, 16, 0.052)
  }
  return finish()
}

export function roofMaterial(): T.MeshLambertMaterial {
  const { fill, ramp, c, rand, finish } = tile(24, 814)
  fill('#938e83', 0, 0, 24, 24)
  for (let i = 0; i < 16; i++) {
    fill(i % 3 ? '#ffffff09' : '#00000008', i * 1.5, 0, 1.5, 24)
    fill('#3f403c69', i * 1.5, 0, 0.038, 24)
    fill('#e6ded469', i * 1.5 + 0.038, 0, 0.037, 24)
    fill('#34353555', i * 1.5, rand() * 20, 1.5, 0.044)
  }
  for (let i = 0; i < 4500; i++)
    fill(rand() < 0.5 ? '#ffffff10' : '#0000000f', rand() * 24, rand() * 24, 0.085, 0.08)
  // Flashed ducts and twin condenser units on raised service pads.
  for (let i = 0; i < 3; i++) {
    const x = 9.4 + i * 0.34
    fill('#35363277', x + 0.1, 8, 0.26, 8)
    fill('#d8d8d3', x, 8, 0.19, 8)
    fill('#73716b', x + 0.13, 8, 0.06, 8)
  }
  for (const [x, y] of [
    [7.5, 4],
    [8.6, 15.7],
  ]) {
    fill('#34332e63', x + 0.88, y - 0.52, 5, 3.3)
    fill('#444743', x - 0.13, y - 0.12, 5.26, 3.3)
    fill(ramp(y, 3, '#999890', '#c8c5b7', '#dfddd4'), x, y, 5, 3)
    fill('#646863', x + 0.14, y + 0.15, 4.72, 0.17)
    for (const offset of [1.32, 3.68]) {
      c.save()
      c.translate(x + offset, y + 1.64)
      for (const [r, color] of [
        [1.07, '#f4eedf'],
        [0.99, '#555957'],
        [0.85, '#2e3333'],
        [0.24, '#cfcec4'],
      ] as const) {
        c.fillStyle = color
        c.beginPath()
        c.arc(0, 0, r, 0, 2 * Math.PI)
        c.fill()
      }
      for (let j = 0; j < 18; j++) {
        c.rotate(Math.PI / 9)
        fill('#929790', 0.22, 0, 0.74, 0.046)
      }
      c.restore()
    }
  }
  for (let i = 0; i < 3; i++) {
    const y = 7 + i * 3
    fill('#38363066', 17.2, y - 0.18, 2, 1.8)
    fill('#ede6d4', 17, y, 2, 1.8)
    fill(ramp(y, 1.8, '#567585', '#b5c8c6'), 17.1, y + 0.1, 1.8, 1.6)
    fill('#fffbee', 17.95, y, 0.1, 1.8)
  }
  return finish()
}
