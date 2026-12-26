import { landmarkCollision } from './landmarkCollision'
import { reflectionLayer } from './reflections'
import * as T from 'three'
import { inside, land, clamp, terrainHeight, type Player } from './world'
import { waterContact } from './waterContact'
import type { Building } from './buildings'
import { pavementHeight } from './urbanSurface'
import { nearby } from './streets'
import { particles } from './effects'
import {
  collisionGrid,
  damageJournal,
  footHeight,
  integrity,
  moveAgainstBuildings,
  overlaps,
  radius,
  structureKey,
  type Strike,
} from './structure'
import {
  crush,
  buckle,
  fractureRadius,
  impactNormal,
  shellGeometry,
  rubbleHeight,
  rubbleGeometry,
} from './fracture'
import { particleScale, particleHalfHeight, restOn, type SecondaryContact } from './particles'
import type { WeaponCue } from './weaponAudio'
import { aimDirection } from './reticle.ts'
import { pedestrianTargets, strikePedestrian } from './urbanTraffic'
import { hitCar, streetHit } from './streetTargets.ts'

// Successive shots excavate the floor of the same recess. Build one
// larger opening on that face so the old back wall cannot cap a new cut.
// Keep the original strikes in the journal for load and debris calculations.
function openings(b: Building, hits: Strike[]) {
  const cuts: Strike[] = []
  for (const h of hits) {
    const n = impactNormal(b, h)
    const at = cuts.findIndex((c) => {
      const dx = c.x - h.x,
        dy = c.y - h.y,
        dz = c.z - h.z
      const depth = dx * n.x + dy * n.y + dz * n.z
      const r = fractureRadius(c.joules, c.charge)
      return (
        Math.abs(depth) < r &&
        dx * dx + dy * dy + dz * dz - depth * depth < (r * 0.52) ** 2 &&
        n.dot(impactNormal(b, c)) > 0.96
      )
    })
    if (at < 0) cuts.push({ ...h })
    else {
      const c = cuts.splice(at, 1)[0]
      const r = Math.hypot(fractureRadius(c.joules, c.charge), fractureRadius(h.joules, h.charge))
      if (h.charge !== undefined || c.charge !== undefined) c.charge = clamp((r - 4.5) / 9, 0, 1)
      c.joules += h.joules
      cuts.push(c)
    }
  }
  return cuts
}

export function damage(
  scene: T.Scene,
  buildings: Building[],
  sun: T.DirectionalLight,
  cue?: WeaponCue,
) {
  const landmarks = landmarkCollision(scene)
  const fx = particles(scene)
  const journal = damageJournal(() => localStorage)
  // A crushed building no longer takes shots, but its rubble still supports a pilot.
  const colliders = buildings.map((b) => ({ ...b }))
  const sweep = collisionGrid(colliders)
  const damaged = new Set<number>()
  const ray = new T.Ray(),
    end = new T.Vector3(),
    contact = new T.Vector3()
  const interior = new T.MeshLambertMaterial({
    color: 0x91847a,
    vertexColors: true,
    side: T.DoubleSide,
  })
  const shells = new Map<number, T.Mesh>()
  const local = new Map<
    number,
    { age: number; hot?: T.MeshBasicMaterial; drop?: ReturnType<typeof buckle> }
  >()
  const district = scene.children.find((m) => m.userData.district) as T.Mesh | undefined
  const falling = new Map<number, { age: number; band: number; deform: ReturnType<typeof crush> }>()
  const keys = buildings.map(structureKey)
  let mapVersion = 0
  let player: Player | undefined

  function clearCollapse(b: Building, p: Player) {
    if (!b.passage || p.y > b.passage.underside || !overlaps(b.ring, p, radius)) return
    // This runs once when a span fails around the pilot. Search outward
    // for an open curb, leaving room for rubble extending up to 3 m.
    const reach = Math.hypot(b.w, b.d) + 24
    const lots = colliders.filter(
      (c) => Math.abs(c.x - p.x) < reach + c.w / 2 + 1 && Math.abs(c.z - p.z) < reach + c.d / 2 + 1,
    )
    let exit: { x: number; y: number; z: number } | undefined
    let best = Infinity
    for (let d = 4; d <= Math.min(reach, best); d += 3) {
      for (let j = 0; j < 32; j++) {
        const a = (j * Math.PI) / 16
        const x = p.x + d * Math.cos(a),
          z = p.z + d * Math.sin(a)
        const q = { x, z, y: 0 }
        if (!land(x, z) || overlaps(b.ring, q, 3 + radius)) continue
        if (
          lots.some(
            (c) =>
              Math.abs(x - c.x) < c.w / 2 + 1 &&
              Math.abs(z - c.z) < c.d / 2 + 1 &&
              overlaps(c.ring, q, radius + 0.2),
          )
        )
          continue
        q.y = pavementHeight(x, z) + footHeight
        if (landmarks.sweep({ x, z, y: q.y + 20 }, q).name) continue
        const curb = nearby(x, z, 12).clearance
        const cost = d + (curb > 3 ? 18 : curb < 0 ? 6 : 0)
        if (cost >= best) continue
        best = cost
        exit = q
      }
    }
    // A fully enclosed block can still carry the pilot on its falling roof.
    if (exit) Object.assign(p, exit)
    else p.y = b.base + b.h + footHeight
    p.vx = p.vy = p.vz = p.speed = 0
    p.grounded = true
  }

  function removeShell(i: number) {
    const old = shells.get(i)
    if (!old) return
    local.delete(i)
    if (Array.isArray(old.material) && old.material[3] instanceof T.MeshBasicMaterial)
      old.material[3].dispose()
    scene.remove(old)
    old.geometry.dispose()
    shells.delete(i)
    damaged.delete(i)
  }
  function fracture(i: number, hits: Strike[], restore = false) {
    const b = buildings[i]
    const last = hits.at(-1)!
    // Preserve collapses recorded before independent storeys were tracked.
    const failed = restore && (last.failed ?? integrity(b, hits, true) === 0)
    b.hp = failed ? 0 : 3 * integrity(b, hits)
    removeShell(i)
    b.paint(0)
    // Fractured supports still carry the span. Only the falling stack and
    // settled rubble occupy the road across the original footprint.
    colliders[i].passage = b.hp ? b.passage : undefined
    colliders[i].fixtures = undefined
    const settled = restore && !b.hp
    const cuts = settled ? [] : openings(b, hits)
    const g = settled ? rubbleGeometry(b, hits) : shellGeometry(colliders[i], cuts)
    const hot = g.groups.some((p) => p.materialIndex === 3)
      ? new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false })
      : undefined
    hot?.color.setRGB(restore ? 0.065 : 5.4, restore ? 0.022 : 1.35, restore ? 0.012 : 0.19)
    // Native rendering swaps the district material array at startup.
    // Reuse its actual room and mineral shader on surviving facade faces.
    const wall = Array.isArray(district?.material)
      ? (district.material[b.wall.userData.facade?.style] ?? b.wall)
      : b.wall
    const materials = [wall, b.roof, interior]
    if (hot) materials.push(hot)
    // A shared block can have a different cladding on each street frontage.
    // Bind the same renderer-specific materials as the original district.
    if (b.splitWall && Array.isArray(district?.material)) {
      for (const group of g.groups) {
        if (group.materialIndex === undefined || group.materialIndex < 4) continue
        const alternate = district.material[group.materialIndex - 4]
        group.materialIndex = materials.push(alternate) - 1
      }
    }
    if (!settled) {
      for (const event of cuts.slice(0, -1)) buckle(b, g, event)(Infinity)
      const drop = b.hp ? buckle(b, g, cuts.at(-1)!) : undefined
      if (restore) drop?.(Infinity)
      else if (drop || hot) local.set(i, { age: 0, hot, drop })
    }
    const mesh = new T.Mesh(g, settled ? interior : materials)
    mesh.name = 'Fractured exterior'
    mesh.layers.enable(reflectionLayer)
    mesh.castShadow = mesh.receiveShadow = true
    shells.set(i, mesh)
    damaged.add(i)
    scene.add(mesh)
    if (b.hp === 0) {
      mapVersion++
      if (restore) colliders[i].h = rubbleHeight(b)
      else {
        if (player) clearCollapse(b, player)
        falling.set(i, { age: 0, band: 0, deform: crush(b, g, hits) })
      }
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
    fracture(i, hits)
    h.failed = b.hp === 0
    if (h.failed) {
      // The same free-fall time as crush(). Restoring a saved pile bypasses impact.
      const seconds = Math.sqrt(Math.max(0, b.h - rubbleHeight(b)) / 4.905)
      cue?.('collapse', Math.min(seconds / 5, 1), h)
    }
    journal.flush()
    fx.breach(i, h, fractureRadius(h.joules, h.charge), impactNormal(b, h), b)
    return b.hp
      ? 'Structure • ' + Math.round((100 * b.hp) / 3) + '% intact'
      : 'Support failure • Collapse'
  }

  // Queue secondary strikes so integrating the particle pool never mutates
  // a slot that is currently being simulated. Keep only the largest per facade.
  const secondary = new Map<number, Strike>()
  const supportHeight = (i: number) => colliders[i].base + colliders[i].h
  const debrisContact: SecondaryContact = (q, from) => {
    const extent = particleScale(q) * 0.28
    const halfHeight = particleHalfHeight(q)
    const { t, index, nx, ny, nz } = sweep(from, q, extent, halfHeight, q.source)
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
    if (ny > 0 && q.vy < 1 && Math.hypot(q.vx, q.vz) < 1.5) restOn(q, index, q.y - halfHeight)
  }

  function settle(dt: number) {
    for (const [i, s] of local) {
      s.age += dt
      if (s.drop?.(s.age)) s.drop = undefined
      if (s.hot) {
        const q = Math.max(0, Math.exp(-s.age * 1.58) - 0.012)
        s.hot.color.setRGB(0.065 + 5.4 * q, 0.022 + 1.35 * q * q, 0.012 + 0.19 * q * q)
        if (!q) s.hot = undefined
      }
      if (!s.hot && !s.drop) local.delete(i)
    }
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
        fx.collapse(i, b, height, state.age, settled, journal.events.get(keys[i]))
      }
      if (settled) {
        const shell = shells.get(i)!
        shell.geometry.dispose()
        shell.geometry = rubbleGeometry(b, journal.events.get(keys[i]))
        local.delete(i)
        if (Array.isArray(shell.material) && shell.material[3] instanceof T.MeshBasicMaterial)
          shell.material[3].dispose()
        shell.material = interior
        falling.delete(i)
      }
    }
  }

  // A long oblique shot can cross a hill even if both ends are clear.
  // Step in horizontal metres, then refine the first crossing. Vertical
  // shots need just the two endpoint samples before bisection.
  function atSurface(d: number) {
    ray.at(d, contact)
    const { x, y, z } = contact
    return land(x, z) ? y <= pavementHeight(x, z) : y <= 0
  }
  function groundDistance(limit: number) {
    if (atSurface(0)) return 0
    const { x, z } = ray.direction
    const steps = Math.max(1, Math.ceil(limit * Math.hypot(x, z) * 2))
    let lo = 0
    for (let i = 1; i <= steps; i++) {
      let hi = (limit * i) / steps
      if (atSurface(hi)) {
        while (hi - lo > 1e-6) {
          const mid = (lo + hi) / 2
          if (atSurface(mid)) hi = mid
          else lo = mid
        }
        return hi
      }
      lo = hi
    }
    return Infinity
  }

  // Protected surfaces win ties, including when a wall shares a boundary.
  function trace(index: number, wall: number, surfaces: boolean) {
    const landmark = landmarks.scan(ray, wall + 1e-7)
    const nearest = landmark?.distance ?? wall
    if (surfaces && ray.origin.y < 0) {
      const boundary = waterContact(ray.origin, ray.direction, nearest)
      if (boundary) return { ...boundary, index: -1, name: '' }
    } else if (surfaces) {
      const distance = groundDistance(nearest)
      if (distance < Infinity) return { distance, index: -1, name: '' }
    }
    if (landmark) return { distance: nearest, index: -1, name: landmark.name }
    if (index >= 0) return { distance: nearest, index, name: '' }
  }

  const range = 1800
  // Intact structures use the spatial index. Fractured lots are replaced
  // by the triangles the player sees, including the moving stack and rubble.
  const cast = new T.Raycaster()
  function firstSurface(limit: number) {
    const hit = sweep(ray.origin, ray.at(limit, end), 0, 0, damaged)
    let nearest = hit.t * limit,
      index = hit.index
    cast.ray.copy(ray)
    for (const [i, shell] of shells) {
      cast.far = nearest
      const detail = cast.intersectObject(shell, false)[0]
      if (detail && detail.distance <= nearest) {
        nearest = detail.distance
        index = i
      }
    }
    return trace(index, nearest, true)
  }
  // Clip to solid geometry before testing streamed actors. Scans and weapon
  // fire use the same silhouettes, including through a newly opened wall.
  function shot(limit: number) {
    const solid = firstSurface(limit)
    const street = streetHit(ray, pedestrianTargets(), solid?.distance ?? limit)
    return street ?? solid
  }
  function streetImpact(
    target: NonNullable<ReturnType<typeof streetHit>>,
    point: T.Vector3,
    joules: number,
  ) {
    const { x, y, z } = point
    const power = (joules / 6300000) ** 0.25
    cue?.('impact', power, { x, y, z })
    if ('person' in target) {
      const { x: dx, z: dz } = ray.direction
      strikePedestrian(target.person, dx, dx || dz ? dz : 1, 1.15 + 0.65 * power)
      fx.emit('dust', x, target.person.y + 0.065, z, 6, 2)
      return 'Pedestrian hit'
    }
    hitCar(target.car, ray, target.distance, power * 1.8)
    fx.emit('spark', x, y, z, Math.round(16 + 20 * power), 14)
    fx.emit('smoke', x, y, z, 6, 4)
    return 'Vehicle hit'
  }
  function sight(camera: T.Camera) {
    camera.getWorldPosition(ray.origin)
    aimDirection(camera, ray.direction)
    return shot(range)
  }

  // Report only confirmed contacts. The ray and its endpoint are reused for
  // later shots, so copy the coordinates for the delayed sound.
  function weaponContact(
    target: NonNullable<ReturnType<typeof trace>>,
    point: T.Vector3,
    joules: number,
  ) {
    const { x, y, z } = point
    const water = !target.name && target.index < 0 && Math.abs(y) < 0.001 && !land(x, z)
    // Compress the energy range relative to a fully charged core beam.
    cue?.(water ? 'water' : 'impact', (joules / 6300000) ** 0.25, { x, y, z })
    return water
  }

  return {
    range,
    splash: fx.splash,
    clearWater: fx.clearWater,
    foundations: landmarks.submerged,
    lightRange(origin: T.Vector3, aim: T.Vector3, limit: number) {
      ray.set(origin, aim)
      const wall = landmarks.scan(ray, limit)?.distance ?? limit
      return waterContact(origin, aim, wall, 0, false)?.distance ?? wall
    },
    punch(origin: T.Vector3, direction: T.Vector3, power: number) {
      if (
        !(power > 0) ||
        !direction.lengthSq() ||
        !Number.isFinite(origin.lengthSq() + direction.lengthSq() + power)
      )
        return
      ray.origin.copy(origin)
      ray.direction.copy(direction).normalize()
      const target = firstSurface(1.12)
      if (!target) return
      const { x, y, z } = ray.at(target.distance, contact)
      if (target.name) {
        fx.emit('spark', x, y, z, 8, 5)
        return target.name + ' • Protected'
      }
      if (target.index < 0 || !buildings[target.index].hp) return
      return impact(target.index, { x, y, z, joules: 138000 * power ** 2 })
    },
    blockedAscent(p: Player) {
      return landmarks.sweep(p, end.set(p.x, p.y + 0.16, p.z)).name
    },
    saveWarning: journal.warning,
    get mapVersion() {
      return mapVersion
    },
    aim(camera: T.Camera) {
      const target = sight(camera)
      return ray.at(target?.distance ?? 220, new T.Vector3())
    },
    breach(origin: T.Vector3, direction: T.Vector3, strength: number, endpoint: T.Vector3) {
      const miss = 'No structure in range'
      if (
        !direction.lengthSq() ||
        !Number.isFinite(origin.lengthSq() + direction.lengthSq() + strength)
      ) {
        endpoint.copy(origin)
        return miss
      }
      ray.origin.copy(origin)
      ray.direction.copy(direction).normalize()
      const target = shot(range)
      ray.at(target?.distance ?? range, endpoint)
      if (!target) return miss
      const charge = clamp(strength, 0, 1)
      const joules = 700000 + 5600000 * charge ** 2
      if (!('index' in target)) return streetImpact(target, endpoint, joules)
      const water = weaponContact(target, endpoint, joules)
      if (target.name) return target.name + ' • Protected'
      if (target.index < 0) {
        if (water) fx.emit('spray', endpoint.x, 0.08, endpoint.z, 65, 19)
        return miss
      }
      const { x, y, z } = endpoint
      return impact(target.index, { x, y, z, charge, joules })
    },
    projectile(origin: T.Vector3, direction: T.Vector3, distance: number) {
      if (
        !(distance > 0) ||
        !direction.lengthSq() ||
        !Number.isFinite(origin.lengthSq() + direction.lengthSq() + distance)
      )
        return false
      ray.origin.copy(origin)
      ray.direction.copy(direction).normalize()
      // Include the exact endpoint even if normalizing the final segment
      // moved it a fraction of a micrometre off the selected wall.
      const limit = distance + 1e-6
      // Both rockets lock to the original support. The first blast can
      // excavate the shared endpoint before the second rocket arrives.
      const { index, t } = sweep(ray.origin, ray.at(limit, end), 0, 0)
      const solid = trace(index, t * limit, true)
      const target = streetHit(ray, pedestrianTargets(), solid?.distance ?? limit) ?? solid
      if (!target) return false
      const { x, y, z } = ray.at(target.distance, contact)
      const joules = 450000
      if (!('index' in target)) {
        streetImpact(target, contact, joules)
        return true
      }
      const water = weaponContact(target, contact, joules)
      if (target.index >= 0 && buildings[target.index].hp) {
        impact(target.index, { x, y, z, joules })
      } else if (water) {
        fx.emit('spray', x, 0.08, z, 48, 14)
      } else if (y >= 0) {
        fx.emit('spark', x, y, z, 19, 21)
        fx.emit(target.name ? 'smoke' : 'dust', x, y, z, 8, 6)
      }
      return true
    },
    use(camera: T.Camera, tool: number, endpoint?: T.Vector3) {
      const target = sight(camera)
      const point = ray.at(target?.distance ?? 220, endpoint ?? contact)
      if (target && !('index' in target)) {
        if (tool === 2)
          return (
            ('person' in target ? 'Pedestrian' : 'Vehicle') +
            ' • ' +
            Math.round(target.distance) +
            ' m'
          )
        return streetImpact(target, point, tool === 1 ? 2200000 : 450000)
      }
      if (tool === 2 && ray.origin.y < 0) {
        if (!target) return 'Open water'
        const surface = 'surface' in target ? target.surface : target.name || 'Structure'
        return surface + ' • ' + target.distance.toFixed(1) + ' m'
      }
      if (!target) return 'No structure in range'
      const { distance, index, name } = target
      const joules = tool === 1 ? 2200000 : 450000
      if (tool !== 2) weaponContact(target, point, joules)
      if (name)
        return tool === 2 ? name + ' • ' + Math.round(distance) + ' m' : name + ' • Protected'
      if (index < 0) return 'No structure in range'
      if (!buildings[index].hp) {
        const state = falling.has(index) ? 'Collapsing' : 'Rubble'
        return tool === 2 ? state + ' • ' + Math.round(distance) + ' m' : state
      }
      if (tool === 2)
        return (
          Math.round(distance) +
          ' m  •  ' +
          Math.round((buildings[index].hp / 3) * 100) +
          '% intact'
        )
      const { x, y, z } = point
      return impact(index, { x, y, z, joules })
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
    tick(dt: number, camera: T.Camera, hasEngines = false) {
      settle(dt)
      fx.tick(dt, camera, debrisContact, player, hasEngines, supportHeight)
      for (const [index, event] of secondary) impact(index, event)
      secondary.clear()
    },
    reset() {
      mapVersion++
      for (const i of shells.keys()) {
        buildings[i].hp = 3
        buildings[i].paint(3)
        colliders[i].passage = buildings[i].passage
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
