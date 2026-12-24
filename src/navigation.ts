import { shore, sites, ground, rad, type Player, type Block } from './world'
import * as T from 'three'

const ctx = (id: string) => (document.getElementById(id) as HTMLCanvasElement).getContext('2d')!
const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
export function compass(p: Player) {
  const a = (p.yaw / rad + 150 + 360) % 360
  const c = ctx('compass')
  c.clearRect(0, 0, 920, 112)
  c.shadowColor = '#082636'
  c.shadowBlur = 4
  c.fillStyle = 'white'
  c.textAlign = 'center'
  for (let i = Math.round(a) - 60; i < a + 60; i++) {
    if (i % 5) continue
    const x = 460 + (i - a) * 8
    c.fillRect(x, 78, 2, i % 15 === 0 ? 20 : 10)
    if (i % 15 === 0) {
      c.font = i % 45 === 0 ? 'bold 31px sans-serif' : '22px sans-serif'
      c.fillText(i % 45 === 0 ? names[((i + 360) % 360) / 45] : String((i + 360) % 360), x, 61)
    }
  }
  document.getElementById('degree')!.textContent = (Math.round(a) % 360) + '°'
}
export function chart(p: Player, buildings: Block[], target: number, large = false) {
  const c = ctx(large ? 'bigMap' : 'mini'),
    scale = large ? 0.29 : 0.204
  const cx = c.canvas.width / 2,
    cy = c.canvas.height / 2
  c.fillStyle = '#094252'
  c.fillRect(0, 0, cx * 2, cy * 2)
  c.save()
  c.translate(cx, cy)
  c.rotate(large ? -Math.PI / 6 : Math.PI - p.yaw)
  c.scale(scale, scale)
  c.translate(large ? 0 : -p.x, large ? -1000 : -p.z)
  c.beginPath()
  c.moveTo(shore(-3400), -3400)
  c.lineTo(4900, -3400)
  c.lineTo(4900, 5800)
  c.lineTo(-390, 5800)
  c.lineTo(-390, 1200)
  c.closePath()
  c.fillStyle = '#152932'
  c.fill()
  c.strokeStyle = '#72b0ab'
  c.lineWidth = 6
  c.stroke()
  c.save()
  c.clip()
  c.fillStyle = '#334752'
  for (const b of buildings) c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d)
  c.fillStyle = '#69838b'
  for (let i = -20; i < 34; i++) {
    const w = i % 4 === 0 ? 12 : 6
    c.fillRect(75 + i * 150, -3400, w, 9200)
    c.fillRect(-1800, 85 + i * 170, 6700, w)
  }
  c.fillStyle = '#235349'
  c.fillRect(-515, -500, 730, 1000)
  c.fillStyle = '#527a70'
  for (let i = 0; i < 5; i++) {
    c.fillRect(-515 + i * 150, -500, 7, 1000)
    c.fillRect(-515, -500 + i * 200, 730, 7)
  }
  c.restore()
  sites.forEach((s, i) => {
    c.save()
    c.translate(s.x, s.z)
    c.rotate(Math.PI / 4)
    c.fillStyle = target === i ? '#6effd9' : '#f6f7f5'
    c.fillRect(-16, -16, 32, 32)
    if (large) {
      c.rotate(-Math.PI / 12)
      c.font = 'bold 68px sans-serif'
      c.textAlign = 'left'
      c.shadowColor = 'black'
      c.shadowBlur = 7
      c.fillText(s.name, 34, 15)
    }
    c.restore()
  })
  c.translate(p.x, p.z)
  c.rotate(p.yaw + Math.PI)
  c.fillStyle = '#68ffdc33'
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(-245, -415)
  c.lineTo(245, -415)
  c.fill()
  c.beginPath()
  c.moveTo(0, -79)
  c.lineTo(54, 58)
  c.lineTo(0, 34)
  c.lineTo(-54, 58)
  c.closePath()
  c.lineWidth = 15
  c.strokeStyle = '#09282c'
  c.stroke()
  c.fillStyle = '#77ffde'
  c.fill()
  c.restore()
  const theta = large ? 0 : p.yaw + 150 * rad
  c.fillStyle = 'white'
  c.font = 'bold 25px sans-serif'
  c.textAlign = 'center'
  c.fillText('N', cx - (cy - 27) * Math.sin(theta), cy - (cy - 27) * Math.cos(theta) + 9)
}
export function track(camera: T.Camera, i: number) {
  const s = sites[i],
    v = new T.Vector3(s.x, ground + s.h + 10, s.z)
  const dist = v.distanceTo(camera.position)
  const label = document.getElementById('poi')!
  v.project(camera)
  label.hidden = v.z > 1 || v.z < 0 || Math.abs(v.x) > 0.85 || v.y > 0.65 || v.y < -0.69
  label.style.left = (v.x + 1) * 50 + '%'
  label.style.top = (1 - v.y) * 50 + '%'
  label.querySelector('span')!.innerHTML =
    s.name +
    '<em>' +
    (dist < 1000 ? Math.round(dist) + ' m' : (dist / 1000).toFixed(1) + ' km') +
    '</em>'
}
