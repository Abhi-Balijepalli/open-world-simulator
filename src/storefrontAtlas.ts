import * as T from 'three'
import { random } from './world.ts'

// Pixel coordinates on the one district atlas. The 640px glazing region also
// identifies the windows for sidewalk light spill. Nothing is loaded remotely.
export type Swatch = readonly [number, number, number, number]
export const trim: Swatch = [1984, 976, 64, 48]
export const linen: Swatch = [0, 976, 512, 48]
export const stripes: Swatch = [512, 976, 512, 48]
export const glassTile = (i: number, door = false): Swatch => [i * 256, door ? 320 : 0, 256, 320]
export const legend = (i: number): Swatch => [(i % 4) * 512, 640 + Math.floor(i / 4) * 84, 512, 84]
export const icon = (i: number): Swatch => [1024 + i * 60, 976, 60, 48]

// Original, fictional names. Two lobby panels are reserved for tower entries.
const signs = [
  ['SOUND COFFEE', 'S', '#193f39'],
  ['TIDELINE BOOKS', 'T', '#243446'],
  ['M  O  S  S', 'M', '#696950'],
  ['NO. 8    BAKERY', '8', '#71362d'],
  ['D O C K S I D E', 'D', '#18435b'],
  ['WEST   MARKET', 'W', '#7a4425'],
  ['ALDER  &  PINE', 'A', '#36312c'],
  ['ORCA   OPTICAL', 'O', '#204d5e'],
  ['DRIFT   RECORDS', 'D', '#452e39'],
  ['C E D A R', 'C', '#3b472e'],
  ['F E R R Y    B A R', 'F', '#292f38'],
  ['NORTHLINE  CYCLES', 'N', '#792925'],
  ['PIER   GALLERY', 'P', '#3a3b3b'],
  ['B A Y V I E W', 'B', '#254e56'],
  ['R E S I D E N C E S', 'R', '#302e2d'],
  ['T H E    P L A Z A', 'P', '#133c40'],
]

function artwork(c: CanvasRenderingContext2D) {
  const rand = random(79291)
  function rect(x: number, y: number, w: number, h: number, fill: string | CanvasGradient) {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  function grade(y: number, h: number, ...tones: string[]) {
    const g = c.createLinearGradient(0, y, 0, y + h)
    tones.forEach((tone, i) => g.addColorStop(i / (tones.length - 1), tone))
    return g
  }
  function label(s: string, x: number, y: number, size: number, width: number, serif = false) {
    c.fillStyle = '#fff4d8'
    c.textAlign = 'center'
    c.font = serif ? 'bold ' + size + 'px Georgia, serif' : '600 ' + size + 'px Arial, sans-serif'
    c.fillText(s, x, y, width)
  }
  function tile([x, y, w, h]: Swatch, paint: () => void) {
    c.save()
    c.translate(x, y)
    c.beginPath()
    c.rect(0, 0, w, h)
    c.clip()
    paint()
    c.restore()
  }
  for (let i = 0; i < 16; i++) {
    const door = i >= 8
    tile(glassTile(i % 8, door), () => {
      // Recessed display wall, pendants, merchandise, tables and chairs.
      const style = i % 8
      const cool = style === 1 || style >= 5
      rect(0, 0, 256, 320, grade(0, 320, '#131418', cool ? '#b4c3bc' : '#edb678', '#3d2418'))
      rect(0, 0, 256, 70, '#1e1819')
      for (let y = 15; y < 63; y += 14) rect(0, y, 256, 3, '#100c0d')
      rect(0, 216, 256, 104, grade(216, 104, '#704e35', '#1c1817'))
      if (style === 1 || style === 3) {
        for (let x = -19; x < 256; x += 91) {
          rect(x, 95, 85, 123, '#32251e')
          for (let y = 121; y < 216; y += 30) {
            for (let u = x + 4; u < x + 78; u += 4 + rand() * 6) {
              const hue = Math.floor(rand() * 52)
              rect(
                u,
                y,
                3 + rand() * 4,
                -10 - rand() * 14,
                'hsl(' + hue + ' 31% ' + (20 + rand() * 58) + '%)',
              )
            }
            rect(x, y, 85, 3, '#926748')
          }
        }
      } else if (style === 5 || style === 7) {
        // Lobby screens and vertical metal blinds.
        for (let x = -15; x < 256; x += 65) {
          rect(x, 70, 5, 146, '#343638')
          rect(x + 4, 70, 2, 146, '#9c9690')
          rect(x + 8, 74, 53, 142, grade(74, 142, '#28333b', '#a1adaa', '#405462'))
        }
      } else {
        for (let x = -27; x < 256; x += 114) {
          rect(x, 101, 83, 69, '#463429')
          rect(x + 3, 104, 77, 63, '#dcb78a')
          rect(x + 8, 109, 67, 53, cool ? '#556661' : '#754432')
          rect(x + 22, 120, 39, 31, '#3c352b')
        }
      }
      for (let x = 24 + rand() * 62; x < 256; x += 106 + rand() * 60) {
        const y = 64 + rand() * 32
        const lamp = c.createRadialGradient(x, y, 3, x, y, 66)
        lamp.addColorStop(0, '#fffbd8')
        lamp.addColorStop(1, '#ffd48700')
        rect(x - 66, y - 66, 132, 132, lamp)
        rect(x - 1, 0, 2, y, '#332222')
        rect(x - 7, y - 10, 14, 11, '#534133')
        rect(x - 15, y - 4, 30, 4, '#2c2322')
        rect(x - 12, y, 24, 4, '#fffcd5')
      }
      if (style === 0 || style === 2) {
        for (const x of [0, 155]) {
          rect(x, 196, 104, 7, '#211a17')
          rect(x + 47, 203, 9, 62, '#25201e')
          for (const u of [x - 8, x + 80]) {
            rect(u, 173, 38, 8, '#392823')
            rect(u, 220, 38, 6, '#251a17')
            for (const k of [u, u + 34]) rect(k, 178, 4, 91, '#251a17')
          }
        }
      } else if (style === 4 || style === 5) {
        // Stock the front shelf with planters against the back wall.
        for (let n = 0; n < 4; n++) {
          const x = n * 74 + 14,
            y = 246 - rand() * 32
          rect(x - 12, y - 19, 24, 33, '#73442f')
          rect(x - 16, y - 21, 32, 6, '#99502b')
          c.strokeStyle = '#34452a'
          c.lineWidth = 2
          c.beginPath()
          c.moveTo(x, y - 21)
          c.lineTo(x, y - 82)
          c.stroke()
          for (let k = 0; k < 21; k++) {
            const lx = x + (rand() - 0.5) * 50,
              ly = y - 39 - rand() * 51
            c.beginPath()
            c.moveTo(x, ly + 18)
            c.lineTo(lx, ly)
            c.stroke()
            c.fillStyle = k % 2 ? '#283e25' : '#44512a'
            c.beginPath()
            c.ellipse(
              lx,
              ly,
              5 + rand() * 3,
              10 + rand() * 10,
              (rand() - 0.5) * 2.7,
              0,
              Math.PI * 2,
            )
            c.fill()
          }
        }
        rect(0, 248, 256, 32, '#232423')
      } else {
        rect(0, 185, 256, 88, '#352822')
        rect(0, 181, 256, 6, '#170f0c')
        for (let u = 0; u < 256; u += 6) rect(u, 188, 2, 84, '#241916')
        rect(0, 188, 256, 2, '#f7cc8c')
      }
      // A cool reflection at grazing height. Dark edges separate the glass
      // from the warm back wall even on the building's sunlit side.
      rect(0, 0, 256, 320, grade(0, 320, '#172333f6', '#69869742', '#17212c48', '#0d1621c9'))
      for (let x = -10; x < 256; x += 52) rect(x, 0, 33, 320, '#afc7d417')
      const glare = c.createLinearGradient(0, 0, 256, 134)
      glare.addColorStop(0, '#8eabb400')
      glare.addColorStop(0.5, '#a8c7de18')
      glare.addColorStop(0.52, '#cae4f402')
      glare.addColorStop(0.6, '#cae4f422')
      glare.addColorStop(0.61, '#cae4f400')
      rect(0, 0, 256, 320, glare)
      if (style === 6) rect(0, 0, 256, 320, '#0d1b28bb')
      if (style === 7 || style === 5) {
        const stop = style === 7 ? 212 : 95
        for (let y = 10; y < stop; y += 6) {
          rect(0, y, 256, 3, '#c2c6bea0')
          rect(0, y + 3, 256, 2, '#060a10a6')
        }
      } else if (style === 2) {
        rect(0, 68, 256, 252, '#632e1832')
      }
      const shade = c.createLinearGradient(0, 0, 256, 0)
      for (const k of [0, 0.08, 0.92, 1])
        shade.addColorStop(k, k === 0 || k === 1 ? '#090b13cf' : '#080b1300')
      rect(0, 0, 256, 320, shade)
      const bar = door ? 52 : 42
      rect(0, 0, 256, bar, '#101b2f55')
      rect(0, bar, 256, 7, '#171d21')
      rect(0, bar, 256, 1.5, '#92999a')
      for (const x of [0, 250]) rect(x, 0, 6, 320, '#131922')
      if (i === 14) {
        // A single residential timber door with a central, divided light.
        for (const x of [0, 226]) rect(x, 0, 30, 320, '#bcb6a6')
        rect(0, 0, 256, 23, '#ddd3bd')
        rect(0, 293, 256, 27, '#797a78')
        rect(30, 22, 196, 271, '#12181b')
        rect(38, 32, 180, 260, '#394547')
        rect(56, 47, 143, 95, grade(47, 95, '#2d3646', '#9a9f97'))
        for (const x of [99, 149]) rect(x, 47, 5, 95, '#384245')
        rect(56, 91, 143, 6, '#384245')
        for (const x of [59, 134]) {
          rect(x, 165, 62, 106, '#263435')
          rect(x + 5, 170, 52, 96, '#424d4e')
        }
        rect(199, 156, 9, 21, '#d5ac74')
      } else if (door) {
        for (const x of [0, 122, 244]) {
          rect(x, 0, 12, 320, '#20272a')
          rect(x, 0, 2, 320, '#686e70')
        }
        rect(0, 287, 256, 33, '#20262a')
        rect(0, 287, 256, 2, '#838988')
        if (i < 14) {
          rect(26, 124, 65, 38, '#131b20')
          label('OPEN', 59, 142, 15, 55)
          label('08  –  19', 59, 154, 8, 50)
        }
        label(String(115 + i * 73), 65, 36, 24, 95)
        for (const x of [108, 148]) {
          rect(x - 4, 148, 6, 61, '#101215')
          rect(x - 3, 148, 3, 61, '#ded3b9')
        }
      }
    })
    const [name, letter, background] = signs[i]
    tile(legend(i), () => {
      rect(0, 0, 512, 84, background)
      if (i % 3 !== 1) for (const y of [7, 75]) rect(6, y, 500, 1.5, '#d0b490')
      label(name, 256, 57, i % 3 === 2 ? 38 : 43, 466, i % 2 === 0)
    })
    tile(icon(i), () => {
      rect(0, 0, 60, 48, background)
      label(letter, 30, 36, 35, 43, true)
    })
  }
  for (const cloth of [linen, stripes]) {
    tile(cloth, () => {
      rect(0, 0, 512, 48, grade(0, 48, '#807d75', '#ebeade', '#fffef8'))
      for (let x = 0; x < 512; x += 32) {
        rect(x, 0, 1.5, 48, '#55473350')
        if (cloth === stripes) rect(x, 0, 14, 48, '#443737ac')
      }
    })
  }
  tile(trim, () => rect(0, 0, 64, 48, '#fff'))
}

export function storefrontMaterial() {
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = 1024
  artwork(canvas.getContext('2d')!)
  const glow = document.createElement('canvas')
  glow.width = 1024
  glow.height = 512
  const c = glow.getContext('2d')!
  // No emission on metal frames, thresholds and fabric.
  c.drawImage(canvas, 0, 0, 2048, 976, 0, 0, 1024, 488)
  c.drawImage(canvas, 1024, 976, 960, 48, 512, 488, 480, 24)
  // The residential tile is dim. Keep the illuminated side panes richer
  // than the neighboring blinds, and retain dark metal and timber edges.
  for (const [column, alpha] of [
    [1, 0.16],
    [3, 0.12],
    [5, 0.24],
    [6, 0.66],
    [7, 0.29],
  ]) {
    c.fillStyle = 'rgba(0,0,0,' + alpha + ')'
    c.fillRect(column * 128, 0, 128, 320)
  }
  const map = new T.CanvasTexture(canvas)
  const emissiveMap = new T.CanvasTexture(glow)
  map.colorSpace = emissiveMap.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  emissiveMap.anisotropy = 4
  return new T.MeshStandardMaterial({
    name: 'Street fronts',
    map,
    emissiveMap,
    emissive: new T.Color(0.76, 0.69, 0.56),
    vertexColors: true,
    flatShading: true,
    metalness: 0.18,
    roughness: 0.46,
  })
}
