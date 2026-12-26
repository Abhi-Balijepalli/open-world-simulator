// Azimuth in the rotated Seattle grid. Elevation is in radians above the
// horizon. The same sun vector drives the sky, shadows, glass and water.
const sunset = {
  az: -2.55,
  el: 0.052,
  tint: 0xffbd81,
  sun: 4.14,
  ambient: 1.27,
  haze: 0x647a91,
  density: 0.000157,
  cloud: 0,
  aurora: 0,
  night: 0.57,
  lamps: 1,
  fill: 0xbad6fb,
  bounce: 0xb0a8a5,
}

export const conditions = [
  {
    ...sunset,
    id: 'golden',
    name: 'Elliott Bay golden hour',
    az: -2.44,
    el: 0.205,
    tint: 0xffc38b,
    sun: 4.84,
    ambient: 1.62,
    haze: 0x90a3c3,
    density: 0.00017,
    night: 0.4,
    lamps: 0.48,
    fill: 0xb7d7ff,
    bounce: 0xb1a194,
  },
  { ...sunset, id: 'sunset', name: 'Puget Sound sunset' },
  {
    ...sunset,
    id: 'mist',
    name: 'Marine mist',
    cloud: 0.39,
    sun: 1.12,
    haze: 0x89919e,
    density: 0.00074,
    ambient: 1.44,
  },
  {
    ...sunset,
    id: 'aurora',
    name: 'Aurora dusk',
    cloud: 0.112,
    sun: 2.54,
    tint: 0xffb68f,
    ambient: 1.42,
    haze: 0x677e9f,
    density: 0.000255,
    night: 0.74,
    aurora: 1,
    fill: 0xa7dcef,
    bounce: 0x967ea9,
  },
  {
    ...sunset,
    id: 'afternoon',
    name: 'Clear afternoon',
    az: -2.77,
    el: 0.5,
    tint: 0xffe7c4,
    sun: 4.58,
    ambient: 1.95,
    haze: 0x94b4d1,
    density: 0.000159,
    night: 0.15,
    lamps: 0.035,
    fill: 0xc0dfff,
    bounce: 0xb0aaa0,
  },
] as const

// Earlier builds wrote the default to storage before the player could
// choose a sky. Migrate that default and retain explicit mist or aurora.
// New preferences use stable names so changing menu order is safe.
export function savedSky(value: unknown, version: unknown) {
  if (version === 'sunset') {
    if (value === 1) return conditions.findIndex((c) => c.id === 'mist')
    if (value === 2) return conditions.findIndex((c) => c.id === 'aurora')
  }
  if (version !== 'sky-v2') return 0
  return Math.max(
    0,
    conditions.findIndex((condition) => condition.id === value),
  )
}
