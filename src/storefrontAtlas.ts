import * as T from 'three'
import { worldTextures } from './worldTextures.ts'

// Pixel coordinates on the one district atlas. The 640px glazing region also
// identifies the windows for sidewalk light spill. Nothing is loaded remotely.
export type Swatch = readonly [number, number, number, number]
export const trim: Swatch = [1984, 976, 64, 48]
export const linen: Swatch = [0, 976, 512, 48]
export const stripes: Swatch = [512, 976, 512, 48]
// Reserved end of the third glyph row, beyond the last character.
export const aggregate: Swatch = [1152, 920, 512, 56]
export const kickPlate: Swatch = [1664, 920, 256, 56]
export const lantern: Swatch = [1920, 920, 64, 56]
export const vent: Swatch = [1984, 920, 64, 56]
export const glassTile = (i: number, door = false): Swatch => [i * 256, door ? 320 : 0, 256, 320]
export const legend = (i: number): Swatch => [(i % 8) * 256, 640 + Math.floor(i / 8) * 84, 256, 84]
export const icon = (i: number): Swatch => [1024 + i * 60, 976, 60, 48]

// The final three 56px rows carry uppercase letters and punctuation. Compose
// thousands of different names in the same culled draw as the shop glass.
const letters =
  " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789&'-.,+()!#%/:~ºÀÂÃÄÅÈÉÊÍÐÑÓÔÖØÜČŌŠƏƠẮỞ’∙參材茸藥行"
export function glyph(char: string) {
  const i = Math.max(0, letters.indexOf(char))
  const width = " I!.,'’∙:".includes(char) ? 19 : 'MW%參材茸藥行'.includes(char) ? 48 : 34
  const tile: Swatch = [(i % 32) * 64 + 32 - width / 2, 808 + Math.floor(i / 32) * 56, width, 56]
  return { tile, width }
}
// Unidentified units use generic shop categories. The two final panels are lobbies.
const signs = [
  ['C O F F E E', 'C', '#193f39'],
  ['B O O K S', 'B', '#243446'],
  ['F L O W E R S', 'F', '#696950'],
  ['B A K E R Y', 'B', '#71362d'],
  ['T A V E R N', 'T', '#18435b'],
  ['M A R K E T', 'M', '#7a4425'],
  ['H O M E', 'H', '#36312c'],
  ['O P T I C A L', 'O', '#204d5e'],
  ['R E C O R D S', 'R', '#452e39'],
  ['S T U D I O', 'S', '#3b472e'],
  ['B A R', 'B', '#292f38'],
  ['C Y C L E S', 'C', '#792925'],
  ['G A L L E R Y', 'G', '#3a3b3b'],
  ['L O B B Y', 'L', '#254e56'],
  ['R E S I D E N C E S', 'R', '#302e2d'],
  ['T H E    P L A Z A', 'P', '#133c40'],
]

function artwork(c: CanvasRenderingContext2D, rooms?: CanvasImageSource) {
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
      // A single Cycles strip supplies both display and entrance views.
      // Mirror the deeper entrance and leave the lettering on the glass.
      // The gradient doubles as a fallback if the image is unavailable.
      const style = i % 8
      if (rooms) {
        c.save()
        if (door) {
          c.translate(256, 0)
          c.scale(-1, 1)
        }
        // Leave a clear path through the double doors. Use the set-back
        // tables and reception desk instead of a table or plant at the sill.
        const room = door && style === 0 ? 2 : door && style === 4 ? 7 : style
        c.drawImage(rooms, room * 256, 0, 256, 320, 0, 0, 256, 320)
        c.restore()
      } else rect(0, 0, 256, 320, grade(0, 320, '#122236', '#8a8274', '#141910'))
      // Let the moving district reflection provide the highlights. The
      // transom and wall returns still occlude light near the frame.
      rect(0, 0, 256, 320, grade(0, 320, '#112133ca', '#283c4a16', '#0d182433', '#07121da0'))
      if (door) rect(0, 0, 256, 320, '#0e1b2942')
      if (style === 7 || style === 5) {
        const stop = style === 7 ? 87 : 44
        for (let y = 10; y < stop; y += 6) {
          rect(0, y, 256, 3, '#c2c6bea0')
          rect(0, y + 3, 256, 2, '#060a10a6')
        }
      } else if (style === 2) {
        rect(0, 68, 256, 252, '#632e1815')
      }
      const shade = c.createLinearGradient(0, 0, 256, 0)
      for (const k of [0, 0.08, 0.92, 1])
        shade.addColorStop(k, k === 0 || k === 1 ? '#090b13cf' : '#080b1300')
      rect(0, 0, 256, 320, shade)
      const bar = door ? 52 : 42
      rect(0, 0, 256, bar, '#101b2f55')
      rect(0, bar + 3, 256, 13, grade(bar + 3, 13, '#060c12ca', '#10182000'))
      rect(0, bar, 256, 7, grade(bar, 7, '#707679', '#172029', '#0b0e10'))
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
        rect(0, 287, 256, 33, grade(287, 33, '#343d40', '#192022', '#0f171c'))
        rect(0, 287, 256, 2, '#838988')
        if (i < 14) {
          rect(21, 117, 77, 52, '#142121')
          rect(24, 120, 71, 46, '#d1bc8f')
          rect(25, 121, 69, 44, '#1a2526')
          label('OPEN', 60, 142, 18, 60)
          label(i === 11 ? '16 – 23' : '08 – 19', 60, 158, 12, 60)
        }
        // Keep the fallback pulls within the raised hardware at 1.22 m.
        for (const x of [108, 148]) {
          for (const y of [166, 206]) rect(x - 3, y, 6, 6, '#14171a')
          rect(x - 2, 166, 4, 45, '#282b2a')
          rect(x - 1, 166, 2, 45, '#bfbba9')
        }
      }
    })
    const [name, letter, background] = signs[i]
    tile(legend(i), () => {
      c.scale(0.5, 1)
      rect(0, 0, 512, 84, background)
      rect(0, 0, 512, 84, grade(0, 84, '#060e15c1', '#bcb89e24', '#07101726', '#03060bab'))
      for (const x of [14, 498]) {
        for (const y of [14, 70]) {
          rect(x - 1, y - 1, 4, 4, '#14141685')
          rect(x, y, 2, 2, '#dcd2b79b')
        }
      }
      if (i % 3 !== 1) for (const y of [7, 75]) rect(6, y, 500, 1.5, '#d0b490')
      c.shadowBlur = 4
      c.shadowColor = '#090708'
      c.shadowOffsetY = 3
      label(name, 256, 57, i % 3 === 2 ? 38 : 43, 466, i % 2 === 0)
    })
    tile(icon(i), () => {
      rect(0, 0, 60, 48, background)
      label(letter, 30, 36, 35, 43, true)
    })
  }
  rect(0, 808, 2048, 168, '#152128')
  for (const ch of letters) {
    const {
      tile: [x, y, width],
    } = glyph(ch)
    label(ch, x + width / 2, y + 41, 35, width - 8)
  }
  let state = 73
  const grain = () => ((state = (Math.imul(state, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  tile(aggregate, () => {
    rect(0, 0, 512, 56, grade(0, 56, '#686362', '#eee8df', '#d4cdc1', '#655c54'))
    for (let i = 0; i < 6800; i++) {
      const x = grain() * 512,
        y = grain() * 56
      rect(x, y, 0.5 + grain() * 2, 0.7 + grain(), grain() < 0.56 ? '#341e1244' : '#ffffff77')
    }
    for (let x = 64; x < 512; x += 128) {
      rect(x, 0, 1.4, 56, '#40382f')
      rect(x + 1.5, 0, 1, 56, '#fff3dd')
    }
  })
  tile(kickPlate, () => {
    rect(0, 0, 256, 56, grade(0, 56, '#292728', '#fcecd5', '#b3a387', '#ebdaba', '#5a5050'))
    for (let j = 0; j < 84; j++) rect(grain() * 48, grain() * 56, grain() * 230, 0.75, '#2e2b2f28')
    for (const x of [10, 246])
      for (const y of [9, 47]) {
        rect(x, y, 3, 3, '#423731')
        rect(x, y, 2, 1, '#fff')
      }
  })
  tile(lantern, () => {
    rect(0, 0, 64, 56, grade(0, 56, '#d88941', '#fff9ec', '#ffe3a0', '#ed9e44'))
    for (let x = 0; x < 64; x += 5) rect(x, 0, 1.6, 56, '#b25c2338')
  })
  tile(vent, () => {
    rect(0, 0, 64, 56, '#141414')
    for (let y = 3; y < 56; y += 6) rect(0, y, 64, 3, grade(y, 3, '#eee4dc', '#817469'))
  })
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
  const art = canvas.getContext('2d')!
  const glow = document.createElement('canvas')
  glow.width = 1024
  glow.height = 512
  const c = glow.getContext('2d')!
  const map = new T.CanvasTexture(canvas)
  const emissiveMap = new T.CanvasTexture(glow)
  function paint(rooms?: CanvasImageSource) {
    artwork(art, rooms)
    // No emission on metal frames, thresholds and fabric.
    c.drawImage(canvas, 0, 0, 2048, 976, 0, 0, 1024, 488)
    for (const [x, y, w, h] of [aggregate, kickPlate, vent]) c.clearRect(x / 2, y / 2, w / 2, h / 2)
    c.drawImage(canvas, 1024, 976, 960, 48, 512, 488, 480, 24)
    // The residential tile is dim. Keep the illuminated side panes richer
    // than the neighboring blinds, and retain dark metal and timber edges.
    for (const [column, alpha] of [
      [1, 0.16],
      [3, 0.12],
      [5, 0.24],
      [6, 0.08],
      [7, 0.29],
    ]) {
      c.fillStyle = 'rgba(0,0,0,' + alpha + ')'
      c.fillRect(column * 128, 0, 128, 320)
    }
    c.fillStyle = 'rgba(0,0,0,0.63)'
    c.fillRect(6 * 128, 160, 128, 160)
    map.needsUpdate = emissiveMap.needsUpdate = true
  }
  // Reuse the two existing sampler slots on both GPU backends. The source
  // strip is decoded with the rest of the city and never uploaded by itself.
  const url = new URL('../assets/architecture/shop_interiors.webp', import.meta.url).href
  worldTextures.load(
    url,
    (image) => paint(image.image),
    undefined,
    () => paint(),
  )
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
