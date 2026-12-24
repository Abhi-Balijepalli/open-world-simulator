import { landmarkCollision } from './landmarkCollision'
import { reflectionLayer } from './reflections'
import * as T from 'three'
import { inside, land, random, terrainHeight, type Player } from './world'
import { intersection, type Building } from './buildings'
import { particles } from './effects'
import {
  collisionGrid,
  damageJournal,
  footHeight,
  integrity,
  moveAgainstBuildings,
  structureKey,
  type Strike,
} from './structure'
import { crush, fractureRadius, shellGeometry, rubbleHeight, rubbleGeometry } from './fracture'
import type { SecondaryContact } from './particles'

export function damage(scene: T.Scene, buildings: Building[], sun: T.DirectionalLight) {
  const landmarks = landmarkCollision(scene)
  const fx = particles(scene)
  const journal = damageJournal(() => localStorage)
  // A crushed building no longer takes shots, but its rubble still supports a pilot.
  const colliders = buildings.map((b) => ({ ...b }))
  const sweep = collisionGrid(colliders)
  const boxes = buildings.map(
    (b) =>
      new T.Box3(
        new T.Vector3(b.x - b.w / 2, b.base - 5, b.z - b.d / 2),
        new T.Vector3(b.x + b.w / 2, b.base + b.h, b.z + b.d / 2),
      ),
  )
  const ray = new T.Ray(),
    hit = new T.Vector3(),
    contact = new T.Vector3()
  const interior = new T.MeshLambertMaterial({
    color: 0x91847a,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const shells = new Map<number, T.Mesh>()
  const falling = new Map<number, { age: number; band: number; deform: ReturnType<typeof crush> }>()
  const rand = random(917)
  const keys = buildings.map(structureKey)
  let player: Player | undefined

  function removeShell(i: number) {
    const old = shells.get(i)
    if (!old) return
    scene.remove(old)
    old.geometry.dispose()
    shells.delete(i)
  }
  function fracture(i: number, hits: Strike[], restore = false) {
    const b = buildings[i]
    b.hp = 3 * integrity(b, hits)
    removeShell(i)
    b.paint(0)
    colliders[i].fixtures = undefined
    const settled = restore && !b.hp
    const g = settled ? rubbleGeometry(b) : shellGeometry(b, hits)
    const mesh = new T.Mesh(g, settled ? interior : [b.wall, b.roof, interior])
    mesh.name = 'Fractured exterior'
    mesh.layers.enable(reflectionLayer)
    mesh.castShadow = mesh.receiveShadow = true
    shells.set(i, mesh)
    scene.add(mesh)
    if (b.hp === 0) {
      if (restore) colliders[i].h = rubbleHeight(b)
      else falling.set(i, { age: 0, band: 0, deform: crush(b, g) })
    }
    sun.shadow.needsUpdate = true
  }
  keys.forEach((id, i) => {
    const events = journal.events.get(id)
    if (events) fracture(i, events, true)
  })

  function impact(i: number, h: Strike) {
    const b = buildings[i]
    if (!b.hp) return 'Rubble'
    const hits = journal.events.get(keys[i]) ?? []
    hits.push(h)
    journal.events.set(keys[i], hits)
    journal.flush()
    fracture(i, hits)
    const { x, y, z, joules } = h
    const size = fractureRadius(joules)
    const count = Math.ceil(size * 15)
    // Reserve 42% of impact work for ejected material, the rest for fracture,
    // deformation and heat. The emitter scales actual fragment speeds to fit.
    fx.emit('glass', x, y, z, count * 2, 38, joules * 0.09, i)
    fx.emit('concrete', x, y, z, count, 28, joules * 0.24, i)
    fx.emit('steel', x, y, z, Math.ceil(size), 20, joules * 0.07, i)
    fx.emit('spark', x, y, z, count, 48, joules * 0.01, i)
    fx.emit('dust', x, y, z, count, 13, joules * 0.005, i)
    fx.emit('smoke', x, y, z, Math.ceil(size * 2), 6, joules * 0.005, i)
    return b.hp
      ? 'Structure • ' + Math.round((100 * b.hp) / 3) + '% intact'
      : 'Support failure • Collapse'
  }

  // Queue secondary strikes so integrating the particle pool never mutates
  // a slot that is currently being simulated. Keep only the largest per facade.
  const secondary = new Map<number, Strike>()
  const debrisContact: SecondaryContact = (q, from) => {
    const extent = q.size * 0.28
    const { t, index, nx, ny, nz } = sweep(from, q, extent, extent, q.source)
    if (index < 0) return
    const v = q.vx * nx + q.vy * ny + q.vz * nz
    if (v >= 0) return
    q.x = from.x + (q.x - from.x) * t
    q.y = from.y + (q.y - from.y) * t
    q.z = from.z + (q.z - from.z) * t
    const joules = 0.5 * q.mass * v * v * 0.55
    if (joules > Math.max(94000, secondary.get(index)?.joules ?? 0) && buildings[index].hp) {
      secondary.set(index, { x: q.x, y: q.y, z: q.z, joules })
    }
    q.vx = (q.vx - 1.24 * nx * v) * 0.78
    q.vy = (q.vy - 1.24 * ny * v) * 0.78
    q.vz = (q.vz - 1.24 * nz * v) * 0.78
    q.spin *= -0.58
    if (ny > 0 && q.vy < 1) q.sleep = true
  }

  function settle(dt: number) {
    for (const [i, state] of falling) {
      const b = buildings[i],
        c = colliders[i]
      state.age += dt
      const { height, settled } = state.deform(state.age)
      if (
        player?.grounded &&
        Math.abs(player.y - b.base - c.h - footHeight) < 0.001 &&
        inside(c.ring, player)
      ) {
        player.y = Math.max(terrainHeight(player.x, player.z), b.base + height) + footHeight
      }
      c.h = height
      // Successive floors meet the compacted pile. Eject chips and blow dust
      // out from the footprint edge rather than the center of the bounding box.
      const band = Math.floor((b.h - height) / 4)
      if (band > state.band || settled) {
        state.band = band
        sun.shadow.needsUpdate = true
        const count = settled ? 14 : 5
        for (let j = 0; j < count; j++) {
          const n = Math.floor(rand() * b.ring.length),
            p = b.ring[n],
            q = b.ring[(n + 1) % b.ring.length]
          const w = rand(),
            x = p.x + (q.x - p.x) * w,
            z = p.z + (q.z - p.z) * w
          const y = Math.max(terrainHeight(x, z), b.base) + Math.min(6, (b.h - height) * 0.19) + 1
          const work = 0.5 * 3500 * (9.81 * state.age) ** 2
          fx.emit('dust', x, y, z, 6, 11, work * 0.01, i)
          fx.emit('concrete', x, y, z, 3, 12, work * 0.08, i)
          if (!settled) fx.emit('glass', x, b.base + height, z, 5, 16, work * 0.02, i)
        }
      }
      if (settled) {
        const shell = shells.get(i)!
        shell.geometry.dispose()
        shell.geometry = rubbleGeometry(b)
        shell.material = interior
        falling.delete(i)
      }
    }
  }

  return {
    splash: fx.splash,
    saveWarning: journal.warning,
    use(camera: T.Camera, tool: number) {
      ray.origin.copy(camera.position)
      camera.getWorldDirection(ray.direction)
      let nearest = 1800,
        index = -1
      for (let i = 0; i < boxes.length; i++) {
        if (
          !buildings[i].hp ||
          !ray.intersectBox(boxes[i], hit) ||
          !intersection(buildings[i], ray, hit)
        )
          continue
        const d = ray.origin.distanceTo(hit)
        if (d < nearest) {
          nearest = d
          index = i
          contact.copy(hit)
        }
      }
      const landmark = landmarks.scan(ray, nearest)
      if (landmark)
        return tool === 2
          ? landmark.name + ' • ' + Math.round(landmark.distance) + ' m'
          : landmark.name + ' • Protected'
      if (index < 0) return 'No structure in range'
      if (tool === 2)
        return (
          Math.round(nearest) + ' m  •  ' + Math.round((buildings[index].hp / 3) * 100) + '% intact'
        )
      return impact(index, {
        x: contact.x,
        y: contact.y,
        z: contact.z,
        joules: tool === 1 ? 2200000 : 450000,
      })
    },
    collide(p: Player, previous: T.Vector3) {
      player = p
      const notice = landmarks.collide(p, previous, sweep)
      return moveAgainstBuildings(p, previous, sweep, impact) ?? notice
    },
    cameraDistance(eye: T.Vector3, desired: T.Vector3) {
      const length = eye.distanceTo(desired)
      const hit = sweep(eye, desired, 0.17, 0.17)
      let distance = Math.min(hit.t, landmarks.sweep(eye, desired, 0.17, 0.17).t) * length
      for (let d = 0.25; d <= distance + 0.25; d += 0.25) {
        const u = Math.min(d, distance) / (length || 1)
        const x = eye.x + u * (desired.x - eye.x),
          z = eye.z + u * (desired.z - eye.z)
        if (land(x, z) && eye.y + u * (desired.y - eye.y) < terrainHeight(x, z) + 0.16) {
          distance = Math.max(0, d - 0.25)
          break
        }
      }
      return distance
    },
    tick(dt: number, camera: T.Camera) {
      settle(dt)
      fx.tick(dt, camera, debrisContact, player)
      for (const [index, event] of secondary) impact(index, event)
      secondary.clear()
    },
    reset() {
      for (const i of shells.keys()) {
        buildings[i].hp = 3
        buildings[i].paint(3)
        colliders[i].fixtures = buildings[i].fixtures
        colliders[i].h = buildings[i].h
        removeShell(i)
        journal.events.delete(keys[i])
      }
      journal.flush()
      sun.shadow.needsUpdate = true
      falling.clear()
      secondary.clear()
      fx.clear()
    },
  }
}
