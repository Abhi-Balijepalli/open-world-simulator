import * as T from 'three'
import { Fabric, V, polar, tau } from './campus-kit.ts'
import { grid, terrainHeight } from './world.ts'

// Side length vs. height fitted to King County lidar, frame and antenna
// heights in meters AGL from the ASRs. See docs/asset-library/queen-anne.md.
const towers = [
  {
    name: 'KIRO-TV',
    lat: 47.633008,
    lon: -122.356578,
    sides: 3,
    span: 15.25,
    taper: 0.098,
    neck: 3,
    frame: 161.5,
    tip: 185.3,
    dishes: [
      [39, 1, 1.2],
      [70, 2, 1.55],
      [75, 2, 1.1],
      [106, 0, 0.9],
    ],
  },
  {
    name: 'KOMO-TV',
    lat: 47.632148,
    lon: -122.353963,
    sides: 3,
    span: 13.1,
    taper: 0.087,
    neck: 3,
    frame: 142,
    tip: 171.9,
    dishes: [
      [38, 0, 1.3],
      [42, 0, 1],
      [69, 1, 1.15],
      [73, 1, 1.75],
    ],
  },
  {
    name: 'KING-TV',
    lat: 47.631853,
    lon: -122.351043,
    sides: 4,
    span: 14.9,
    taper: 0.099,
    neck: 2.2,
    frame: 133.7,
    tip: 173.7,
    dishes: [
      [41, 1, 1.4],
      [88, 1, 1.05],
      [99, 2, 1.3],
    ],
  },
]

const bases = towers.map(({ lat, lon, span, sides }) => ({
  ...grid(lat, lon),
  radius: span / (2 * Math.sin(Math.PI / sides)) + 1,
}))

// A tall lidar return inside a mast can be misidentified as a conifer.
export function withinTowerBase(x: number, z: number) {
  if (z < -1500 || z > -1130) return false
  return bases.some((b) => (x - b.x) ** 2 + (z - b.z) ** 2 < b.radius ** 2)
}

const red = 0xbc4331,
  white = 0xdcdcd5,
  steel = 0x74797b
const dish = new T.CylinderGeometry(1, 1, 1, 14)
const up = V(0, 1, 0)

// At kilometre distances the half-metre lens projects to less than a
// pixel. Keep a small optical glow, still depth-tested against the city.
function beaconMaterial() {
  const side = 32
  const data = new Uint8Array(side * side * 4)
  for (let i = 0; i < side * side; i++) {
    const u = ((i % side) + 0.5) / side - 0.5
    const v = (Math.floor(i / side) + 0.5) / side - 0.5
    const d = u * u + v * v
    data.set([255, 54, 26, Math.min(255, 300 * Math.exp(-120 * d) + 66 * Math.exp(-20 * d))], i * 4)
  }
  const map = new T.DataTexture(data, side, side)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return new T.SpriteMaterial({
    map,
    sizeAttenuation: false,
    toneMapped: false,
    transparent: true,
    depthWrite: false,
  })
}

function mast(scene: T.Scene, site: (typeof towers)[number], lens: T.SpriteMaterial) {
  const { name, lat, lon, sides, span, taper, neck, frame, tip } = site
  const { x, z } = grid(lat, lon)
  const base = terrainHeight(x, z)
  const f = new Fabric(scene)
  f.root.position.set(x, base, z)
  f.root.rotation.y = -Math.PI / 6
  f.root.name = name
  f.root.updateMatrix()
  const directions = Array.from({ length: sides }, (_, i) =>
    polar((sides === 3 ? Math.PI / 2 : Math.PI / 4) + (i * tau) / sides, 1, 0),
  )
  function leg(i: number, y: number) {
    const side = Math.max(neck, span - taper * y)
    return directions[i % sides]
      .clone()
      .multiplyScalar(side / (2 * Math.sin(Math.PI / sides)))
      .setY(y)
  }

  // Level the steelwork above separately stepped concrete piers.
  const feet = directions.map((_, i) => leg(i, 0))
  const ground = feet.map((p) => {
    const q = p.clone().applyMatrix4(f.root.matrix)
    return terrainHeight(q.x, q.z) - base
  })
  const floor = Math.max(...ground) + 0.6
  for (const [i, p] of feet.entries()) {
    const bottom = ground[i] - 1.1
    f.box(0x97938a, p.x, (floor + bottom) / 2, p.z, 1.85, floor - bottom, 1.85)
    f.box(steel, p.x, floor, p.z, 1.26, 0.19, 1.26)
  }

  // Seven paint bands. The X-bracing tightens towards the top. Leave the
  // lattice open for the same triangle sweep used on the Space Needle.
  let low = floor
  for (let band = 0; low < frame; band++) {
    const end = Math.min(frame, (tip * (band + 1)) / 7)
    const bays = Math.ceil((end - low) / (band < 2 ? 12 : band < 4 ? 9 : 6))
    const paint = band % 2 ? white : red
    const start = low
    for (let j = 1; j <= bays; j++) {
      const high = j === bays ? end : start + ((end - start) * j) / bays
      const gauge = 0.46 - (0.21 * low) / frame
      for (let i = 0; i < sides; i++) {
        const a = leg(i, low),
          b = leg(i + 1, low),
          c = leg(i, high),
          d = leg(i + 1, high)
        f.beam(paint, a, c, gauge, 'paint', gauge)
        f.beam(paint, c, d, 0.22, 'paint', 0.2)
        f.beam(paint, a, d, 0.17, 'paint', 0.16)
        f.beam(paint, b, c, 0.17, 'paint', 0.16)
        if (j === bays && high < frame) {
          // Radial brackets tie the feed lines back to the legs.
          f.beam(steel, c, V(0, high, 0), 0.14, 'paint', 0.18)
          if (band % 2 === 1) {
            const mid = c.clone().lerp(d, 0.5)
            const yaw = Math.atan2(c.z - d.z, d.x - c.x)
            f.box(steel, mid.x, high, mid.z, c.distanceTo(d), 0.16, 0.78, 'paint', yaw)
            f.beam(steel, c.clone().add(up), d.clone().add(up), 0.075, 'paint', 0.075)
            f.ring(0xff3719, high + 1.24, 0.16, 0.21, 0.42, 'light', c.x, c.z, 6)
          }
        }
      }
      low = high
    }
  }
  // Feed lines and microwave dishes with white radomes and dark backs.
  for (const offset of [-0.22, 0.22])
    f.box(steel, offset, (frame - 1) / 2, 0, 0.22, frame + 1, 0.24)
  for (const [height, i, r] of site.dishes) {
    const axis = directions[i]
    const center = leg(i, height)
    const q = new T.Quaternion().setFromUnitVectors(up, axis)
    f.place(dish, steel, center.clone().addScaledVector(axis, 0.38), 'paint', q, V(r, 0.78, r))
    f.place(dish, white, center.addScaledVector(axis, 0.8), 'paint', q, V(r * 0.97, 0.12, r * 0.97))
  }

  f.ring(steel, frame, neck * 0.8, neck * 0.8, 0.4, 'paint', 0, 0, 12)
  const split = (tip * 6) / 7
  if (frame < split)
    f.ring(white, (frame + split) / 2, 0.59, 0.98, split - frame, 'paint', 0, 0, 10)
  const start = Math.max(split, frame)
  // KIRO's distinctive broad, multi-element antenna head.
  if (name === 'KIRO-TV') {
    for (let i = 0; i < sides; i++) {
      const p = leg(i, frame)
      f.ring(red, (frame + tip) / 2 - 0.6, 0.31, 0.44, tip - frame - 1.2, 'paint', p.x, p.z, 8)
      f.beam(steel, leg(i, tip - 3), leg(i + 1, tip - 3), 0.14)
    }
  }
  f.ring(red, (start + tip) / 2 - 0.25, 0.24, 0.62, tip - start - 0.5, 'paint', 0, 0, 10)
  f.ring(0xff3018, tip - 0.25, 0.22, 0.28, 0.5, 'light', 0, 0, 8)
  f.finish()
  const glow = new T.Sprite(lens)
  glow.name = name + ' beacon'
  glow.scale.setScalar(0.009)
  glow.position.set(0, tip - 0.06, 0)
  f.root.add(glow)
}

export function queenAnne(scene: T.Scene) {
  const lens = beaconMaterial()
  for (const site of towers) mast(scene, site, lens)
}
