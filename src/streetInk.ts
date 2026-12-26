import * as T from 'three'
import { sharedStreetProfiles } from './streetProfiles.ts'
import { asphaltTexture } from './streetTextures.ts'
import { surfaceWear, wearGLSL } from './pavementWear.ts'
import { pavingFinishGLSL } from './groundFinish.ts'

// The table and material texture are shared by the central and outer DEM.
const data = sharedStreetProfiles()
const cells = new T.DataTexture(
  data.ranges,
  data.side,
  data.side,
  T.RedIntegerFormat,
  T.UnsignedIntType,
)
const refs = new T.DataTexture(
  data.refs,
  1024,
  data.refs.length / 1024,
  T.RedIntegerFormat,
  T.UnsignedIntType,
)
const profiles = new T.DataTexture(
  data.profiles,
  data.recordsPerRow * 2,
  data.rows,
  T.RGBAFormat,
  T.FloatType,
)
cells.needsUpdate = refs.needsUpdate = profiles.needsUpdate = true
export const streetUniforms = {
  streetCells: { value: cells },
  streetRefs: { value: refs },
  streetProfiles: { value: profiles },
  asphalt: { value: asphaltTexture() },
  surfaceWear: { value: surfaceWear },
}

export const streetInk = /* glsl */ `
uniform highp usampler2D streetCells, streetRefs;
uniform sampler2D streetProfiles, asphalt;
${wearGLSL}
${pavingFinishGLSL}

// Box-filter a stripe in meters. At grazing angles a 12 cm paint line only
// covers a fraction of a pixel, so conserve that area instead of flickering.
float stripe(float center, float radius, float pixel) {
  return clamp(.5+(radius-abs(center))/pixel,0.,min(1.,2.*radius/pixel));
}
float repeatMark(float u,float period,float width,float pixel) {
  float delta=mod(u+.5*period,period)-.5*period;
  return mix(stripe(delta,.5*width,pixel),width/period,smoothstep(.5,1.,pixel/period));
}

// Each corner of a virtual 2.7 m tile picks a stable offset and rotation.
// Triangular blending breaks up long repeating cracks in the asphalt scan.
float asphaltAt(vec2 tile, vec2 p, float mip) {
  vec3 h=fract(tile.xyx*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  vec2 offset=fract((h.xx+h.yz)*h.zy);
  mat2 uv=offset.x>.5?mat2(.8,-.6,.6,.8)/3.:mat2(.6,.8,-.8,.6)/2.43;
  return textureLod(asphalt,uv*p+offset,mip).g;
}

float aggregate(vec2 p,vec2 dx,vec2 dz) {
  vec2 origin=floor(p/2.7), q=fract(p/2.7);
  float flip=step(1.,q.x+q.y);
  vec2 wt=abs(q-flip);
  vec3 weights=vec3(1.-wt.x-wt.y,wt);
  weights*=weights;
  // Reuse the projected pixel area for all three rotated asphalt samples.
  // The source scan spans 2.43 to 3 meters and is 1024 pixels wide.
  float density=float(textureSize(asphalt,0).x)/2.7;
  float mip=.5*log2(max(1.,abs(dx.x*dz.y-dx.y*dz.x)*density*density));
  vec3 scans=vec3(
    asphaltAt(origin+flip,p,mip),
    asphaltAt(origin+vec2(1.-flip,flip),p,mip),
    asphaltAt(origin+vec2(flip,1.-flip),p,mip));
  return dot(weights,scans)/dot(weights,vec3(1.));
}

vec4 detailStreet(vec2 p,vec2 dx,vec2 dz,float grain,vec4 abrasion) {
  ivec2 cell=ivec2(floor((p-vec2(${data.x}.,${data.z}.))/${data.cell}.));
  if(any(lessThan(cell,ivec2(0))) || any(greaterThanEqual(cell,textureSize(streetCells,0)))) return vec4(0.);
  uint range=texelFetch(streetCells,cell,0).r;
  int first=int(range>>8u);
  int limit=first+int(range&255u);
  int stride=textureSize(streetProfiles,0).x/2;
  const float margin=${data.margin}.;
  float edge=margin, adjacent=margin;
  vec2 forward=vec2(0.), along=vec2(0.);
  float reach=0., turn=0.;
  // Evaluate the union of all roadbeds touching this cell. Use the same
  // distance across a bend or a junction for the gutter and outer sidewalk.
  for(int i=first;i<limit;i++) {
    int id=int(texelFetch(streetRefs,ivec2(i%1024,i/1024),0).r);
    ivec2 addr=ivec2((id%stride)*2,id/stride);
    vec4 axis=texelFetch(streetProfiles,addr,0);
    vec4 link=texelFetch(streetProfiles,addr+ivec2(1,0),0);
    vec2 delta=p-axis.xy;
    float t=clamp(dot(delta,axis.zw),0.,link.x);
    float d=length(delta-t*axis.zw)-link.y;
    if(abs(dot(axis.zw,forward))<.86) adjacent=min(adjacent,max(edge,d));
    if(d<edge){
      edge=d;
      reach=link.y;
      forward=axis.zw;
      along=link.zw+vec2(t,-t);
      turn=dot(delta,vec2(-forward.y,forward.x));
    }
  }
  if(edge>4.75) return vec4(0.);
  vec2 across=vec2(-forward.y,forward.x);
  float pixelX=clamp(abs(dot(across,dx))+abs(dot(across,dz)),.0025,1.5);
  float pixelY=max(.0025,abs(dot(forward,dx))+abs(dot(forward,dz)));
  float side=edge+reach;
  float end=min(along.x,along.y);
  float t=along.x;
  float detail=1.-smoothstep(.035,.21,max(pixelX,pixelY));
  float sand=.11;
  float age=grain;
  if(detail>0. && quality>.5){
    float noise=textureGrad(paving,p/119.,dx/119.,dz/119.).g;
    age=mix(age,.65+noise*2.1,detail);
    sand=mix(sand,aggregate(p,dx,dz),detail);
  }
  float tracks=abs(mod(side+.27*(age-1.),3.35)-1.675);
  float wear=clamp((.37+3.7*sand)*(.48+.49*age),.28,.96);
  float stripeWear=1.-.24*stripe(tracks-.8,.27,pixelX+.36)*smoothstep(-1.,4.,end);
  float bed=(.038+.74*sand)*(.46+.25*age+.32*grain);
  vec3 surface=vec3(.97,.97,1.)*bed*stripeWear;
  if(detail>0. && quality>.5) {
    // Utilities cut short trenches along a street, avoiding the crossings.
    vec2 cellSize=vec2(5.12,27.4);
    vec2 trench=vec2(turn-.61,t+2.63)/cellSize+.5;
    vec2 delta=abs((fract(trench)-.5)*cellSize)-vec2(.56,2.65);
    float cut=max(delta.x,delta.y)+abrasion.x*.047;
    float trenchMask=step(.56,fract(dot(floor(trench),vec2(.731,.419))+reach*.139))*smoothstep(5.,6.,end)*detail;
    float seam=stripe(cut,.025,max(pixelX,pixelY));
    surface*=1.-trenchMask*(.3*(1.-smoothstep(-.01,.01,cut))+.41*seam);
    surface*=max(.22,1.+.98*abrasion.x+.24*abrasion.w-.62*abrasion.z);
    surface=laneFinish(surface,vec2(side,t),vec2(pixelX,pixelY),abrasion,detail,-edge);
    wear*=1.-max(.92*abrasion.y,.85*abrasion.z);
  }

  // Lane layout and paint condition are inferred from the reported width
  // and cross streets. Keep short joins and narrow alleys clear.
  float arterial=step(4.8,reach);
  float open=step(4.8,end);
  float yellow=stripe(side-.12,.0575,pixelX)*arterial;
  float dash=max(repeatMark(t,10.,4.,pixelY),1.-smoothstep(10.8,11.1,end));
  float lane=stripe(side-3.42,.067,pixelX)*step(6.35,reach);
  lane=max(lane,stripe(side-6.84,.067,pixelX)*step(9.77,reach))*dash;
  float edgeLine=stripe(edge+.50,.06,pixelX)*step(3.75,reach);
  float zebra=stripe(end-1.65,1.425,pixelY)*repeatMark(side,1.2,.51,pixelX);
  // Leave a gap where two skew crossings would otherwise fuse.
  zebra*=smoothstep(.14,.27,adjacent-edge);
  float stop=stripe(end-4.26,.20,pixelY)*step(0.,turn*(along.x<along.y?-1.:1.));
  float white=max(max(zebra,stop)*arterial,max(lane,edgeLine)*open);
  surface=mix(surface,vec3(.69,.68,.59),white*wear*stripeWear);
  surface=mix(surface,vec3(.86,.44,.036),yellow*open*wear);
  // Reflector studs along the center of wider streets.
  float studs=stripe(side,.051,pixelX)*repeatMark(t,9.,.126,pixelY)*arterial*open;
  surface=mix(surface,vec3(1.6,.95,.11),studs);
  // The Market's brick roadway follows Pike Place as far as Virginia.
  // Keep the pattern continuous through the four SDOT links and turn it
  // on the short approach from First. Curbs and drains still lie on top.
  if(p.x < -55.5 && p.x > -190. && p.y > 1191. && p.y < 1482.) {
    vec2 q=p-vec2(-85.344,1474.89);
    vec2 plaza=vec2(dot(q,vec2(.9466,-.3225)),dot(q,vec2(-.3225,-.9466)));
    bool arcades=abs(plaza.x)<6.96 && plaza.y> -6.9;
    bool entry=q.x>0. && abs(q.y+.029*q.x)<4.56;
    if(arcades || entry) {
      vec2 tile=arcades ? plaza : vec2(q.y+.029*q.x,q.x-.029*q.y);
      vec2 dims=vec2(.216,.108);
      vec2 cellUV=tile/dims;
      cellUV.x+=fract(.5*floor(cellUV.y));
      vec2 groove=(fract(cellUV+.5)-.5)*dims;
      float grout=max(stripe(groove.x,.004,pixelX),stripe(groove.y,.004,pixelY));
      vec2 seed=fract(floor(cellUV)*vec2(.1031,.0973));
      float clay=fract((seed.x+.31)*(seed.y+.71)*17.17);
      vec3 brick=mix(vec3(.14,.068,.045),vec3(.39,.165,.092),clay);
      float focus=1.-smoothstep(.026,.147,max(pixelX,pixelY));
      surface=mix(vec3(.25,.109,.067),brick*(1.-.54*grout),focus)*(.64+.24*grain+1.3*sand);
    }
  }
  // Round inside curb returns at crossing approaches. The stripe axis and
  // path coordinates above stay fixed to their original centerline.
  float corner=max(0.,3.-(adjacent-edge));
  edge-=corner*corner/12.;
  float cement=grain*(1.+.82*abrasion.x-.43*abrasion.z+.16*abrasion.w);
  vec3 concrete=vec3(.34,.328,.308)*cement;
  float crack=repeatMark(t,1.85,.022,pixelY);
  float joint=stripe(edge-1.78,.009,pixelX);
  float tactile=stripe(end-1.6,1.29,pixelY)*stripe(edge-.58,.32,pixelX)*arterial;
  tactile*=1.-smoothstep(1.85,2.,corner);
  float lip=stripe(edge-.11,.126,pixelX);
  float gutter=stripe(edge+.175,.17,pixelX);
  float occlusion=1.-.74*stripe(edge+.05,.061,pixelX+.062);
  surface=mix(surface,concrete*.57,gutter);
  float slab=.87+.26*fract(floor(t/1.85)*.618+step(1.78,edge)*.356);
  // Meet the transverse cuts on a miter at the two-road bisector.
  float diagonal=3.-corner;
  float diagonalPixel=1.414*max(pixelX,pixelY);
  float score=max(max(crack,joint),stripe(diagonal,.014,diagonalPixel));
  float bevel=max(max(repeatMark(t,1.85,.068,pixelY),stripe(edge-1.78,.032,pixelX)),stripe(diagonal,.045,diagonalPixel));
  concrete*=slab*(1.-.57*score+(.19-.4*abrasion.y)*(bevel-score))*(1.-.34*smoothstep(2.97,3.1,edge));
  if(edge>0. && quality>.5) concrete=slabFinish(concrete,vec2(edge,t),vec2(pixelX,pixelY),abrasion,detail);
  float bump=repeatMark(t,.062,.027,pixelY)*repeatMark(edge,.062,.027,pixelX);
  concrete=mix(concrete,vec3(.77,.44,.083)*grain*(.83+.43*bump),tactile);
  if(detail>0. && quality>.5){
    // Fitted storm drains and iron hatches on long approaches.
    float px=max(pixelX,pixelY);
    vec2 inlet=vec2(edge+.259,end-7.);
    float rim=max(abs(inlet.x)-.225,abs(inlet.y)-.455);
    float slots=repeatMark(inlet.y,.071,.046,pixelY)*stripe(inlet.x,.193,pixelX);
    float bars=repeatMark(inlet.x,.124,.032,pixelX);
    float iron=.108-.099*slots*(1.-bars)-.084*stripe(rim,.023,px);
    surface=mix(surface,vec3(iron)*grain,detail*clamp(.5-rim/px,0.,1.));
    float phase=fract((along.x+along.y)*.131)*9.;
    vec2 cover=vec2(turn+1.64,mod(t+phase,46.3)-23.15);
    float r=length(cover);
    if(r<.52 && end>6. && reach>3.5){
      float grid=max(repeatMark(cover.x-cover.y,.059,.014,px),repeatMark(cover.x+cover.y,.059,.014,px));
      float metal=.083+.123*stripe(r-.36,.012,px)-.075*stripe(r-.326,.019,px)
                  +.056*grid*stripe(r,.27,px)-.08*stripe(r-.399,.021,px);
      surface=mix(surface,vec3(1.,.95,.89)*metal*grain,detail*stripe(r,.421,px));
    }
  }
  vec3 albedo=mix(surface,concrete,clamp(.5+edge/pixelX,0.,1.));
  albedo=mix(albedo,vec3(.45,.438,.42)*cement*(1.-.39*crack),lip);
  return vec4(albedo*occlusion,clamp(.5+(3.1-edge)/pixelX,0.,1.));
}
`
