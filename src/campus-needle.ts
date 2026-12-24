import * as T from 'three'
import { Fabric } from './campus-kit.ts'
import { crown, deckGlass } from './needle-crown.ts'
import { frame, lifts } from './needle-frame.ts'
import { pavilion } from './needle-pavilion.ts'
import { campus } from './campus-sites.ts'

/** Needle on the local survey origin. Dimensions refer to the plaza datum. */
export function needle(scene: T.Scene) {
  const g = new Fabric(scene, campus.needle)
  pavilion(g)
  frame(g)
  crown(g)
  const root = g.finish()
  // Include the physical aviation beacon above the metal mast cap.
  root.getObjectByName('Space Needle light')!.userData.campusSolid = true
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
  glass.flatShading = true
  glass.envMapIntensity = 1.28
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
    float radius=length(p.xz);
    if(h<11.){
      float top=4.35+5.7*fract(az+1./6.);
      level=radius>18.2?(h-(top-4.07))/4.07:(h-.60)/4.45;
      bandCount=60.;
    }
    else if(h<40.){bandCount=60.;level=(h-30.6)/3.55;}
    else if(h<140.){level=fract(h*.49);bandCount=12.;}
    else if(h>165.){level=(h-167.44)/1.64;bandCount=24.;}
    else if(h>157.){level=(h-157.61)/3.4;bandCount=48.;}
    float u=az*bandCount;
    if(h>26. && h<40.){
      // Align ten bays to each of the three flat Skyline window walls.
      float sector=floor(az*3.+.25);
      float along=radius*sin((az-(sector+.25)/3.)*6.2831853);
      u=along/1.56+5.+20.*mod(sector,3.);
    }
    vec2 edge=abs(fract(vec2(u,level))-.5);
    float pane=smoothstep(.0,.045,.5-edge.x)*smoothstep(.0,.073,.5-edge.y);
    float bay=fract(sin(floor(u+bandCount)*12.9898+bandCount)*14758.5453);
    float shade=.43+.44*(1.-level)+.19*bay;
    float wall=1.-smoothstep(.4,.53,abs(level-.5));
    vec3 eye=normalize(vViewPosition);
    float facing=clamp(dot(normal,eye),.0,1.);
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
    if(h<11. && radius<18.2) spill+=(.24*indoor+.2*desk)*pane;
    diffuseColor.rgb*=mix(.54,1.22,shade)*(.6+.4*wall);
    float loupe=step(150.,h)*step(h,157.);
    float gallery=step(157.,h)*step(h,161.2);
    float slot=step(.09,level)*step(level,.77);
    float panorama=1.-smoothstep(.12,.33,abs(level-.49));
    float window=panorama*(.025+.08*bay*bay);
    if(gallery>0. && oa>.01){
      // The interior is set back from the glazing. Reproject the far wall
      // along the view ray so its ribs and counters pass behind the frames.
      vec3 V=inverseTransformDirection(eye,viewMatrix);
      float phi=(az+1./12.)*6.2831853;
      vec2 radial=vec2(cos(phi),sin(phi));
      vec2 tangent=vec2(-radial.y,radial.x);
      float depth=1.84/max(.31,dot(radial,V.xz));
      vec2 room=vec2(u,level)-depth*vec2(dot(tangent,V.xz)/1.76,V.y/3.4);
      float cell=fract(sin(22.4*mod(floor(room.x),48.)+1.7)*13758.5453);
      float jamb=smoothstep(.032,.056,abs(fract(room.x)-.5));
      float counter=smoothstep(.31,.32,room.y);
      float beam=1.-smoothstep(.009,.018,abs(room.y-.723));
      float wallLamp=(.02+cell*.19)*mix(.28,1.,counter)+beam*.27;
      float inside=step(.02,room.y)*step(room.y,.884);
      window=mix(window,wallLamp*inside*jamb,oa);
      spill*=.68;
    }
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
    if(abs(h-157.63)<.025 && r>13.){
      // Flush wedge pavers, a drainage strip and contact shade at both
      // edges of the walk. Box-filter seams at a distance.
      vec2 q=vec2(atan(p.z,p.x)*15.278875, (r-13.35)*1.67);
      vec2 grid=abs(fract(q+.5)-.5);
      vec2 w=max(fwidth(q),vec2(.0001));
      vec2 joint=(1.-smoothstep(vec2(.004),vec2(.004)+w,grid))*min(vec2(1.),.012/w);
      vec2 cell=floor(q+.5);
      cell.x=mod(cell.x,96.);
      float tone=fract(sin(dot(cell,vec2(31.7,73.36)))*13758.31);
      float gutter=1.-smoothstep(.038,.06,abs(r-16.47));
      float shade=smoothstep(13.25,14.32,r)*(1.-smoothstep(16.18,17.3,r));
      beam=(.73+.17*tone)*(.43+.57*shade)*(1.-.48*max(joint.x,joint.y))*(1.-.68*gutter);
      wash=.038;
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
