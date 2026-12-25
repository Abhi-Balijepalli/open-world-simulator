import * as T from 'three'
import { random } from './world.ts'

// One 512² atlas, shared by all four materials. Draw into linear intensity
// rather than photographing a room onto the glass. Red is radiance (0..2),
// green shifts the room light towards amber or blue. Alpha keeps the existing
// ray-box view of the ceiling, wall lights and artwork visible between props.
export const tilePixels = 128
export function furnish(c: CanvasRenderingContext2D) {
  const rng = random(60411)
  function paint(light: number, temp = 128) {
    return 'rgb(' + light + ',' + temp + ',0)'
  }
  function rect(x: number, y: number, w: number, h: number, light: number, temp?: number) {
    c.fillStyle = paint(light, temp)
    c.fillRect(x, y, w, h)
  }
  function lamp(x: number, y: number, pendant: boolean) {
    rect(x - 0.75, pendant ? 0 : y, 1.5, pendant ? y : 89 - y, 9)
    if (!pendant) rect(x - 7, 87, 14, 2, 12)
    const glow = c.createRadialGradient(x, y, 2, x, y, 30)
    glow.addColorStop(0, 'rgba(250,50,0,.38)')
    glow.addColorStop(1, 'rgba(230,50,0,0)')
    c.fillStyle = glow
    c.fillRect(x - 30, y - 30, 60, 60)
    c.beginPath()
    c.moveTo(x - 10, y - 7)
    c.lineTo(x + 10, y - 7)
    c.lineTo(x + 15, y + 7)
    c.lineTo(x - 15, y + 7)
    c.closePath()
    const fabric = c.createLinearGradient(x - 15, 0, x + 15, 0)
    fabric.addColorStop(0, paint(85, 35))
    fabric.addColorStop(0.47, paint(226, 32))
    fabric.addColorStop(1, paint(108, 55))
    c.fillStyle = fabric
    c.fill()
    rect(x - 15, y + 6, 30, 1.5, 251, 51)
  }
  function plant(x: number, base: number, h: number) {
    rect(x - 8, base - 10, 16, 10, 22)
    rect(x - 9, base - 11, 18, 2, 34)
    for (let i = 0; i < 11; i++) {
      const dx = (rng() - 0.5) * Math.min(29, h * 0.85)
      const top = base - 12 - h * (0.32 + 0.68 * rng())
      c.beginPath()
      c.moveTo(x, base - 11)
      c.quadraticCurveTo(x, top, x + dx, top)
      c.strokeStyle = paint(8)
      c.lineWidth = 1
      c.stroke()
      c.beginPath()
      c.ellipse(x + dx, top, 1 + h * 0.047, 3 + h * 0.13, dx * 0.11, 0, Math.PI * 2)
      c.fillStyle = paint(6 + Math.floor(rng() * 17))
      c.fill()
    }
  }
  function shelving(x: number, y: number, w: number) {
    rect(x, y, w, 69, 14)
    for (let j = 0; j < 4; j++) {
      const base = y + 16 + j * 17
      rect(x + 2, base - 14, w - 4, 14, 39)
      for (let u = x + 3; u < x + w - 5; u += 4) {
        const h = 6 + Math.floor(8 * rng())
        if (rng() < 0.22) continue
        rect(u, base - h, 3, h, 6 + Math.floor(rng() * 44))
      }
      rect(x, base, w, 1, 43)
    }
  }
  function framedPrint(x: number, y: number, w: number, h: number) {
    rect(x, y, w, h, 12)
    rect(x + 1.5, y + 1.5, w - 3, h - 3, 97, 104)
    rect(x + 4, y + 4, w - 8, h - 8, 48, 178)
    rect(x + 4, y + 0.49 * h, w - 8, h * 0.51 - 4, 21)
  }
  function books(x: number, y: number) {
    for (let i = 1; i <= 5; i++)
      rect(x + (i % 3) * 1.7, y - i * 3, 17 - (i % 2), 2.8, i % 2 ? 32 : 9)
  }
  for (let i = 0; i < 16; i++) {
    c.save()
    c.translate((i % 4) * tilePixels, Math.floor(i / 4) * tilePixels)
    c.beginPath()
    c.rect(0, 0, tilePixels, tilePixels)
    c.clip()
    const k = i % 4
    if (i < 4) {
      // Office desks, screen rims, web camera, chair back and stem.
      const x = k % 2 ? 65 : 18
      rect(7, 100, 114, 4, 12)
      rect(12, 104, 6, 24, 9)
      rect(110, 104, 6, 24, 9)
      rect(x + 20, 89, 5, 11, 6)
      rect(x, 74, 46, 17, 7)
      rect(x + 21, 72, 4, 2, 9)
      if (k > 1) rect(x + 2, 75, 42, 14, 67, 252)
      if (k === 0) plant(96, 100, 17)
      if (k === 1) {
        // A vertical secondary monitor follows the same desk height.
        rect(44, 86, 4, 14, 6)
        rect(34, 52, 24, 35, 8)
        rect(35, 54, 22, 31, 23, 161)
      }
      if (k === 2) books(84, 100)
      if (k === 3) framedPrint(22, 35, 28, 38)
      rect(x - 7, 87, 32, 22, 12)
      rect(x + 5, 109, 4, 19, 10)
    } else if (i < 8) {
      if (k === 0) plant(94, 115, 45)
      if (k === 1) shelving(63, 44, 53)
      if (k === 2) {
        framedPrint(21, 43, 24, 29)
        framedPrint(51, 43, 24, 29)
      }
      if (k === 3) {
        books(24, 85)
        rect(47, 65, 27, 21, 9)
        rect(50, 66, 21, 2, 41)
      }
      lamp(k >= 2 ? 92 : 33, 41 + k * 6, k !== 3)
      rect(5, 86, 117, 42, 18)
      rect(3, 85, 121, 3, 8)
      rect(6, 88, 115, 2, 73, 65)
      for (let u = 15; u < 120; u += 19) rect(u, 91, 1, 37, 8)
    } else if (i < 12) {
      // Living rooms share one atlas row. Vary the dominant silhouette
      // across the opening, where a row of identical plants reads clearly.
      if (k === 0) {
        framedPrint(42, 39, 52, 26)
        rect(32, 80, 67, 29, 18)
        rect(40, 77, 21, 14, 32)
        rect(67, 74, 16, 15, 8)
        rect(12, 89, 22, 25, 11)
        lamp(23, 64, false)
      } else if (k === 1) {
        // Low console and a cool screen behind the curtains.
        rect(35, 57, 56, 32, 6)
        rect(37, 59, 52, 28, 47, 218)
        rect(37, 77, 52, 10, 29, 174)
        rect(59, 89, 8, 6, 5)
        rect(21, 95, 86, 23, 13)
      } else if (k === 2) {
        plant(37, 114, 44)
        rect(54, 87, 56, 29, 21)
        lamp(84, 45, true)
      } else {
        rect(38, 69, 31, 37, 13)
        rect(36, 70, 33, 3, 31)
        rect(73, 88, 25, 19, 17)
        books(76, 88)
      }
    } else {
      const cabinet = k % 2 ? 14 : 68
      rect(cabinet, 105, 46, 23, 11)
      if (k === 1) framedPrint(21, 42, 35, 41)
      else shelving(cabinet, k === 2 ? 57 : 36, 46)
      const x = k % 2 ? 88 : 38
      rect(x - 24, 89, 48, 39, 16)
      rect(x - 26, 88, 52, 2, 8)
      if (k === 3) plant(x, 88, 23)
      else if (k === 1) books(80, 88)
      else lamp(x, k === 0 ? 68 : 42, k === 2)
    }
    c.restore()
  }
}

let atlas: T.CanvasTexture | undefined
export function roomFurniture() {
  if (!atlas) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = tilePixels * 4
    furnish(canvas.getContext('2d')!)
    atlas = new T.CanvasTexture(canvas)
    atlas.name = 'Interior furniture and luminaires'
  }
  return atlas
}
