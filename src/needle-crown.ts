import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Fabric, V, tau, polar, enamel, metal, graphite } from './campus-kit.ts'

// All stations are (radius, height over the plaza) in metres. Half-sections
// leave the gaps between the radial ribs and the slats of the halo open.
export function crown(g: Fabric) {
  const origin = V(0, 0, 0)
  const yellow = 0xc1aa69,
    oldGold = 0x998656,
    trim = 0xb3ada0
  function turn(color: number, finish: Parameters<Fabric['place']>[3], points: number[][], n = 96) {
    const curve = points.map(([r, h]) => new T.Vector2(r, h))
    g.place(new T.LatheGeometry(curve, n), color, origin, finish)
  }
  // Shadowed service well and ring girder. The six legs bear on the
  // girder, leaving an opening between the pairs up to the underside.
  turn(
    0x36373a,
    'paint',
    [
      [0.01, 149.46],
      [3.5, 149.46],
      [3.8, 149.7],
      [9.44, 149.7],
      [9.44, 151.8],
    ],
    48,
  )
  turn(
    0xd5cdbe,
    'wash',
    [
      [9.3, 150.04],
      [9.3, 149.21],
      [9.41, 149.15],
      [10.3, 149.15],
      [10.45, 149.24],
      [10.45, 150.02],
    ],
    72,
  )
  for (let j = 0; j < 6; j++) {
    const a = (j * tau) / 6
    const p = polar(a, 6.06, 149.39)
    g.box(0x585852, p.x, p.y, p.z, 6.7, 0.56, 0.42, 'paint', -a)
  }

  // Tapered canoe beams around the rotating glass floor, deep at the
  // bearing and swept up to the knife edge of the lower saucer.
  turn(0x52616f, 'alloy', [
    [9.36, 150.18],
    [10.56, 149.58],
    [12.7, 149.81],
    [14.21, 150.16],
    [15.35, 150.61],
    [15.69, 150.91],
    [15.15, 151.66],
    [15.15, 152.4],
  ])
  turn(
    0x938775,
    'alloy',
    [
      [14.12, 150.065],
      [14.23, 150.087],
      [14.26, 150.2],
    ],
    72,
  )
  turn(
    0x837561,
    'alloy',
    [
      [15.62, 150.828],
      [15.74, 150.87],
      [15.68, 151.01],
    ],
    72,
  )
  const curve = [
    [10.12, 149.19],
    [11.86, 149.26],
    [13.4, 149.45],
    [14.83, 149.77],
    [16.19, 150.23],
    [16.93, 150.66],
    [16.93, 151.02],
    [15.1, 151.86],
    [10.12, 151.77],
  ]
  const shape = new T.Shape(curve.map(([r, h]) => new T.Vector2(r, h)))
  const rib = new T.ExtrudeGeometry(shape, { depth: 0.19, bevelEnabled: false }).translate(
    0,
    0,
    -0.095,
  )
  const axis = V(0, 1, 0)
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48
    g.place(rib.clone(), 0xe8e1cf, origin, 'wash', new T.Quaternion().setFromAxisAngle(axis, -a))
    const shoe = polar(a, 10.18, 149.55)
    g.box(trim, shoe.x, shoe.y, shoe.z, 0.55, 0.69, 0.38, 'paint', -a)
  }
  turn(0x736453, 'alloy', [
    [14.83, 151.63],
    [15.18, 151.72],
    [15.19, 151.93],
    [14.83, 152.03],
  ])
  turn(
    0x29383f,
    'interior',
    [
      [15.03, 151.84],
      [16.01, 155.97],
    ],
    48,
  )
  turn(0xa9936e, 'alloy', [
    [15.89, 155.6],
    [16.81, 155.75],
    [16.87, 155.92],
    [16.71, 156.03],
    [15.95, 156.04],
  ])
  turn(
    0x62594e,
    'paint',
    [
      [15.91, 155.97],
      [16.96, 156.28],
      [17.41, 157.46],
    ],
    72,
  )

  // A gold perimeter flashing surrounds the open lattice between decks.
  // The radial supports and concentric blades have different pitch.
  for (let k = 0; k < 10; k++) {
    const r = 16.94 + k * 0.305,
      y = 156.26 + 0.166 * (r - 16.94)
    turn(
      k % 3 === 0 ? 0xad905b : 0x8f764c,
      'alloy',
      [
        [r, y - 0.054],
        [r + 0.124, y + 0.034],
        [r, y + 0.064],
      ],
      72,
    )
  }
  turn(yellow, 'alloy', [
    [19.67, 156.8],
    [21.24, 156.84],
    [21.26, 157.01],
    [19.59, 157.39],
    [19.56, 157.21],
  ])
  turn(
    0x453d34,
    'paint',
    [
      [21.25, 156.84],
      [21.285, 156.89],
      [21.285, 156.94],
    ],
    96,
  )
  turn(0xb19255, 'alloy', [
    [16.92, 157.27],
    [17.61, 157.46],
    [17.58, 157.61],
    [16.96, 157.62],
  ])
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48
    g.beam(0x524839, polar(a, 15.09, 151.79), polar(a, 16.06, 155.9), 0.05, 'alloy', 0.056)
    const p = polar(a, 18.82, 156.6)
    g.box(oldGold, p.x, p.y, p.z, 4.75, 0.18, 0.103, 'alloy', -a, 0, 0.154)
    g.beam(0xb6a077, polar(a, 17.23, 157.52), polar(a, 20.2, 156.78), 0.085, 'alloy', 0.092)
  }

  turn(0xa7a59d, 'wash', [
    [17.4, 157.4],
    [17.43, 157.61],
    [17.35, 157.63],
    [0.01, 157.63],
  ])
  turn(
    0x475963,
    'interior',
    [
      [13.29, 157.61],
      [13.65, 161.01],
    ],
    48,
  )
  turn(0x373e42, 'paint', [
    [13.54, 160.64],
    [15.58, 160.86],
    [15.66, 161.02],
  ])
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48
    g.beam(0x8d8b7e, polar(a, 13.31, 157.62), polar(a, 13.69, 160.78), 0.084, 'alloy', 0.102)
    const clip = polar(a, 17.25, 157.84)
    g.box(0x4f5756, clip.x, clip.y, clip.z, 0.21, 0.45, 0.32, 'alloy', -a)
    const tip = polar(a, 18.04, 160.98)
    g.box(trim, tip.x, tip.y, tip.z, 0.34, 0.072, 0.2, 'alloy', -a)
    if (i % 2 === 0) {
      const b = a + tau / 96
      for (const sign of [-1, 1]) {
        const foot = polar(b + 0.04 * sign, 16.88, 157.85)
        g.box(0x778489, foot.x, foot.y, foot.z, 0.48, 0.45, 0.059, 'alloy', -b)
      }
    }
  }
  // Roof slope falls 0.353 m per metre between the upper neck and the eaves.
  // Turn the neck through the small reverse curve beneath the service cab.
  turn(0xf0eee5, 'wash', [
    [15.63, 160.949],
    [15.7, 161.02],
    [15.48, 161.13],
    [6.37, 164.34],
    [5.79, 164.61],
    [5.38, 164.96],
    [5.25, 165.33],
    [5.29, 165.68],
    [5.47, 166.01],
    [5.98, 166.52],
    [6.99, 167.17],
    [6.93, 167.35],
    [6.64, 167.49],
    [5.02, 167.6],
  ])
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24
    const lamp = polar(a, 15.12, 161.29)
    g.box(0xd6d0c4, lamp.x, lamp.y, lamp.z, 0.34, 0.21, 1.18, 'paint', -a, 0, -0.22)
    const vent = polar(a, 6.32, 164.5)
    if (i % 4 === 0) g.box(0xc9c8c2, vent.x, vent.y, vent.z, 0.67, 0.59, 0.47, 'wash', -a, 0, -0.15)
  }

  // Aviation mast, access rail, antenna housings and a red aircraft beacon.
  turn(
    0x3d4044,
    'interior',
    [
      [5.52, 167.44],
      [5.14, 169.08],
    ],
    24,
  )
  turn(
    0x756e64,
    'paint',
    [
      [5.14, 168.99],
      [5.19, 169.13],
      [0.01, 169.13],
    ],
    48,
  )
  g.ring(0x67635b, 169.94, 1.7, 1.76, 1.64, 'alloy', 0, 0, 16)
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24
    g.beam(trim, polar(a, 5.54, 167.45), polar(a, 5.17, 169.07), 0.054, 'alloy', 0.088)
    g.beam(metal, polar(a, 4.81, 169.1), polar(a, 4.81, 170.05), 0.044, 'alloy', 0.055)
    for (const h of [169.6, 170.04])
      g.beam(metal, polar(a, 4.81, h), polar(a + tau / 24, 4.81, h), 0.051, 'alloy', 0.042)
    if (i % 3 === 0) {
      const p = polar(a, 3.58, 169.53)
      g.box(0x73716f, p.x, p.y, p.z, 1.03, 0.82, 0.89, 'alloy', -a)
      g.box(0x383938, p.x, 169.96, p.z, 0.82, 0.063, 0.62, 'paint', -a)
    }
  }
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3
    g.beam(0x9f7941, polar(a, 1.05, 170.61), polar(a, 0.17, 183.6), 0.094, 'alloy')
    for (let j = 0; j < 7; j++) {
      const y = 170.74 + j * 1.84,
        r = 1.043 - j * 0.125
      g.beam(0x8d8476, polar(a, r, y), polar(a + tau / 3, r, y), 0.048, 'alloy', 0.047)
      g.beam(
        0x827b72,
        polar(a, r, y),
        polar(a + tau / 3, r - 0.125, y + 1.84),
        0.028,
        'alloy',
        0.038,
      )
    }
  }
  g.ring(graphite, 183.66, 0.26, 0.34, 0.33, 'paint', 0, 0, 12)
  g.ring(0xff4023, 184.1, 0.138, 0.155, 0.6, 'light', 0, 0, 10)
}

export function deckGlass(parent: T.Group) {
  // The barrier is frameless. Give each actual pane a flat normal for the
  // reflected sky, leaving the view through to the benches and gallery.
  const mat = new T.MeshStandardMaterial({
    color: 0x82a8ab,
    roughness: 0.095,
    metalness: 0.36,
    envMapIntensity: 2.4,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    flatShading: true,
  })
  mat.onBeforeCompile = (shader) => {
    shader.defines = { ...shader.defines, USE_UV: '' }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float grazing=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      float edge=abs(fract(vUv.x*48.+.5)-.5);
      float w=max(.0001,fwidth(vUv.x)*48.);
      float joint=(1.-smoothstep(.008,.008+w,edge))*min(1.,.02/w);
      float seat=step(1.5,vUv.y);
      float rim=mix(smoothstep(.986,1.,vUv.y),smoothstep(.471,.489,max(abs(vUv.x-.5),abs(vUv.y-2.5))),seat);
      joint*=1.-seat;
      diffuseColor.a=.163+.47*grazing+.21*joint+.28*rim+.064*seat;
      outgoingLight+=vec3(.039,.084,.086)*(.36+rim+joint);
      #include <opaque_fragment>
    `,
    )
  }
  // Use a second UV band for the laminated glass bench edges. The seats
  // and barrier stay together in one transparent batch and collision mesh.
  const panes = new T.CylinderGeometry(18.04, 17.22, 3.35, 48, 1, true)
  const parts: T.BufferGeometry[] = [panes.translate(0, 159.305, 0)]
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.25) * tau) / 24
    const p = polar(a, 16.86, 158.09)
    const seat = new T.BoxGeometry(0.74, 0.064, 1.83)
    const uv = seat.attributes.uv
    for (let j = 0; j < uv.count; j++) uv.setY(j, uv.getY(j) + 2)
    parts.push(seat.rotateY(-a).translate(p.x, p.y, p.z))
  }
  const glass = new T.Mesh(mergeGeometries(parts), mat)
  glass.name = 'Space Needle barrier glass'
  glass.userData.campusSolid = true
  glass.renderOrder = 1
  parent.add(glass)
}
