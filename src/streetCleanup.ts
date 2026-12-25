import * as T from 'three'
import { blocks, occupiedLots } from './curbFixtures'
import { urbanLand } from './urbanLand'
import { margin } from './flightArea'
import { pavementHeight, pavementKind } from './urbanSurface'
import { trafficCameraDistance } from './urbanTraffic'
import {
  type Basket,
  type Piece,
  type Site,
  basketTarget,
  canCollect,
  curbLitter,
  heights,
  labels,
  pickupTarget,
  throwPath,
} from './litter'
import { litterView } from './litterView'
import { litterMotion } from './litterMotion'
import type { Building } from './buildings'
import { sole, type Player } from './world'
import type { localSuit } from './localSuit'
import type { damage } from './damage'

type Pilot = ReturnType<ReturnType<typeof localSuit>['active']>
type Carry = {
  item: Piece
  site: Site
  pose: Piece
  age: number
  queued?: boolean
  arc?: ReturnType<typeof throwPath>
}
const reachTime = 0.36

export function streetCleanup(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  baskets: Basket[],
  buildings: Building[],
  physics: ReturnType<typeof damage>,
  say: (message: string, location?: boolean) => void,
) {
  const cue = document.getElementById('cleanup')!
  const key = cue.querySelector('kbd')!
  const caption = document.getElementById('cleanupAction')!
  const score = document.getElementById('cleanupCount')!
  const mark = document.getElementById('cleanupTarget')!
  const motion = litterMotion()
  const draw = litterView(scene, baskets.length)
  const lots = occupiedLots(buildings, 0.38)
  // Reject boat decks, drive lanes and tight wall returns. The same
  // floor is used for placement and for loose items disturbed by exhaust.
  const probe = { x: 0, z: 0 }
  function ground(x: number, z: number) {
    if (pavementKind(x, z) !== 'concrete' || !urbanLand(x, z)) return
    probe.x = x
    probe.z = z
    for (const b of lots(probe)) if (blocks(probe, b, 0.38)) return
    return pavementHeight(x, z)
  }
  const accessible = baskets.filter((b) => margin(b).distance > 5)
  let sites = curbLitter(accessible, ground)
  const center = new T.Vector3(Infinity, Infinity, Infinity)
  let local: Site[] = []
  const loose: Piece[] = []
  let carried: Carry | undefined
  let unfinished: Site | undefined
  let total = 0
  const from = new T.Vector3(),
    to = new T.Vector3()
  function clear(p: Pick<Player, 'x' | 'y' | 'z'>, q: typeof probe & { y: number }, bin: boolean) {
    from.set(p.x, p.y + 0.34, p.z)
    to.set(q.x, q.y + (bin ? 1.23 : 0.35), q.z)
    const d = from.distanceTo(to) - 0.02
    return physics.cameraDistance(from, to) >= d && trafficCameraDistance(from, to) >= d
  }
  function hide() {
    if (!cue.hidden) cue.hidden = true
    if (!mark.hidden) mark.hidden = true
  }
  function cancel() {
    carried = undefined
    hide()
  }
  function reset() {
    cancel()
    motion.reset()
    loose.length = 0
    local = []
    unfinished = undefined
    sites = curbLitter(accessible, ground)
    total = 0
    center.x = Infinity
  }
  function use(p: Player, putBack: boolean) {
    if (putBack && !carried) return
    if (!canCollect(p)) return say('Land on the sidewalk to collect trash', true)
    if (carried) {
      if (carried.arc) return
      const b = basketTarget(p, local, clear)
      if (putBack || !b) {
        cancel()
        say('Item returned', true)
      } else if (carried.age >= reachTime) {
        carried.arc = throwPath({ ...carried.pose }, b)
        carried.age = 0
        hide()
      } else carried.queued = true
      return
    }
    const item = pickupTarget(p, loose, clear)
    const site = item && local.find((b) => b.pieces.includes(item))
    if (!item || !site) return say('Move closer to litter', true)
    motion.stop(item)
    carried = { item, site, age: 0, pose: { ...item } }
    hide()
  }

  const hand = new T.Vector3()
  function animate(c: Carry, dt: number, p: Player, actor: Pilot, helmet: boolean) {
    c.age += dt
    const { arc, item, pose, site } = c
    const bag = item.kind === 'bag'
    if (arc) {
      const q = arc(c.age)
      pose.x = q.x
      pose.y = q.y
      pose.z = q.z
      pose.yaw += dt * (bag ? 2.6 : 7.4)
      pose.tilt = bag ? 0 : Math.PI * 2 * q.progress
      // A soft bag compresses to clear the 46 cm opening.
      if (bag) pose.size = item.size * (1 - 0.3 * T.MathUtils.smoothstep(q.progress, 0.45, 0.9))
      if (q.done) {
        item.disposed = true
        total++
        const clean = site.pieces.every((v) => v.disposed)
        unfinished = clean ? undefined : site
        say((clean ? 'Spot clean' : 'Trash collected') + ' · ' + total + ' cleared', true)
        cancel()
      }
      return
    }
    const u = T.MathUtils.smoothstep(c.age, 0, reachTime)
    if (!helmet) {
      if (actor) hand.copy(actor.palms[1])
      else {
        // In chase view the release point stays with the pilot even when
        // the local model is absent and the camera boom is fully extended.
        const a = Math.sin(p.yaw),
          b = Math.cos(p.yaw)
        hand.set(p.x - 0.54 * b - 0.52 * a, p.y + 0.05, p.z - 0.54 * a + 0.52 * b)
      }
      hand.y -= bag ? 0.5 * item.size : 0.035
    } else {
      // The helmet has a camera-local right wrist. Keep the grip below the
      // reticle, including in a public build without a local pilot.
      if (actor) {
        hand.copy(actor.muzzles[1])
        hand.x -= bag ? 0.014 : 0.072
        hand.z -= bag || item.kind === 'carton' ? 0.15 : 0.026
        hand.y += bag ? -0.407 : item.kind === 'carton' ? -0.018 : 0.042
      } else hand.set(0.39, bag ? -0.56 : -0.225, -0.87)
      camera.localToWorld(hand)
    }
    pose.x = T.MathUtils.lerp(item.x, hand.x, u)
    pose.z = T.MathUtils.lerp(item.z, hand.z, u)
    pose.y = Math.max(
      T.MathUtils.lerp(item.y, p.y - sole + 0.03, u),
      T.MathUtils.lerp(item.y, hand.y, u) + 0.21 * Math.sin(Math.PI * u),
    )
    const delta = Math.PI - p.yaw + 0.17 - item.yaw
    pose.yaw = item.yaw + u * Math.atan2(Math.sin(delta), Math.cos(delta))
    if (c.queued && c.age >= reachTime) {
      c.queued = false
      if (basketTarget(p, local, clear)) use(p, false)
    }
  }
  function prompt(p: Player) {
    if (carried?.arc || (carried && carried.age < reachTime)) return hide()
    // If a toss leaves another item just beyond reach, guide the last few
    // steps without offering the interaction until the pilot can reach it.
    const ready = carried?.item ?? pickupTarget(p, loose, clear)
    const item = ready ?? (unfinished && pickupTarget(p, unfinished.pieces, clear, 5.5))
    if (!item) return hide()
    const site = carried?.site ?? (ready ? local.find((b) => b.pieces.includes(item)) : unfinished)
    if (!site) return hide()
    const bin = carried && basketTarget(p, local, clear)
    let label = 'Pick up ' + labels[item.kind]
    if (carried) label = bin ? 'Toss in bin' : 'Put back'
    else if (!ready)
      label =
        'Walk to ' +
        labels[item.kind] +
        ' · ' +
        Math.round(Math.hypot(item.x - p.x, item.z - p.z)) +
        ' m'
    const done = site.pieces.reduce((n, q) => n + Number(q.disposed), 0)
    const count =
      carried && !bin
        ? 'Bin · ' + Math.ceil(Math.hypot(site.x - p.x, site.z - p.z)) + ' m'
        : done + ' / ' + site.pieces.length
    if (cue.hidden) cue.hidden = false
    const walking = !ready
    if (key.hidden !== walking) key.hidden = walking
    if (caption.textContent !== label) caption.textContent = label
    if (score.textContent !== count) score.textContent = count
    const target = carried ? (bin ?? site) : item
    to.set(
      target.x,
      target.y + (carried ? 1.12 : heights[item.kind] * item.size + 0.07),
      target.z,
    ).project(camera)
    const visible = Math.abs(to.x) < 0.96 && Math.abs(to.y) < 0.94 && to.z >= -1 && to.z <= 1
    if (mark.hidden === visible) mark.hidden = !visible
    if (visible)
      mark.style.transform =
        'translate3d(' +
        Math.round((to.x + 1) * innerWidth * 0.5) +
        'px,' +
        Math.round((1 - to.y) * innerHeight * 0.5) +
        'px,0)'
  }
  function kick(x: number, y: number, z: number, strength: number) {
    if (loose.length) motion.kick(loose, x, y, z, strength)
  }
  function safeFloor(x: number, z: number) {
    for (const b of local) if ((b.x - x) ** 2 + (b.z - z) ** 2 < 0.5 ** 2) return
    return ground(x, z)
  }
  function tick(
    dt: number,
    p: Player,
    actor: Pilot,
    helmet: boolean,
    enabled: boolean,
    quality: number,
  ) {
    if (center.distanceToSquared(camera.position) > 12 ** 2) {
      center.copy(camera.position)
      local = sites.filter(
        (b) => (b.x - center.x) ** 2 + (b.y - center.y) ** 2 + (b.z - center.z) ** 2 < 85 ** 2,
      )
    }
    const moving = motion.active
    motion.step(dt, safeFloor)
    if (carried) {
      if (!carried.arc && (!p.grounded || !enabled)) cancel()
      else animate(carried, dt, p, actor, helmet)
    }
    loose.length = 0
    const range = [28, 40, 54, 68][quality] ** 2
    for (const b of local) {
      if ((b.x - p.x) ** 2 + (b.z - p.z) ** 2 > range) continue
      for (const q of b.pieces) if (!q.disposed && q !== carried?.item) loose.push(q)
    }
    if (enabled && canCollect(p)) prompt(p)
    else hide()
    draw(loose, carried?.pose, moving)
  }
  return {
    tick,
    use,
    cancel,
    reset,
    kick,
    get reaching() {
      return !!carried && !carried.arc && carried.age < reachTime * 0.78
    },
    get grip() {
      if (!carried) return
      const { age, arc } = carried
      if (!arc) return { weight: T.MathUtils.smoothstep(age, 0, reachTime), release: 0 }
      if (age < 0.41)
        return {
          weight: 1 - T.MathUtils.smoothstep(age, 0.15, 0.41),
          release: T.MathUtils.smoothstep(age, 0, 0.145),
        }
    },
    get sites() {
      return sites
    },
    get held() {
      return carried
    },
    get total() {
      return total
    },
    loose,
  }
}
