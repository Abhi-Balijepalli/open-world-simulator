import * as T from 'three'
import { ground, type Player } from './world'
import { type Building } from './scenery'
import { particles } from './effects'

export function damage(scene: T.Scene, buildings: Building[], sun: T.DirectionalLight) {
  const fx = particles(scene)
  const boxes = buildings.map(
    (b) =>
      new T.Box3(
        new T.Vector3(b.x - b.w / 2, ground, b.z - b.d / 2),
        new T.Vector3(b.x + b.w / 2, ground + b.h, b.z + b.d / 2),
      ),
  )
  const ray = new T.Ray(),
    hit = new T.Vector3(),
    contact = new T.Vector3()
  const original = buildings.map((b) =>
    b.pieces.map(([mesh, id]) => {
      const m = new T.Matrix4()
      mesh.getMatrixAt(id, m)
      return m
    }),
  )
  const chunks = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 384)
  chunks.frustumCulled = false
  chunks.count = 0
  scene.add(chunks)
  const pieces: { mesh: T.Object3D; v: T.Vector3; spin: number; sleep: boolean }[] = []
  let cursor = 0
  function visible(i: number, on: boolean) {
    buildings[i].pieces.forEach(([mesh, id], k) => {
      mesh.setMatrixAt(id, on ? original[i][k] : new T.Matrix4().makeScale(0, 0, 0))
      mesh.instanceMatrix.needsUpdate = true
    })
    sun.shadow.needsUpdate = true
  }
  function collapse(i: number) {
    const b = buildings[i]
    visible(i, false)
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 4; k++)
        for (let l = 0; l < 4; l++) {
          const mesh = new T.Object3D()
          mesh.scale.set(b.w / 4, b.h / 4, b.d / 4)
          mesh.position.set(
            b.x + ((j - 1.5) * b.w) / 4,
            ground + ((k + 0.5) * b.h) / 4,
            b.z + ((l - 1.5) * b.d) / 4,
          )
          const v = mesh.position
            .clone()
            .sub(contact)
            .normalize()
            .multiplyScalar(4 + Math.random() * 14)
          v.y += Math.random() * 6
          pieces[cursor] = { mesh, v, spin: Math.random() - 0.5, sleep: false }
          chunks.setColorAt(cursor, new T.Color(0x807876).multiplyScalar(0.65 + Math.random() * 0.65))
          cursor = (cursor + 1) % 384
        }
    chunks.instanceColor!.needsUpdate = true
  }
  function impact(i: number, hits: number) {
    const b = buildings[i]
    const { x, y, z } = contact
    b.hp = Math.max(0, b.hp - hits)
    fx.emit('glass', x, y, z, 110, 34)
    fx.emit('concrete', x, y, z, 62, 25)
    fx.emit('spark', x, y, z, 48, 42)
    fx.emit('dust', x, y, z, 74, 11)
    if (!b.hp) collapse(i)
    else {
      const [mesh, id] = b.pieces[0]
      mesh.setColorAt(id, new T.Color(b.hp === 2 ? 0x86776c : 0x504944))
      mesh.instanceColor!.needsUpdate = true
    }
    return b.hp ? 'Structure • ' + Math.round((100 * b.hp) / 3) + '% intact' : 'Structure destroyed'
  }
  const palette = buildings.map((b) => {
    const [mesh, id] = b.pieces[0]
    const c = new T.Color()
    mesh.getColorAt(id, c)
    return c
  })
  return {
    splash: fx.splash,
    use(camera: T.Camera, tool: number) {
      ray.origin.copy(camera.position)
      camera.getWorldDirection(ray.direction)
      let nearest = 1800,
        index = -1
      for (let i = 0; i < boxes.length; i++) {
        if (!buildings[i].hp || !ray.intersectBox(boxes[i], hit)) continue
        const d = ray.origin.distanceTo(hit)
        if (d < nearest) {
          nearest = d
          index = i
          contact.copy(hit)
        }
      }
      if (index < 0) return 'No structure in range'
      if (tool === 2)
        return Math.round(nearest) + ' m  •  ' + Math.round((buildings[index].hp / 3) * 100) + '% intact'
      return impact(index, tool === 1 ? 3 : 1)
    },
    collide(p: Player, previous: T.Vector3) {
      hit.set(p.x, p.y, p.z)
      for (let i = 0; i < boxes.length; i++) {
        if (!buildings[i].hp || !boxes[i].containsPoint(hit)) continue
        if (p.speed > 200) {
          contact.copy(hit)
          return impact(i, 3)
        }
        if (previous.y >= boxes[i].max.y) p.y = boxes[i].max.y + 0.1
        else {
          p.x = previous.x
          p.z = previous.z
        }
        p.speed = 0
        break
      }
    },
    tick(dt: number, camera: T.Camera) {
      chunks.count = pieces.length
      pieces.forEach((q, i) => {
        if (q.sleep) return
        const { mesh, v } = q
        v.y -= 9.81 * dt
        mesh.position.addScaledVector(v, dt)
        mesh.rotation.x += dt * q.spin
        mesh.rotation.z += dt * q.spin * 0.76
        const floor = ground + mesh.scale.y * 0.32
        if (mesh.position.y < floor && v.y < 0) {
          mesh.position.y = floor
          if (v.y < -7) fx.emit('dust', mesh.position.x, floor, mesh.position.z, 7, 10)
          v.y *= -0.16
          v.x *= 0.58
          v.z *= 0.58
          if (v.y < 1) q.sleep = true
        }
        mesh.updateMatrix()
        chunks.setMatrixAt(i, mesh.matrix)
      })
      chunks.instanceMatrix.needsUpdate = true
      fx.tick(dt, camera)
    },
    reset() {
      buildings.forEach((b, i) => {
        if (b.hp === 3) return
        b.hp = 3
        visible(i, true)
        const [mesh, id] = b.pieces[0]
        mesh.setColorAt(id, palette[i])
        mesh.instanceColor!.needsUpdate = true
      })
      fx.clear()
      pieces.length = cursor = 0
    },
  }
}
