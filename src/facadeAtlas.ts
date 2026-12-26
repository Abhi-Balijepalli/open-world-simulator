import { bayCounts, floorPitch } from './wallLayout.ts'
import { cladding, claddingDensity, sidingCourses } from './cladding.ts'
import { random } from './world.ts'

// The brick photograph spans five stretchers and fourteen courses. Tint
// whole units in the same running bond across a 16 m repeat. One small
// staging image avoids drawing 18,000 separate rectangles on the atlas.
export const bondWidth = 160,
  bondHeight = 224
export function runningBond() {
  const rand = random(58739)
  const colors = new Uint8ClampedArray(bondWidth * bondHeight * 4)
  for (let y = 0; y < bondHeight; y++) {
    const batch = rand() * 7
    for (let x = 0; x < bondWidth; x += 2) {
      const firing = rand() - 0.5
      const value = 254 - batch - rand() * 18 - (rand() < 0.08 ? rand() * 26 : 0)
      for (let half = 0; half < 2; half++) {
        const u = (x + half + 1 - (y % 2)) % bondWidth
        const i = 4 * (u + y * bondWidth)
        colors[i] = value + firing * 22
        colors[i + 1] = value - firing * 5
        colors[i + 2] = value - firing * 26
        colors[i + 3] = 255
      }
    }
  }
  return colors
}

// Metres, top down. Only frame, sill and aperture rectangles touch the
// material mask. The remaining details change albedo at bake time.
export function facadeAtlas(
  style: number,
  c: CanvasRenderingContext2D,
  mask: CanvasRenderingContext2D,
) {
  const rand = random(913 + style * 41)
  // Preserve the existing locations of vents, glass coatings and drains.
  const patina = random(9643 + style * 23)
  const rain = random(6089 + style * 379)
  function fill(color: string | CanvasGradient, x: number, y: number, w: number, h: number) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function gradient(x: number, y: number, w: number, h: number, colors: string[]) {
    const g = c.createLinearGradient(x, y, x + w, y + h)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    return g
  }
  const ramp = (y: number, h: number, ...colors: string[]) => gradient(0, y, 0, h, colors)
  const across = (x: number, w: number, ...colors: string[]) => gradient(x, 0, w, 0, colors)
  const glass = style === 0,
    housing = style === 1,
    office = style === 2
  const floor = floorPitch(style),
    bays = bayCounts[style],
    span = 16 / bays
  function block(x: number, y: number, w: number, h: number) {
    mask.fillStyle = '#000'
    mask.fillRect(x, y, w, h)
  }
  function metal(x: number, y: number, w: number, h: number, light = false) {
    block(x, y, w, h)
    const flat = w > h
    const colors = light
      ? ['#faf5e8', '#b9b9ae', '#a6a59c', '#77776f', '#373a3a']
      : ['#99a09f', '#525b60', '#343e44', '#242b30', '#0c1015']
    fill(gradient(x, y, flat ? 0 : w, flat ? h : 0, colors), x, y, w, h)
    // Recessed seals and a fine catchlight on the extruded aluminium lip.
    if (flat) {
      fill('#17161672', x, y + h, w, 0.013)
      fill(ramp(y + h, 0.072, '#09102072', '#09102000'), x, y + h, w, 0.072)
    } else {
      fill('#0c131874', x + w, y, 0.017, h)
      fill(across(x + w, 0.058, '#171d2572', '#171d2500'), x + w, y, 0.058, h)
      if (w > 0.056) fill('#ffffff45', x + w * 0.58, y, 0.01, h)
    }
  }
  function opening(x: number, y: number, w: number, h: number) {
    const reveal = glass ? 0.04 : office ? 0.082 : 0.124
    const border = glass ? 0.027 : 0.056
    block(x - reveal, y - reveal, w + 2 * reveal, h + 2 * reveal)
    fill('#222428', x - reveal, y - reveal, w + 2 * reveal, h + 2 * reveal)
    const casing =
      glass || office
        ? ['#96a2a3', '#535e64', '#202931', '#101921']
        : ['#cec8bb', '#877e73', '#57544f', '#191b1c']
    for (const side of [-1, 1]) {
      const edge = side < 0 ? x - reveal : x + w
      fill(
        across(edge, reveal, ...(side < 0 ? casing : casing.slice().reverse())),
        edge,
        y,
        reveal,
        h,
      )
      if (side > 0) fill('#181b2454', edge, y, reveal, h)
    }
    fill('#e5dbc977', x - reveal, y - reveal, w + 2 * reveal, 0.016)
    fill(
      ramp(y - reveal + 0.016, reveal, '#141617', '#25282a', '#0e1419'),
      x - reveal,
      y - reveal + 0.016,
      w + 2 * reveal,
      reveal,
    )
    fill(
      ramp(y + h, reveal, '#25282a', '#726e65', '#b6afa3', '#565755'),
      x - reveal,
      y + h,
      w + 2 * reveal,
      reveal,
    )
    mask.fillStyle = '#f00'
    mask.fillRect(x + border * 0.4, y + border * 0.4, w - border * 0.8, h - border * 0.8)
    // Small changes in low-E coating and sky exposure. Keep the panes
    // otherwise transparent to the existing room and reflection shaders.
    const tint = rand()
    const coatings = glass
      ? ['#354f59', '#425360', '#3c5456', '#374958']
      : ['#414e54', '#4b5254', '#3b4a51', '#444949']
    const center = coatings[Math.floor(tint * coatings.length)]
    fill(ramp(y, h, glass ? '#263a43' : '#2a3133', center, '#243039'), x, y, w, h)
    const shadow = glass ? 0.115 : office ? 0.208 : 0.274
    fill(ramp(y, shadow, '#020813ca', '#09142637', '#09142600'), x, y, w, shadow)
    fill(
      across(x + w - shadow * 0.6, shadow * 0.6, '#08122000', '#06122279'),
      x + w - shadow * 0.6,
      y,
      shadow * 0.6,
      h,
    )
    fill('#091016da', x, y, border * 0.39, h)
    fill('#11171eca', x + w - border * 0.4, y, border * 0.4, h)
    fill('#ccd9e950', x + border * 0.4, y, 0.011, h)
    fill('#101b25', x, y + h - border * 0.4, w, border * 0.4)
    fill('#f4f5f594', x, y + h + reveal * 0.71, w, 0.013)
    // Narrow drainage slots in the sill extrusion. A faint deposit
    // collects on the lower edge of the pane, densest near each weep.
    for (const u of [0.13, 0.87]) {
      const at = x + w * u
      fill('#101010a1', at - 0.032, y + h + 0.004, 0.064, 0.014)
      const haze = 0.032 + 0.121 * rand()
      fill(
        ramp(y + h - haze, haze, '#c0c8c600', '#d9d1be14'),
        at - 0.047,
        y + h - haze,
        0.094,
        haze - 0.018,
      )
    }
  }
  // Water gathers under the ends of projecting masonry and washes down
  // in a soft fan with thinner mineral trails inside it.
  function runoff(x: number, y: number, length: number, rng = rand, spread = 1) {
    const h = length * (0.46 + 0.54 * rng())
    const w = (0.036 + 0.124 * rng()) * spread
    fill(ramp(y, h, '#231a1447', '#31291b18', '#31291b00'), x - w * 0.5, y, w, h)
    for (let i = 0; i < 4; i++) {
      const drop = h * (0.3 + rng() * 0.7)
      fill(
        ramp(y, drop, i === 0 ? '#fff2cb41' : '#19181137', '#221a1100'),
        x + (rng() - 0.5) * w * 1.5,
        y,
        0.009 + rng() * 0.024,
        drop,
      )
    }
  }
  function sill(x: number, y: number, w: number, h: number) {
    fill(ramp(y + h, 0.25, '#15130fd0', '#1b171241', '#16182300'), x, y + h, w, 0.25)
    for (const u of [0.042, 0.958, rand()]) runoff(x + w * u, y + h, 0.62)
    block(x, y, w, h)
    fill(
      ramp(y, h, '#eae3d7', rand() < 0.45 ? '#c5bbaa' : '#b9af9f', '#877d70', '#504d47'),
      x,
      y,
      w,
      h,
    )
    fill('#fff7ead1', x, y, w, 0.017)
    fill('#291f194a', x + w - 0.038, y + 0.012, 0.038, h - 0.012)
    for (const u of [0.33, 0.67]) {
      fill('#352e234f', x + u * w, y, 0.013, h)
      fill('#ebe4d552', x + u * w + 0.014, y, 0.012, h)
    }
  }
  function vent(x: number, y: number, w: number) {
    fill('#23262a79', x - 0.026, y - 0.022, w + 0.052, 0.264)
    fill('#c7c5bd', x - 0.016, y - 0.013, w + 0.032, 0.222)
    fill('#1b2125', x, y, w, 0.202)
    for (let k = 0; k < 5; k++) {
      const top = y + k * 0.038
      fill('#485156', x + 0.012, top + 0.008, w - 0.024, 0.023)
      fill('#979d9b', x + 0.012, top + 0.008, w - 0.024, 0.011)
    }
    fill(ramp(y + 0.205, 0.112, '#1013138b', '#1e1c1900'), x - 0.02, y + 0.205, w + 0.04, 0.112)
  }
  const sheet = document.createElement('canvas')
  const patch =
    style === 3 ? { width: bondWidth, height: bondHeight, data: runningBond() } : cladding(style)
  sheet.width = patch.width
  sheet.height = patch.height
  sheet.getContext('2d')!.putImageData(new ImageData(patch.data, patch.width, patch.height), 0, 0)
  function material(x: number, y: number, w: number, h: number) {
    const width = w * claddingDensity
    const height = h * claddingDensity
    const sx = Math.floor((sheet.width - width) * patina())
    const unit = housing ? height / sidingCourses : 1
    const sy = unit * Math.floor(((sheet.height - height) * patina()) / unit)
    c.drawImage(sheet, sx, sy, width, height, x, y, w, h)
  }
  fill(glass ? '#3c505c' : office ? '#c7c3ba' : '#d4cfc5', 0, 0, 16, 16)
  if (style === 3) {
    // The mineral map already resolves the mortar. Preserve distinct
    // firing colours on adjacent bricks instead of blending across it.
    const smooth = c.imageSmoothingEnabled
    c.imageSmoothingEnabled = false
    c.drawImage(sheet, 0, 0, 16, 16)
    c.imageSmoothingEnabled = smooth
    // Narrow movement joints and flashing at the shelf angles.
    for (const edge of [0, 8]) {
      fill('#211c185d', edge, 0, 0.021, 16)
      fill('#ffffff37', edge + 0.022, 0, 0.012, 16)
      fill('#30262370', 0, edge + 0.005, 16, 0.019)
      fill('#ffffff46', 0, edge + 0.024, 16, 0.011)
    }
  } else if (!glass) {
    for (let y = 0; y < 16; y += floor)
      for (let i = 0; i < bays; i++) material(i * span, y, span, floor)
  }
  for (let row = 0; row < 16 / floor; row++) {
    const y = row * floor
    if (glass || office) {
      if (glass) block(0, y, 16, floor)
      fill(ramp(y, 0.44, '#181b227c', '#14181900'), 0, y, 16, 0.44)
      metal(0, y + 0.39, 16, 0.055, true)
      metal(0, y + 3.18, 16, 0.071)
      fill(ramp(y + 3.25, 0.4, '#0f172075', '#0c112100'), 0, y + 3.25, 16, 0.4)
      if (office) fill('#20201b64', 0, y + 3.76, 16, 0.024)
    }
    for (let i = 0; i < bays; i++) {
      const x = span * i
      if (glass || office) {
        const inset = glass ? 0.06 : i % 2 ? 0.113 : 0.21
        fill(rand() < 0.45 ? '#ffffff0e' : '#1a140e0f', x, y, span, floor)
        if (glass) {
          const enamel = rand() < 0.6 ? '#455f6c' : '#3c535d'
          fill(ramp(y + 3.245, 0.729, '#162630', enamel, '#314854'), x, y + 3.245, span, 0.729)
          // Opaque insulated spandrels between slabs. The recessed gasket
          // catches light on the folded return nearest the mullion.
          for (const [top, h] of [
            [y + 0.009, 0.369],
            [y + 3.255, 0.715],
          ]) {
            material(x, top, span, h)
            fill(across(x + 0.061, 0.125, '#071013a9', '#19242900'), x + 0.061, top, 0.125, h)
            fill('#d3efff54', x + 0.092, top + 0.015, 0.011, h - 0.03)
            fill('#09151c9a', x + span - 0.04, top, 0.027, h)
            fill('#d7efff4c', x + span - 0.055, top, 0.012, h)
            fill('#0a121986', x + 0.063, top, span - 0.078, 0.012)
            fill('#d1ebf645', x + 0.063, top + h - 0.014, span - 0.112, 0.013)
          }
          // Pressure equalisation slots under the glazing sill.
          for (const u of [0.19, 0.81]) {
            fill('#081219bd', x + span * u - 0.044, y + 3.268, 0.088, 0.018)
            if (rain() < 0.49) runoff(x + span * u, y + 3.286, 0.29, rain, 0.56)
          }
          fill('#121b2180', x, y + 3.72, span, 0.024)
          fill('#abbdc462', x, y + 3.744, span, 0.012)
          if (rand() < 0.22) vent(x + 0.21, y + 3.39, 1.18)
        } else {
          // Precast jambs. Rebate shadows and exposed slab ends make the
          // alternating thicknesses readable from across the roadway.
          fill(across(x, 0.19, '#211d185d', '#00000000'), x, y, 0.19, floor)
          fill('#fff9e78b', x + 0.09, y, 0.017, floor)
          fill('#231e1c4c', x, y + 3.74, span, 0.026)
          fill('#ffffec70', x, y + 3.782, span, 0.019)
          // Sealant at a precast panel return, narrow bevel and the
          // shallow anchor pockets below each insulated window unit.
          fill('#2928267d', x + span - 0.047, y, 0.022, floor)
          fill('#fffbed86', x + span - 0.061, y, 0.013, floor)
          fill(ramp(y + 0.223, 0.068, '#26211d59', '#39393700'), x, y + 0.223, span, 0.068)
          fill('#fffdf690', x, y + 0.211, span, 0.012)
          fill('#28221d81', x, y + 0.223, span, 0.012)
          for (const u of [0.104, 0.9]) {
            fill('#29251f4b', x + span * u - 0.018, y + 3.518, 0.07, 0.067)
            fill('#fffcec60', x + span * u - 0.018, y + 3.576, 0.07, 0.012)
            fill('#5f574997', x + span * u, y + 3.536, 0.034, 0.034)
            fill('#fff7e98b', x + span * u, y + 3.57, 0.034, 0.011)
            if (rain() < 0.53) runoff(x + span * u + 0.017, y + 3.58, 0.37, rain, 0.73)
          }
          if (rand() < 0.29) vent(x + 0.37, y + 3.407, 1.26)
          runoff(x + 0.121, y + 3.248, 0.49)
        }
        opening(x + inset, y + 0.56, span - inset * 2, 2.51)
        metal(x, y, glass ? 0.055 : 0.059, floor, office)
        if (glass) metal(x + inset, y + 2.65, span - 2 * inset, 0.039)
        else metal(x + inset, y + 1.09, span - 2 * inset, 0.056)
      } else if (housing) {
        const pitch = floor / sidingCourses
        let joint = patina()
        for (let k = 0; k < sidingCourses; k++) {
          const top = y + k * pitch
          fill(ramp(top, pitch, '#14181d69', '#1a14080c', '#fffdf632'), x, top, span, pitch)
          fill('#201f1d82', x, top, span, 0.014)
          if (rand() < 0.65) fill(rand() < 0.4 ? '#ffffff13' : '#2e200e12', x, top, span, pitch)
          // A fine exposed lip, staggered butt joints and their painted
          // cut edges on 188 mm courses. Keep adjacent seams separated.
          fill('#fffdf962', x, top + pitch - 0.016, span, 0.013)
          joint = (joint + 0.31 + patina() * 0.38) % 1
          const edge = x + 0.24 + joint * (span - 0.48)
          fill('#372e217e', edge, top, 0.013, pitch)
          fill('#ffffef85', edge + 0.013, top + 0.011, 0.012, pitch - 0.012)
          fill('#4437332b', edge - 0.035, top + 0.018, 0.035, pitch - 0.032)
          // Nail heads sit just above the exposed edge of each lap.
          for (const nail of [edge - 0.042, edge + 0.054]) {
            fill('#32291d80', nail, top + pitch - 0.049, 0.015, 0.013)
            fill('#ede7d096', nail, top + pitch - 0.036, 0.015, 0.009)
          }
        }
        fill(across(x, 0.19, '#231b166b', '#31291b00'), x, y, 0.19, floor)
        metal(x, y, 0.058, floor, true)
        if (rand() < 0.38) vent(x + 3.034, y + 2.8, 0.413)
        opening(x + 0.57, y + 0.51, 2.86, 1.91)
        metal(x + 1.51, y + 0.51, 0.069, 1.91)
        metal(x + 2.43, y + 0.51, 0.069, 1.91)
        metal(x + 0.57, y + 1.85, 0.94, 0.049)
        // Hinge plates and the sash lock fit on the solid casement bars.
        for (const h of [0.68, 1.57]) {
          fill('#181f24', x + 0.533, y + h, 0.03, 0.107)
          fill('#abb5b5', x + 0.533, y + h, 0.009, 0.102)
        }
        fill('#1f2224', x + 1.522, y + 1.115, 0.045, 0.149)
        fill('#b5aaaa', x + 1.534, y + 1.125, 0.016, 0.101)
        sill(x + 0.38, y + 2.544, 3.24, 0.083)
      } else {
        const w = span - 1
        // Broader streaks on the brickwork clear of the metal jambs.
        for (const edge of [x + 0.32, x + span - 0.32])
          if (rain() < 0.51) runoff(edge, y + 0.62, 2.14, rain, 1.4)
        sill(x + 0.295, y + 0.46, w + 0.41, 0.16)
        opening(x + 0.5, y + 0.805, w, 2.1)
        metal(x + span * 0.5 - 0.039, y + 0.805, 0.078, 2.1)
        metal(x + 0.5, y + 1.475, w, 0.064)
        metal(x + 0.5, y + 1.93, w, 0.046)
        sill(x + 0.3, y + 3.03, w + 0.4, 0.14)
      }
    }
    if (office || glass) fill('#f6f0e476', 0, y + floor - 0.025, 16, 0.025)
  }
}
