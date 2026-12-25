import type { PerspectiveCamera } from 'three'
import type { SuitFrame } from './suitMotion.ts'
import { flightMode, pitchOffset } from './flightInstruments.ts'
const screen = document.querySelector<HTMLCanvasElement>('#flight')!
const c = screen.getContext('2d')!
export function visor(p: SuitFrame, first: boolean, altRate: number, camera: PerspectiveCamera) {
  const w = innerWidth,
    h = innerHeight
  if (screen.width !== w || screen.height !== h) {
    screen.width = w
    screen.height = h
  }
  c.clearRect(0, 0, w, h)
  if (!first || w < 760 || h < 560) return
  c.save()
  c.translate(w / 2, h / 2)
  c.strokeStyle = c.fillStyle = '#aeffea'
  c.shadowColor = '#002427'
  c.shadowBlur = 4
  c.font = 'bold 12px monospace'
  c.textBaseline = 'middle'
  function line(x: number, y: number, x2: number, y2: number) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x2, y2)
    c.stroke()
  }
  // Follow the optical horizon through the boost zoom and camera bank.
  // The numeric tapes remain upright relative to the visor.
  c.save()
  c.rotate(camera.rotation.z)
  for (let angle = -90; angle <= 90; angle += 5) {
    const diff = camera.rotation.x - (angle * Math.PI) / 180
    if (Math.abs(diff) > 0.22) continue
    const y = pitchOffset(diff, h, camera.projectionMatrix.elements[5])
    c.globalAlpha = 0.89 - Math.abs(diff) * 2
    for (const side of [-1, 1]) {
      const end = side * (angle === 0 ? 137 : angle % 10 === 0 ? 91 : 72)
      c.setLineDash(angle < 0 ? [5, 4] : [])
      line(side * 43, y, end, y)
      c.setLineDash([])
      if (angle % 10 === 0) {
        line(end, y, end, y + Math.sign(angle) * 6)
        c.textAlign = side < 0 ? 'right' : 'left'
        c.fillText(String(angle), end + side * 6, y)
      }
    }
  }
  c.restore()
  c.globalAlpha = 0.95
  for (const side of [-1, 1]) {
    const x = side * Math.min(0.18 * w, 490)
    const val = side > 0 ? Math.abs(p.y) : p.speed * 3.6
    const interval = side > 0 && val > 1000 ? 100 : 10
    c.textAlign = side < 0 ? 'right' : 'left'
    const a = Math.floor(val / interval)
    for (let i = Math.max(0, a - 7); i <= a + 7; i++) {
      const y = (val / interval - i) * 18
      if (Math.abs(y) < 21) continue
      c.globalAlpha = 1 - Math.abs(y) / 178
      line(x, y, x + side * (i % 5 ? 7 : 14), y)
      if (i % 5 === 0) c.fillText(String(i * interval), x + side * 19, y)
    }
    c.globalAlpha = 0.95
    line(x, -130, x, 130)
    const label = side < 0 ? 'KM/H' : p.y < 0 ? 'DEPTH M' : 'MSL M'
    c.fillText(label, x + side * 8, -146)
    c.fillText(
      side < 0
        ? flightMode(p)
        : (Math.round(altRate) > 0 ? '+' : '') + Math.round(altRate) + ' M/S',
      x + side * 8,
      150,
    )
    c.beginPath()
    c.moveTo(x - side * 10, 0)
    c.lineTo(x, -15)
    c.lineTo(x + side * 68, -15)
    c.lineTo(x + side * 68, 15)
    c.lineTo(x, 15)
    c.closePath()
    c.fillStyle = '#021c27aa'
    c.fill()
    c.stroke()
    c.fillStyle = '#bbffed'
    c.font = 'bold 17px monospace'
    c.fillText(String(Math.round(val)), x + side * 10, 1)
    c.font = 'bold 12px monospace'
  }
  c.restore()
}
