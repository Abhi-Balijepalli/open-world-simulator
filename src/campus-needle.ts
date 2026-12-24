import * as T from 'three'
import { Fabric, tau, V, polar, enamel, graphite, glass, metal, stone } from './campus-kit.ts'
import { campus } from './campus-sites.ts'

/** Needle on the local survey origin. Dimensions refer to the plaza datum. */
export function needle(scene: T.Scene) {
  const g = new Fabric(scene, campus.needle)
  // Ground pavilion and lobby. The triple buttresses pass through the roof.
  g.ring(stone, 0.25, 19.2, 19.5, 2)
  g.ring(glass, 3.65, 17.3, 17.3, 5.4, 'interior')
  // Sills and shaded entrance head under the cantilevered pavilion.
  g.ring(graphite, 1.27, 17.5, 17.53, 0.22, 'alloy')
  g.ring(0x71777a, 4.86, 17.44, 17.44, 0.14, 'alloy')
  g.ring(0x565956, 6.11, 18.92, 17.41, 0.32)
  g.ring(enamel, 6.47, 18.4, 19.2, 0.42)
  g.ring(metal, 6.8, 13.1, 18.5, 0.52, 'alloy')
  for (let i = 0; i < 60; i++) {
    const a = (tau * i) / 60
    g.beam(enamel, polar(a, 17.36, 0.95), polar(a, 17.36, 6.42), 0.115)
  }
  for (const j of [-1, 1]) {
    const m = V(j * 4.4, 0, 20.4)
    g.beam(enamel, m, V(m.x, 5.8, 19), 0.23)
  }
  for (const side of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const y = 1.25 - k * 0.173
      g.box(
        k % 2 === 0 ? 0xb3afa4 : 0xb8b5ae,
        0,
        y - 0.19,
        side * (18.97 + k * 0.51),
        10.8,
        0.38,
        0.55,
      )
    }
    for (const edge of [-1, 1]) {
      g.box(0xa2a099, edge * 5.48, 0.51, side * 20.4, 0.31, 1.12, 3.59)
      g.beam(
        metal,
        V(edge * 5.48, 2.18, side * 19.18),
        V(edge * 5.48, 1.29, side * 21.81),
        0.083,
        'alloy',
      )
      for (const k of [0, 1])
        g.box(
          0x555d5c,
          edge * 5.48,
          1.56 - k * 0.442,
          side * (19.18 + 2.63 * k),
          0.09,
          1.22 - k * 0.85,
          0.09,
        )
    }
    for (let i = -3; i <= 3; i++)
      g.box(metal, i * 1.46, 3.14, side * 17.44, 0.094, 3.76, 0.15, 'alloy')
    g.box(0x313d40, 0, 4.77, side * 17.55, 9.91, 0.23, 0.28, 'alloy')
    for (let i = -3; i < 3; i++) {
      if (i % 3 === 0) continue
      g.box(metal, i * 1.46 + 0.2, 2.44, side * 17.53, 0.053, 0.74, 0.16, 'alloy')
    }
    g.box(0x425866, 0, 3.16, side * 17.34, 9.82, 3.88, 0.12, 'interior')
    g.box(0x676d6d, 0, 5.46, side * 18, 11.35, 0.3, 4.95, 'alloy')
    g.box(0xd8d5cb, 0, 5.73, side * 18, 11.55, 0.26, 5.21)
  }
  // Thick glazing plinth with a shadow reveal around the plaza.
  g.ring(0x686b68, 1.08, 19.29, 19.36, 0.12, 'alloy')
  g.ring(0x80827d, 0.19, 19.55, 19.67, 0.39)
  // Open core, exposed rails, X bracing and the separate lift cars.
  g.ring(0x282e32, 75, 2.26, 2.4, 150, 'paint', 0, 0, 6)
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3 - 0.54
    for (let n = 0; n < 22; n++) {
      const y = 7 + n * 6.4
      for (const side of [-1, 1])
        g.beam(
          0x667076,
          polar(a + side * 0.46, 3.4, y),
          polar(a - side * 0.46, 3.4, y + 6.4),
          0.142,
          'alloy',
          0.165,
        )
    }
    for (const side of [-1, 1]) {
      g.beam(graphite, polar(a + side * 0.46, 3.4, 5), polar(a + side * 0.46, 3.4, 150), 0.4)
      g.beam(
        metal,
        polar(a + Math.PI + side * 0.4, 3.55, 7),
        polar(a + Math.PI + side * 0.4, 3.55, 150),
        0.19,
        'alloy',
      )
      const guide = (r: number, y: number) => polar(a + Math.PI + side * 0.364, r, y)
      g.beam(0xb9bcb6, guide(3.93, 6), guide(3.93, 148), 0.115, 'alloy', 0.175)
      g.beam(0x202931, guide(3.71, 6), guide(3.71, 148), 0.095, 'paint', 0.12)
      for (let y = 12; y < 148; y += 12.8)
        g.beam(0x898e8b, guide(3.19, y), guide(4.18, y), 0.21, 'alloy', 0.23)
      // Tapered beam webs follow a curved, pinched waist. Two beam pairs
      // split each leg under the saucer and anchor the hexagonal support.
      const section = (t: number) => {
        const lateral = side * (2.55 + 1.45 * t)
        const radial = 5.46 + (t < 0.5 ? 43 : 21) * (t - 0.5) ** 2
        const y = t * 150.21
        return polar(a, radial, y).add(polar(a + Math.PI * 0.5, lateral, 0))
      }
      for (let j = 0; j < 24; j++) {
        const p = section(j / 24),
          q = section((j + 1) / 24)
        // I-beams with flanges and a slightly recessed, darker web.
        const tangent = q.clone().sub(p)
        const tilt = -Math.atan2(tangent.x * Math.cos(a) + tangent.z * Math.sin(a), tangent.y)
        const mid = p.clone().lerp(q, 0.5),
          length = tangent.length() + 0.045
        const width = 1.58 - 0.44 * Math.sin((Math.PI * j) / 24)
        g.box(0xa5a7a3, mid.x, mid.y, mid.z, width, length, 1.26, 'wash', -a, 0, tilt)
        for (const edge of [-0.64, 0.64]) {
          const m = mid.clone().add(polar(a + Math.PI * 0.5, edge, 0))
          g.box(enamel, m.x, m.y, m.z, width + 0.58, length, 0.15, 'wash', -a, 0, tilt)
        }
      }
      for (let n = 0; n < 7; n++) {
        const t = 0.31 + n * 0.065
        g.beam(0xb6b7b5, section(t), polar(a + side * 0.37, 3.44, t * 150.21), 0.19)
      }
    }
    const cab = polar(a + Math.PI, 4.36, [102, 56, 124][i])
    const yaw = -a - Math.PI
    g.box(0xd38f32, cab.x, cab.y, cab.z, 2.97, 5.3, 3.12, 'alloy', yaw)
    for (const y of [-2.63, 2.66]) {
      g.box(0x737b7e, cab.x, cab.y + y, cab.z, 3.12, 0.29, 3.29, 'alloy', yaw)
    }
    for (const dy of [-1.25, 0.81]) {
      const p = polar(a + Math.PI, 4.75, cab.y + dy)
      g.box(0x1d303f, p.x, p.y, p.z, 2.43, 1.16, 3.26, 'interior', yaw)
      g.box(enamel, p.x, p.y + 0.8, p.z, 2.5, 0.18, 3.36, 'paint', yaw)
    }
  }
  // The lower event floor and its downturned perimeter lip.
  g.ring(0xc5c4bd, 29, 13.9, 7.55, 4)
  g.ring(0x676b6d, 30.8, 14.04, 13.15, 0.46, 'alloy')
  g.ring(0x53626e, 31.2, 14.2, 14, 0.65)
  g.ring(glass, 33.45, 14.87, 14, 4, 'interior')
  g.ring(enamel, 35.8, 14.9, 16.05, 1.15)
  g.ring(0xbebdb9, 36.9, 7, 14.9, 1.25)
  for (let i = 0; i < 56; i++) {
    const a = (tau * i) / 56
    g.beam(enamel, polar(a, 14.05, 31.3), polar(a, 14.94, 35.8), 0.066)
  }
  // Inverted saucer. Repeated long exposed structural ribs beneath the
  // Loupe distinguish the rim from the much thinner observation canopy.
  g.ring(0x303839, 146.71, 7.82, 6.97, 0.82, 'alloy')
  g.ring(0x595855, 147.6, 10.65, 5.4, 2.2)
  g.ring(0x434744, 150.1, 16.55, 10.5, 3)
  g.ring(0xc3c2b9, 151.74, 17.7, 16.55, 0.36)
  g.ring(0x363e40, 151.99, 16.86, 17.65, 0.23, 'alloy')
  g.ring(0x32414a, 154.19, 17.48, 17.33, 0.18, 'alloy')
  g.ring(0x243443, 154.25, 18.3, 16.45, 4.8, 'interior')
  g.ring(0x696c70, 156.78, 18.65, 18.27, 0.25)
  for (let i = 0; i < 72; i++) {
    const a = (tau * i) / 72
    const p = polar(a, 12.65, 149.37)
    g.box(0xc5c3b9, p.x, p.y, p.z, 9.74, 0.82, 0.22, 'wash', -a, 0, 0.396)
    g.beam(metal, polar(a, 16.5, 151.93), polar(a, 18.4, 156.7), 0.061, 'alloy', 0.14)
    g.beam(0x93948b, polar(a, 17.9, 155.9), polar(a, 21.35, 157.62), 0.113, 'alloy', 0.138)
  }
  for (const j of [0, 2, 4, 6, 7]) {
    const r = 18.3 + 0.43 * j
    g.place(
      new T.TorusGeometry(r, j === 7 ? 0.18 : 0.075, 4, 72).rotateX(Math.PI / 2),
      stone,
      V(0, 156.56 + j * 0.16, 0),
    )
  }
  g.ring(graphite, 156.97, 19.6, 18.86, 0.18, 'alloy')
  g.ring(0xc7c7c2, 157.22, 20.4, 19, 0.48)
  g.ring(0x6c7272, 157.49, 18.96, 19.15, 0.1)
  g.ring(0x3d5361, 159.26, 16.19, 15.87, 3.65, 'interior')
  for (let i = 0; i < 48; i++) {
    const a = (tau * i) / 48
    g.beam(0x959897, polar(a, 15.96, 157.36), polar(a, 16.28, 161.1), 0.068, 'alloy', 0.11)
    const pos = polar(a, 18.91, 158.94)
    // Fine glass guard panel hardware around the outdoor viewing terrace.
    g.box(0x9fb5b1, pos.x, pos.y + 0.2, pos.z, 0.054, 3.35, 0.041, 'alloy', -a, 0, -0.206)
    const bracket = polar(a, 18.52, 157.73)
    g.box(0x333f43, bracket.x, bracket.y, bracket.z, 0.26, 0.5, 0.41, 'alloy', -a)
    if (i % 2 === 0) {
      const foot = polar(a + tau / 96, 18.11, 157.76)
      g.box(0x434f4f, foot.x, foot.y, foot.z, 0.25, 0.46, 1.19, 'alloy', -a - tau / 96)
      const bench = polar(a + tau / 96, 17.93, 158.03)
      g.box(0x7b9492, bench.x, bench.y, bench.z, 0.67, 0.11, 1.85, 'alloy', -a - tau / 96)
    }
  }
  for (const y of [157.64, 160.74])
    g.place(
      new T.TorusGeometry(18.67 + (y - 157.6) * 0.18, 0.05, 4, 72).rotateX(Math.PI / 2),
      enamel,
      V(0, y, 0),
    )
  g.ring(0x535959, 160.96, 17.68, 16.87, 0.18, 'alloy')
  g.ring(enamel, 161.23, 17.41, 17.6, 0.42, 'wash')
  g.ring(0xf1eee7, 162.56, 6.72, 17.43, 2.29, 'wash')
  g.ring(0x7f827f, 163.73, 6.96, 7.42, 0.31, 'alloy')
  g.ring(enamel, 164.5, 5.14, 6.74, 1.69)
  g.ring(0xdadbd8, 166.03, 7.73, 5, 1.45)
  g.ring(0x7c8081, 166.77, 7.62, 7.74, 0.14, 'alloy')
  g.ring(graphite, 167.98, 5.33, 6.07, 2.41, 'interior')
  g.ring(stone, 169.2, 4.96, 5.63, 0.38)
  g.ring(metal, 170.08, 2.15, 2.24, 1.53, 'alloy')
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24
    g.beam(metal, polar(a, 6.12, 166.82), polar(a, 5.34, 169.1), 0.079, 'alloy')
    if (i % 3 === 0) g.beam(0x64696c, polar(a, 3.37, 169), polar(a, 3.37, 170.85), 0.28)
  }
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3
    for (let j = 0; j < 8; j++) {
      const y = 170 + j * 1.7,
        r = 1.32 - j * 0.134
      g.beam(0xb3a28a, polar(a, r, y), polar(a, r - 0.134, y + 1.7), 0.112, 'alloy')
      g.beam(metal, polar(a, r, y), polar(a + tau / 3, r - 0.134, y + 1.7), 0.047)
      g.beam(metal, polar(a, r, y), polar(a + tau / 3, r, y), 0.047)
    }
  }
  g.ring(graphite, 183.66, 0.39, 0.61, 0.33)
  g.ring(0xff4834, 184.1, 0.22, 0.27, 0.6, 'light')
  needleFinishes(g.finish())
}
// These two lit finishes are exclusive to the Needle. Keep the nightLighting
// uniforms shared with the campus so the shader follows the active exposure.
function needleFinishes(root: T.Group) {
  const material = (name: string) =>
    (
      root.getObjectByName('Space Needle ' + name) as T.Mesh<
        T.BufferGeometry,
        T.MeshStandardMaterial
      >
    ).material
  const glass = material('interior')
  glass.envMapIntensity = 1.18
  glass.roughness = 0.17
  glass.metalness = 0.59
  glass.onBeforeCompile = (shader) => {
    const fields = 'varying vec3 needlePosition;\n'
    shader.vertexShader =
      fields +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    needlePosition=position;
  `,
      )
    shader.fragmentShader =
      fields +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
    #include <emissivemap_fragment>
    vec3 p=needlePosition;
    float h=p.y;
    float az=atan(p.z,p.x+1.e-6)/6.2831853;
    float bandCount=72.;
    float level=(h-151.85)/4.8;
    if(h<8.){bandCount=60.;level=(h-.95)/5.4;}
    else if(h<40.){bandCount=56.;level=(h-31.45)/4.;}
    else if(h<140.){level=fract(h*.49);bandCount=12.;}
    else if(h>165.){level=(h-166.775)/2.41;bandCount=24.;}
    else if(h>157.){level=(h-157.435)/3.65;bandCount=48.;}
    float u=az*bandCount;
    vec2 edge=abs(fract(vec2(u,level))-.5);
    float pane=smoothstep(.0,.045,.5-edge.x)*smoothstep(.0,.073,.5-edge.y);
    float bay=fract(sin(floor(u+bandCount)*12.9898+bandCount)*14758.5453);
    float shade=.43+.44*(1.-level)+.19*bay;
    float wall=1.-smoothstep(.4,.53,abs(level-.5));
    vec3 eye=normalize(vViewPosition);
    float facing=clamp(dot(normalize(vNormal),eye),.0,1.);
    float sky=pow(1.-facing,3.);
    float indoor=step(.09,level)*step(level,.89)*pane;
    float lintel=1.-smoothstep(.013,.05,abs(level-.77));
    float light=lintel*smoothstep(.05,.29,.5-edge.x)*(.58+.45*bay);
    // Short sight lines into the lobby and through occupied bays.
    float desk=smoothstep(.17,.21,level)*(1.-smoothstep(.29,.31,level));
    float curtain=smoothstep(.14,.28,edge.x)*smoothstep(.7,.84,bay);
    float recessed=smoothstep(.67,.82,bay)*(.105+.24*light);
    recessed*=1.-.69*desk;
    recessed+=curtain*.045*(.68+.32*cos(125.*u));

    float oa=1.-smoothstep(90.,440.,length(vViewPosition));
    float spill=(.011+recessed+.74*light*smoothstep(.22,.41,bay))*indoor;
    diffuseColor.rgb*=mix(.54,1.22,shade)*(.6+.4*wall);
    totalEmissiveRadiance*=mix(.039,spill,oa)*mix(1.,.36,sky);
  `,
      )
  }
  const paint = material('wash')
  paint.roughness = 0.61
  paint.onBeforeCompile = (shader) => {
    const fields = 'varying vec3 needlePosition; varying vec3 needleNormal;\n'
    shader.vertexShader =
      fields +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    needlePosition=position;
    needleNormal=normal;
  `,
      )
    shader.fragmentShader =
      fields +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
    #include <emissivemap_fragment>
    vec3 p=needlePosition;
    float h=p.y;
    float r=length(p.xz);
    float exposure=clamp(dot(needleNormal.xz,p.xz/max(r,.05))*.5+.5,.0,1.);
    float steel=mix(.43,.96,exposure);
    float occlusion=1.-.52*smoothstep(137.,150.,h);
    float seam=abs(fract(h/6.25875+.5)-.5);
    float aa=max(fwidth(h)/6.25875,.0001);
    float weld=(1.-smoothstep(.003,.003+aa,seam))*min(1.,.008/aa);
    float oxide=.017*sin(p.x*8.+h*.43)+.016*sin(p.z*24.-h*.064);
    float weather=(1.+oxide-.32*weld);
    float beam=steel*occlusion*weather;
    float wash=.045+.17*exp(-abs(h-9.)*.1)+.12*exp(-abs(h-140.)*.1);
    wash+=.12*exp(-abs(h-39.)*.15);
    if(h>151.5){
      // Narrow standing seams across the radial roof panels. The center
      // cap shades the upslope ends of the panels.
      float az=atan(p.z,p.x+1.e-6)*11.4591559;
      float rib=abs(fract(az+.5)-.5);
      float w=max(fwidth(az),.0001);
      float joint=(1.-smoothstep(.006,.006+w,rib))*min(1.,.025/w);
      beam=(.62+.29*smoothstep(6.8,12.,r))*(1.-.33*joint+oxide);
      wash=.038;
    }
    diffuseColor.rgb*=beam;
    totalEmissiveRadiance*=wash*beam;
  `,
      )
  }
}
