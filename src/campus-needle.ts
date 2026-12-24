import * as T from 'three'
import { Fabric, tau, V, polar, enamel, graphite, glass, metal, stone } from './campus-kit.ts'
import { crown, deckGlass } from './needle-crown.ts'
import { frame, lifts } from './needle-frame.ts'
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
  frame(g)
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
  crown(g)
  const root = g.finish()
  needleFinishes(root)
  deckGlass(root)
  return lifts(root)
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
  glass.envMapIntensity = 1.55
  glass.roughness = 0.12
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
    float bandCount=48.;
    float level=(h-151.84)/4.13;
    if(h<8.){bandCount=60.;level=(h-.95)/5.4;}
    else if(h<40.){bandCount=56.;level=(h-31.45)/4.;}
    else if(h<140.){level=fract(h*.49);bandCount=12.;}
    else if(h>165.){level=(h-167.44)/1.64;bandCount=24.;}
    else if(h>157.){level=(h-157.61)/3.4;bandCount=48.;}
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
    float lintel=1.-smoothstep(.003,.022,abs(level-.84));
    float light=lintel*smoothstep(.04,.1,.5-edge.x)*(.58+.45*bay);
    // Reflections in the sloped glazing change abruptly at each flat pane.
    // Derive the reflected sky angle in world space so it moves with flight.
    vec3 R=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
    float b=R.y+.008*(bay-.5);
    float skyLine=smoothstep(-.07,.035,b);
    float glint=pow(max(0.,dot(R,vec3(-.826,.092,-.556))),8.);
    vec3 env=mix(vec3(.009,.014,.02),vec3(.087,.126,.164),skyLine);
    env+=vec3(.34,.121,.036)*glint;
    env*=.32+.38*sky+.29*bay;
    // Short sight lines into the lobby and through occupied bays.
    float desk=smoothstep(.17,.21,level)*(1.-smoothstep(.29,.31,level));
    float curtain=smoothstep(.14,.28,edge.x)*smoothstep(.7,.84,bay);
    float recessed=smoothstep(.67,.82,bay)*(.105+.24*light);
    recessed*=1.-.69*desk;
    recessed+=curtain*.045*(.68+.32*cos(125.*u));

    float oa=1.-smoothstep(90.,440.,length(vViewPosition));
    float spill=(.011+recessed+.74*light*smoothstep(.22,.41,bay))*indoor;
    diffuseColor.rgb*=mix(.54,1.22,shade)*(.6+.4*wall);
    float loupe=step(150.,h)*step(h,157.);
    float gallery=step(157.,h)*step(h,161.2);
    float slot=step(.09,level)*step(level,.77);
    float panorama=1.-smoothstep(.12,.33,abs(level-.49));
    float window=panorama*(.04+.13*bay*bay);
    totalEmissiveRadiance*=mix(.024,spill,oa)*mix(1.,.36,sky)*(1.-.79*loupe);
    totalEmissiveRadiance+=pane*(env*(1.-.78*loupe)+gallery*slot*window*vec3(1.,.53,.19));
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
    float wash=.061+.25*exp(-abs(h-9.)*.1)+.12*exp(-abs(h-140.)*.1);
    wash+=.12*exp(-abs(h-39.)*.15);
    if (h>148.5 && r>9.2){
      float rim=smoothstep(10.,16.8,r);
      vec2 rad=p.xz/r;
      float flange=1.-smoothstep(.36,.79,abs(dot(needleNormal.xz,vec2(-rad.y,rad.x))));
      // The narrow, light-catching flange faces the ground. The deep web
      // between two adjacent beams is sheltered from direct illumination.
      float web=flange+.24*(1.-flange);
      wash=(.19+.27*rim)*web;
      beam=(.46+.31*rim)*weather*web;
    }
    if(h>160.9){
      // Narrow standing seams across the radial roof panels. The center
      // cap shades the upslope ends of the panels.
      float az=atan(p.z,p.x+1.e-6)*11.4591559;
      float rib=abs(fract(az+.5)-.5);
      float w=max(fwidth(az),.0001);
      float joint=(1.-smoothstep(.006,.006+w,rib))*min(1.,.025/w);
      beam=(.62+.29*smoothstep(6.8,12.,r))*(1.-.33*joint+oxide);
      wash=.055+1.14*exp(-abs(h-165.72)*1.03);
    }
    diffuseColor.rgb*=beam;
    totalEmissiveRadiance*=wash*beam;
  `,
      )
  }
}
