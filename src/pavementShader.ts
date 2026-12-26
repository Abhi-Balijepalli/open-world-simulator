import { stallWidth } from './urbanNetwork.ts'
import { wearGLSL } from './pavementWear.ts'
import { pavingFinishGLSL } from './groundFinish.ts'

// Contact fades before the nearest possible edge of the moving window.
export const fixtureSpan = 48
export const fixtureFade = [12, 17.5] as const

// Coordinates in meters. Road space keeps the striping, drains and joints
// aligned through bends. A second, world-locked frame breaks up repetition.
export const pavementInputs = /* glsl */ `
  varying vec4 roadCoord;
  varying vec4 indexRoad;
`

const functions = /* glsl */ `
  ${wearGLSL}
  ${pavingFinishGLSL}
  uniform sampler2D pavingField;
  uniform float pavingDetail;
  float grain(vec2 p) { return texture2D(pavingField,p/128.).r; }

  // Area of the stripe inside one pixel. Preserve the energy of subpixel
  // markings without turning a distant lane into a continuous white line.
  float stripe(float d,float width,float pixel) {
    float h=max(.0001,pixel);
    return clamp((width-abs(d))/h+.5,0.,min(1.,2.*width/h));
  }
  float repeatAt(float x,float pitch) {
    return mod(x+pitch*.5,pitch)-pitch*.5;
  }
`

const surface = /* glsl */ `
  vec2 st=roadCoord.xy, city=roadCoord.zw;
  vec2 pixel=max(fwidth(st),vec2(.0001));
  float edge=abs(st.x),halfWidth=indexRoad.x;
  float start=st.y-indexRoad.y,finish=indexRoad.z-st.y;
  float dist=min(start,finish);
  float span=indexRoad.z-indexRoad.y;
  float path=step(1.5,indexRoad.w);
  float detail=1.-smoothstep(29.,98.,length(vViewPosition));
  vec4 abrasion=wearAt(city,dFdx(city),dFdy(city),detail*step(.5,pavingDetail));
  float age=grain(city*.138);
  float wear=grain(city*1.44);
  float fine=grain(city*9.);
  float raw=diffuseColor.g;
  // The base is a 3 m asphalt or 2 m cement scan. Resolve smaller stones
  // with a rotated .93 m repeat using a different part of the same scan.
  vec2 microUv=mat2(.81,-.587,.587,.81)*st/0.93;
  float relief=1.;
  vec2 bevel=vec2(0.);
  float coating=0.,polish=0.,metal=0.;
  if (pavingDetail>.5 && detail>0.) {
    float chip=texture2D(map,microUv).g;
    raw*=1.+detail*clamp((chip-ROAD_MEAN)*3.8,-.32,.54);
  }
  vec3 ivory=vec3(.69,.68,.59),amber=vec3(.86,.44,.036);
`

const walk = /* glsl */ `
  vec2 fixtureUV=(city-fixtureOrigin)/${fixtureSpan}.+.5;
  float fixtureShade=texture2D(fixtureMap,fixtureUV).r*(1.-smoothstep(${fixtureFade[0]}.,${fixtureFade[1]},length(vViewPosition)));
  float kerb=1.-smoothstep(.238,.242,edge);
  float line=repeatAt(st.y,1.85);
  float joint=stripe(line,.009,pixel.y);
  float border=stripe(edge-.24,.011,pixel.x);
  float slab=grain(vec2(floor(st.y/1.85),halfWidth*7.));
  float v=(raw*.63+.142+kerb*.05)*(.83+slab*.19+wear*.14);
  vec3 base=vec3(v,v*.964,v*.919);
  if(path>.5){
    // Running bond with a soldier course along each side.
    float trim=step(halfWidth-.224,edge);
    vec2 dims=vec2(.46,.232);
    vec2 block=mix(st,st.yx,trim)/dims;
    vec2 pw=mix(pixel,pixel.yx,trim);
    block.x+=mod(floor(block.y),2.)*.5;
    vec2 grout=(fract(block+.5)-.5)*dims;
    float pointing=max(stripe(grout.x,.004,pw.x),stripe(grout.y,.004,pw.y));
    float variation=grain(floor(block)+.5);
    vec3 brick=mix(vec3(.89,.8,.7),vec3(.64,.54,.479),trim);
    base=brick*v*(.81+.38*variation)*(1.-.48*pointing);
    bevel=mix(sign(grout),sign(grout.yx),trim)*pointing*.22;
  } else {
    // Exposed aggregate, tool marks and spalled edges at the expansion cuts.
    float centerCut=stripe(edge-1.78,.009,pixel.x);
    float score=max(max(border,centerCut),joint*(1.-.54*kerb));
    float cut=max(stripe(line,.034,pixel.y),max(stripe(edge-.24,.032,pixel.x),stripe(edge-1.78,.032,pixel.x)));
    base*=1.-.62*score+(.19-.4*abrasion.y)*(cut-score);
    base*=1.+.82*abrasion.x-.43*abrasion.z+.16*abrasion.w;
    base*=1.-(.15+.37*fine)*(1.-smoothstep(.005,.091,edge));
    base*=1.-(.31+.27*wear)*smoothstep(2.98,3.11,edge);
    base=slabFinish(base,vec2(edge,st.y),pixel,abrasion,detail*step(.5,pavingDetail));
    bevel=vec2((sign(edge-.24)*border+sign(edge-1.78)*centerCut)*sign(st.x),sign(line)*joint)*.39;
    polish=detail*step(.5,pavingDetail)*(.12*cut+.055*abrasion.w);

    float plate=step(9.,span)*stripe(dist-1.66,1.25,pixel.y)*stripe(edge-.58,.34,pixel.x);
    vec2 stud=fract(st*16.)-.5;
    float bump=stripe(length(stud),.215,max(pixel.x,pixel.y)*16.);
    vec3 rubber=amber*(.68+bump*.29)*(.66+raw*1.6);
    base=mix(base,rubber,plate);
    bevel+=plate*stud*bump*2.;
    coating=.77*plate;
  }
  diffuseColor.rgb=base;
`

const street = /* glsl */ `
  float road=1.-step(.5,indexRoad.w);
  float arterial=step(6.35,halfWidth);
  float curb=halfWidth-edge;
  float drift=(age-.5)*.48+(wear-.5)*.045;
  float tire=abs(repeatAt(edge+drift-1.72,3.41));
  float tread=1.-smoothstep(.05,.45,abs(tire-.79));
  float wheelpath=tread*smoothstep(-.5,4.,dist)*road;
  float grit=clamp(.36+raw*3.4+.21*(fine-.5),.12,1.);
  // Worn seal coats, tire tracks and a saw-cut utility trench.
  float patchX=repeatAt(st.x-.61,5.12);
  float patchZ=repeatAt(st.y+2.63,27.4);
  float repair=max(abs(patchX)-.56,abs(patchZ)-2.65)+(fine-.5)*.047;
  float repaired=step(.46,grain(floor((st+vec2(1.95,16.33))/vec2(5.12,27.4))+.5));
  float tarmac=repaired*(1.-smoothstep(-.007,.007,repair));
  float seam=stripe(repair,.021,max(pixel.x,pixel.y))*repaired;
  float fissure=1.-smoothstep(.036,.092,raw);
  float aggregate=mix(raw,.101,.05+fissure*.84*smoothstep(.28,.67,.71*age+.29*wear));
  float tone=aggregate*(.78+.29*age+.23*wear+.17*(fine-.5));
  tone*=1.-(.16+.11*wear)*wheelpath-.28*tarmac-.42*seam;
  tone*=max(.22,1.+.98*abrasion.x+.24*abrasion.w-.62*abrasion.z);
  vec3 base=vec3(tone*.94,tone*.948,tone);
  polish=.14*wheelpath+.12*tarmac+.24*abrasion.z;

  float white=0.,center=0.;
  if (road>.5) {
    float open=smoothstep(4.42,4.51,dist);
    float approach=(finish<start?1.:-1.)*st.x;
    float line=stripe(curb-.53,.061,pixel.x);
    float yellow=stripe(edge-.12,.057,pixel.x);
    float dash=stripe(repeatAt(st.y+1.98,10.),1.98,pixel.y);
    float lane=stripe(edge-3.42,.067,pixel.x)*arterial*max(dash,1.-smoothstep(11.,11.13,dist));
    float stripeX=repeatAt(st.x,1.2);
    float zebra=step(9.,span)*stripe(dist-1.65,1.425,pixel.y)*stripe(stripeX,.255,pixel.x);
    float stop=step(9.,span)*stripe(dist-4.26,.198,pixel.y)*step(0.,approach);
    float gutter=(1.-smoothstep(.309,.348,curb))*smoothstep(-.52,.7,dist);
    float gutterJoint=stripe(curb-.336,.016,pixel.x);
    base=laneFinish(base,vec2(edge,st.y),pixel,abrasion,detail*step(.5,pavingDetail),curb);
    base=mix(base,vec3(.163,.15,.139)*(.67+grit*.51),gutter);
    base*=1.-(.49*gutterJoint+.55*(1.-smoothstep(0.,.11,curb)))*smoothstep(-1.,.15,dist);
    center=yellow*open*step(4.8,halfWidth);
    white=max(max(lane,line)*open,max(zebra,stop)*smoothstep(.28,.4,curb));

    // One forward guide in the through lane on long, striped approaches.
    if(arterial>.5 && span>54. && approach>0. && dist<17.) {
      float x=abs(approach-1.75),z=dist-11.7;
      float head=max(abs(z)-1.,x-.42*(z+1.));
      float shaft=max(x-.13,abs(z-1.98)-1.65);
      float arrow=min(max(head,z-.45-.68*x),shaft);
      white=max(white,1.-smoothstep(-.5,.5,arrow/max(pixel.x,pixel.y)));
    }
    float decay=clamp(grit*(.69+.29*wear+.23*fine)-.29*wheelpath,.08,.98);
    coating=max(center,white)*decay*(1.-max(.92*abrasion.y,.85*abrasion.z));
    base=mix(base,mix(ivory,amber,center),coating);

    if(detail>0. && pavingDetail>.5){
      // Slotted curb inlets by the downhill lip and a cast iron inspection
      // cover. Both use the road's own coordinates, including its slope.
      float px=max(pixel.x,pixel.y);
      vec2 inlet=vec2(curb-.259,dist-7.);
      // The other side already has a modeled grate beside its signal.
      if(approach<0. && abs(inlet.x)<.27 && abs(inlet.y)<.51) {
        float rim=max(abs(inlet.x)-.225,abs(inlet.y)-.455);
        float slots=stripe(repeatAt(inlet.y,.071),.022,pixel.y)*stripe(inlet.x,.198,pixel.x);
        float rails=max(stripe(inlet.x,.017,pixel.x),stripe(abs(inlet.x)-.126,.013,pixel.x));
        float casting=.087-.079*slots*(1.-rails)-.062*stripe(rim,.026,px);
        metal=detail*(1.-smoothstep(-px,px,rim));
        base=mix(base,vec3(casting,casting*.94,casting*.9)*(.64+grit*.46),metal);
      }
      vec2 utility=vec2(st.x+1.64,repeatAt(start-19.4,46.3));
      float r=length(utility);
      if(r<.55 && dist>6.){
        vec2 diamond=vec2(utility.x-utility.y,utility.x+utility.y)*.707;
        vec2 grid=abs(fract(diamond/.041+.5)-.5);
        float ribs=stripe(min(grid.x,grid.y)*.041,.004,px)*stripe(r,.276,px);
        float lip=stripe(r-.36,.013,px);
        float catchHole=stripe(length(vec2(abs(utility.x)-.233,utility.y)),.019,px);
        float casting=.079+.06*ribs+.082*lip-.062*stripe(r-.327,.014,px)-.074*catchHole;
        metal=detail*(1.-smoothstep(.39-px,.39+px,r));
        base*=1.-.5*stripe(r-.397,.033,px);
        base=mix(base,vec3(casting,casting*.92,casting*.82)*(.7+grit*.46),metal);
        bevel+=utility*(lip-ribs)*.57;
      }
      float stud=stripe(edge,.047,pixel.x)*stripe(repeatAt(st.y,9.),.06,pixel.y)
                   *detail*open*step(4.8,halfWidth);
      base=mix(base,amber*1.43,stud);
    }
  } else if(indexRoad.w<1.5) {
    float stall=stripe(repeatAt(st.x,${stallWidth}),.033,pixel.x)*stripe(st.y,2.55,pixel.y);
    coating=stall*step(-.04,st.x)*step(st.x,halfWidth+.04)*grit*(1.-.85*abrasion.y);
    base=mix(base*.79,ivory,coating);
  }
  diffuseColor.rgb=base;
  relief=1.-.53*coating-.8*metal;
`

export function pavingProgram(fragment: string, sidewalk: boolean) {
  if (sidewalk) {
    fragment =
      'uniform sampler2D fixtureMap; uniform vec2 fixtureOrigin;\n' +
      fragment.replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n gl_FragColor.rgb*=1.-fixtureShade;',
      )
  }
  return (
    pavementInputs +
    functions +
    fragment
      .replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n' +
          surface.replace('ROAD_MEAN', sidewalk ? '.24' : '.11') +
          (sidewalk ? walk : street),
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor=mix(clamp(roughnessFactor-polish,.35,.91),.53,coating);
        roughnessFactor=mix(roughnessFactor,.47,metal);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        metalnessFactor=metal*.74;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec2 grainNormal=vec2(0.);
        if (detail>0. && pavingDetail>.5) {
          vec2 micro=texture2D(normalMap,microUv).xy*2.-1.;
          grainNormal=mat2(.81,.587,-.587,.81)*micro*.19;
        }
        normal=normalize(mix(nonPerturbedNormal,normal,relief)+
          tbn*vec3((bevel+grainNormal*relief)*detail,0.));`,
      )
  )
}
