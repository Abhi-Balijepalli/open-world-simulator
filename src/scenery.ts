import * as T from 'three'
import { random, blocks, ground, shore, sites, type Block } from './world.ts'

export function part(
  parent: T.Object3D,
  geometry: T.BufferGeometry,
  color: number | T.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new T.Mesh(
    geometry,
    typeof color === 'number' ? new T.MeshLambertMaterial({ color }) : color,
  )
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
const cube = new T.BoxGeometry()
export function box(
  p: T.Object3D,
  c: number | T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const b = part(p, cube, c, x, y, z)
  b.scale.set(w, h, d)
  return b
}
export function pipe(p: T.Object3D, c: number, a: T.Vector3, b: T.Vector3, r: number) {
  const rod = part(p, new T.CylinderGeometry(r, r, a.distanceTo(b), 8), c)
  rod.position.lerpVectors(a, b, 0.5)
  rod.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize())
  return rod
}
function texture(n: number, paint: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement('canvas')
  el.width = el.height = n
  paint(el.getContext('2d')!)
  const t = new T.CanvasTexture(el)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  t.wrapS = t.wrapT = T.RepeatWrapping
  return t
}
const rand = random(928)
function windows(rows: number) {
  return texture(512, (c) => {
    c.fillStyle = '#e3d8c9'
    c.fillRect(0, 0, 512, 512)
    const dy = 512 / rows
    for (let i = 0; i < rows; i++) {
      c.fillStyle = '#635e5a'
      c.fillRect(0, i * dy, 512, dy * 0.14)
      for (let j = 0; j < 16; j++) {
        const v = Math.floor(rand() * 40 + (i / rows) * 30)
        c.fillStyle = rand() < 0.065 ? '#ffdc93' : `rgb(${45 + v},${65 + v},${76 + v})`
        c.fillRect(j * 32, i * dy + dy * 0.16, 28, dy * 0.64)
        c.fillStyle = '#ffffff30'
        c.fillRect(j * 32, i * dy + dy * 0.16, 28, dy * 0.14)
      }
    }
  })
}
function batch(scene: T.Scene, geo: T.BufferGeometry, mat: T.Material | T.Material[], count: number) {
  const m = new T.InstancedMesh(geo, mat, count)
  m.count = 0
  const temp = new T.Object3D()
  scene.add(m)
  return {
    m,
    add(x: number, y: number, z: number, w: number, h: number, d: number, c: number) {
      temp.position.set(x, y, z)
      temp.scale.set(w, h, d)
      temp.updateMatrix()
      m.setMatrixAt(m.count, temp.matrix)
      m.setColorAt(m.count, new T.Color(c))
      return m.count++
    },
  }
}
function terrain(scene: T.Scene) {
  const road = texture(512, (c) => {
    c.fillStyle = '#45474b'
    c.fillRect(0, 0, 512, 512)
    c.fillStyle = '#b9afa3'
    c.fillRect(30, 30, 452, 452)
    c.fillStyle = '#7a7970'
    c.fillRect(42, 42, 428, 428)
    for (let i = 0; i < 4; i++) {
      c.translate(512, 0)
      c.rotate(Math.PI / 2)
      c.fillStyle = '#eee4d1'
      for (let j = 0; j < 6; j++) c.fillRect(35, 2 + j * 4, 11, 2)
      for (let j = 66; j < 460; j += 23) c.fillRect(j, 13, 12, 1)
      c.fillStyle = '#edba5d'
      c.fillRect(45, 0, 420, 1)
    }
  })
  const outline = new T.Shape()
  outline.moveTo(shore(-3400), 3400)
  outline.lineTo(4900, 3400)
  outline.lineTo(4900, -5800)
  outline.lineTo(shore(5800), -5800)
  outline.lineTo(shore(1200), -1200)
  outline.closePath()
  const geo = new T.ExtrudeGeometry(outline, { depth: ground + 120, bevelEnabled: false })
  road.repeat.set(1 / 150, 1 / 170)
  road.offset.set(0.5, 0.5)
  part(scene, geo, new T.MeshLambertMaterial({ map: road }), 0, -120).rotation.x = -Math.PI / 2
  const grass = texture(512, (c) => {
    c.fillStyle = '#617344'
    c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 14000; i++) {
      c.fillStyle = rand() > 0.5 ? '#59603933' : '#bdbe8533'
      c.fillRect(rand() * 512, rand() * 512, 9, 9)
    }
    c.strokeStyle = '#cfbfaa'
    c.lineWidth = 8
    for (let i = 0; i < 5; i++) {
      c.beginPath()
      c.moveTo(i * 105, 0)
      c.lineTo(i * 105, 512)
      c.stroke()
      c.beginPath()
      c.moveTo(0, 100 * i)
      c.lineTo(512, 100 * i)
      c.stroke()
    }
    c.beginPath()
    c.arc(260, 260, 180, 0, Math.PI * 2)
    c.stroke()
  })
  box(scene, new T.MeshLambertMaterial({ map: grass }), -150, ground, 0, 730, 0.6, 1000)
  const trees = batch(
    scene,
    new T.IcosahedronGeometry(1, 0),
    new T.MeshLambertMaterial({ flatShading: true }),
    4500,
  )
  for (let i = 0; i < 4500; i++) {
    const x = rand() * 3200 - 1000,
      z = rand() * 5000 - 1500
    if (x < shore(z) || Math.hypot(x, z) < 48) continue
    const s = rand() * 5 + 2
    trees.add(x, ground + s, z, s, s * 1.7, s, [0x284331, 0x3a5436, 0x566834, 0x344833][i % 4])
  }
}
function needle(scene: T.Scene) {
  const g = new T.Group()
  g.position.y = ground
  scene.add(g)
  const white = 0xe5dfce,
    dark = 0x344657
  const ring = (y: number, top: number, bottom: number, height: number, c = white) =>
    part(g, new T.CylinderGeometry(top, bottom, height, 48), c, 0, y)
  ring(76, 4, 5, 152, dark)
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3
    const at = (r: number, y: number, da = 0) =>
      new T.Vector3(Math.cos(a + da) * r, y, Math.sin(a + da) * r)
    for (const side of [-1, 1]) {
      const joint = at(6, 84, 0.23 * side)
      pipe(g, white, at(16, 0, 0.23 * side), joint, 1.45)
      pipe(g, white, joint, at(17, 148, 0.24 * side), 1.35)
      pipe(g, white, at(8, 116, 0.2 * side), at(22, 150, 0.5 * side), 0.65)
    }
    pipe(g, white, at(5, 0), at(5, 147), 0.7)
    const lift = at(5, 66 + 20 * i)
    box(g, 0xe19832, lift.x, lift.y, lift.z, 3, 6, 3)
  }
  ring(1, 23, 24, 2)
  ring(30, 14, 11, 4)
  ring(34, 15, 14, 4, dark)
  ring(37, 15, 17, 2)
  ring(140, 15, 7, 10)
  ring(146, 23, 15, 5)
  ring(150, 19, 20, 4, dark)
  ring(152, 25, 20, 1)
  ring(154.5, 21, 20, 4, dark)
  ring(157, 22, 24, 1)
  ring(159, 9, 22, 4)
  ring(162, 6, 9, 2)
  ring(173, 0.36, 2.4, 22)
  for (let i = 0; i < 40; i++) {
    const a = (i * Math.PI) / 20
    pipe(
      g,
      white,
      new T.Vector3(Math.cos(a) * 20, 152, Math.sin(a) * 20),
      new T.Vector3(Math.cos(a) * 22, 157, Math.sin(a) * 22),
      0.15,
    )
  }
}
export type Building = Block & { pieces: [T.InstancedMesh, number][]; hp: number }
export function city(scene: T.Scene) {
  terrain(scene)
  needle(scene)
  const roof = new T.MeshLambertMaterial({ color: 0xb9b4ab })
  const sets = [6, 15, 36].map((rows) => {
    const side = new T.MeshLambertMaterial({ map: windows(rows) })
    return batch(scene, cube, [side, side, roof, roof, side, side], 6200)
  })
  const details = batch(scene, cube, roof, 17000)
  const buildings: Building[] = []
  function building(b: Block) {
    const { x, z, w, h, d } = b
    const set = sets[h < 35 ? 0 : h < 78 ? 1 : 2]
    const color = [0xb2bec7, 0xf6e0d1, 0xaea59f, 0xe9ede9, 0xb38971, 0x899eac][Math.floor(rand() * 6)]
    const pieces: Building['pieces'] = [[set.m, set.add(x, ground + h / 2, z, w, h, d, color)]]
    for (let i = 0; i < 2; i++) {
      const s = i === 0 && h > 70 ? w * 0.6 : w * 0.23
      pieces.push([
        details.m,
        details.add(x + i * w * 0.28, ground + h + s * 0.1, z + i * d * 0.28, s, s * 0.2, s, 0xb4afa4),
      ])
    }
    buildings.push({ ...b, pieces, hp: 3 })
  }
  blocks().forEach(building)
  for (const i of [1, 2, 5, 6, 7]) {
    const p = sites[i]
    building({ ...p, w: 65, d: 67 })
  }
  const arena = sites[4]
  part(scene, new T.CylinderGeometry(95, 66, 40, 8), 0xadb6b7, arena.x, ground + 20, arena.z).scale.z =
    0.76
  part(scene, new T.CylinderGeometry(61, 96, 9, 8), 0xdedacb, arena.x, ground + 44, arena.z).scale.z =
    0.76
  const wheel = sites[3]
  part(scene, new T.TorusGeometry(26, 1, 8, 48), 0xeee6dc, wheel.x, ground + 27, wheel.z).rotation.y =
    Math.PI / 2
  for (let i = 0; i < 10; i++) {
    box(scene, 0xdbdfda, wheel.x, ground + 27, wheel.z, 1, 52, 0.4).rotation.x = i * 0.314
  }
  for (let i = 0; i < 9; i++) {
    const z = 840 + i * 156
    box(scene, 0x615445, shore(z) - 50, 3, z, 134, 9, 47)
    box(scene, 0x9c7660, shore(z) - 54, 15, z, 94, 16, 35)
  }
  campus(scene)
  scene.traverse((obj) => {
    if (
      obj instanceof T.Mesh &&
      obj.material instanceof T.ShaderMaterial === false &&
      !(obj.material instanceof T.MeshBasicMaterial)
    ) {
      obj.receiveShadow = true
      obj.castShadow = obj.position.y >= 0
    }
  })
  return buildings
}

// A few low-rise campus forms and the elevated guideway.
function campus(scene: T.Scene) {
  const curve = new T.CatmullRomCurve3([
    new T.Vector3(32, 24, -174),
    new T.Vector3(81, 24, -60),
    new T.Vector3(125, 24, 38),
    new T.Vector3(213, 24, 150),
    new T.Vector3(225, 24, 340),
    new T.Vector3(225, 24, 1200),
  ])
  part(scene, new T.TubeGeometry(curve, 100, 2.4, 6), 0xd7cab7)
  for (let i = 0; i < 32; i++) {
    const { x, z } = curve.getPointAt(i / 32)
    box(scene, 0xd3cbb9, x, 18, z, 2.8, 12, 3.8)
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    const m = part(
      scene,
      new T.SphereGeometry(1, 18, 10),
      [0xa14336, 0xa8b1bd, 0x9b754e, 0x58618a, 0x964f48, 0x788299][i],
      63 + 31 * Math.cos(a),
      14,
      -101 + 33 * Math.sin(a),
    )
    m.scale.set(30, 27 - i, 42)
    m.rotation.y = -a
  }
  for (const [x, z, w, d] of [
    [-80, 145, 119, 45],
    [-126, 225, 62, 83],
    [-243, 210, 100, 78],
    [-415, 128, 86, 107],
    [-345, -12, 87, 68],
    [-139, -65, 95, 38],
    [-386, -203, 55, 120],
    [18, 350, 96, 50],
    [-300, 398, 114, 80],
  ]) {
    box(scene, 0xa29487, x, 22, z, w, 20, d)
    box(scene, 0x455762, x, 28, z, w + 1, 4, d + 1)
    box(scene, 0xd8d3ca, x, 32, z, w + 3, 2, d + 3)
    for (let i = 0; i < 5; i++) box(scene, 0xb4aea7, x - w * 0.39 + i * 12, 35, z, 8, 4, d * 0.58)
  }
  for (let j = 0; j < 5; j++) {
    const points = Array.from(
      { length: 31 },
      (_, i) => new T.Vector3(-240 + j * 13, 14 + 49 * Math.sin((Math.PI * i) / 30), 105 + i * 1.7),
    )
    part(scene, new T.TubeGeometry(new T.CatmullRomCurve3(points), 36, 1.25, 6), 0xeee8df)
  }
  part(scene, new T.CylinderGeometry(55, 55, 1.5, 48), 0xc6b9a2, -259, 13, -149)
  part(scene, new T.CylinderGeometry(40, 40, 1.8, 48), 0x52848a, -259, 13, -149)
  part(scene, new T.SphereGeometry(10), 0xc1c8bf, -259, 13, -149)
}

// Keep canonical instance indices for damage. Draw only nearby instances on
// lower-power devices, refreshing this list as the camera crosses the city.
export function detailLevel(scene: T.Scene) {
  const batches: { source: T.InstancedMesh; draw: T.InstancedMesh; range: number; version: number }[] =
    []
  scene.traverse((obj) => {
    if (!(obj instanceof T.InstancedMesh) || obj.instanceMatrix.count < 4000) return
    const facades = Array.isArray(obj.material)
    const draw = new T.InstancedMesh(obj.geometry, obj.material, obj.instanceMatrix.count)
    draw.visible = false
    draw.frustumCulled = false
    batches.push({ source: obj, draw, range: facades ? 2400 : 820, version: -1 })
  })
  for (const { draw } of batches) scene.add(draw)
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  const m = new T.Matrix4(),
    tint = new T.Color()
  return (low: boolean, eye: T.Vector3) => {
    const moved = last.distanceTo(eye) > 125
    if (moved) last.copy(eye)
    for (const entry of batches) {
      const { source, draw, range } = entry
      if (!low) {
        source.visible = true
        draw.visible = false
        continue
      }
      const version = source.instanceMatrix.version + source.instanceColor!.version
      if (!source.visible && !moved && entry.version === version) continue
      entry.version = version
      source.visible = false
      draw.visible = true
      draw.count = 0
      for (let n = 0; n < source.count; n++) {
        source.getMatrixAt(n, m)
        const a = m.elements
        const distance = (a[12] - eye.x) ** 2 + (a[14] - eye.z) ** 2
        if (distance > range ** 2 && a[5] < 95) continue
        source.getColorAt(n, tint)
        draw.setColorAt(draw.count, tint)
        draw.setMatrixAt(draw.count++, m)
      }
      draw.instanceMatrix.needsUpdate = true
      if (draw.instanceColor) draw.instanceColor.needsUpdate = true
    }
  }
}
