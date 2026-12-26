// Both the terrain roads and the mesh streets use the same surface response.
// The input coordinates are metres along the curb (y), and either distance
// from it (x) for a sidewalk or distance from the centerline for asphalt.
function wgsl(body: string) {
  return body
    .replace(/\b(float|vec[23]) (\w+) =/g, 'let $2 =')
    .replace(/\bvec([23])\(/g, 'vec$1f(')
}

// A fractured edge, smooth troweled margin and the striations of a broom
// dragged across the slab. Stop evaluating subpixel ridges at a distance.
const concrete = /* glsl */ `
  if (amount<=0.) { return base; }
  float seam = abs(fract(st.y/1.85+.5)-.5)*1.85;
  float side = min(abs(st.x-.24),min(abs(st.x-1.78),abs(st.x-3.1)));
  float gap = min(side,seam)+.028*grit.x-.031*grit.y;
  float width = min(.16,max(px.x,px.y));
  float tooling = 1.-smoothstep(.058-width,.079+width,gap);
  float recess = 1.-smoothstep(.007,.028+width,gap);
  float edge = (1.-smoothstep(.006,.019+width,abs(gap-.062)))*step(.24,st.x);
  float pour = fract(dot(floor(vec2((st.x-.24)/1.54,st.y/1.85)),vec2(.617,.353)));
  float etch = (1.-smoothstep(.002,.009,px.y))*(1.-tooling);
  float stroke = sin(st.y*455.+.5*st.x+3.*grit.w)*etch;
  float dust = (1.-smoothstep(.015,.19,gap))*smoothstep(.013,.32,grit.x+grit.w);
  vec3 color = mix(vec3(.91,.948,1.04),vec3(1.115,1.027,.927),pour);
  vec3 margin = mix(base*color,vec3(.337,.322,.296),tooling*.29);
  vec3 rough = margin*(1.+.14*stroke+.256*grit.x-.26*grit.z);
  vec3 slab = rough*(1.-.32*recess-.27*dust-.16*edge+.083*tooling);
  float fringe = smoothstep(2.97,3.116,st.x+.145*grit.w+.087*grit.x+.039*grit.y);
  float flecks = smoothstep(.12,.39,grit.x+grit.w);
  vec3 soil = mix(vec3(.044,.039,.021),vec3(.268,.231,.134),flecks);
  return mix(base,mix(slab,soil,fringe*.86),amount);
`

// The three cast forecourts use the same spacing on both backends. Vertical
// panels get streaking and darker feet, roof membranes only the long joint.
const site = /* glsl */ `
  float roof = smoothstep(.71,.94,up);
  float plaza = roof*(1.-step(4.5,y));
  vec2 grid = uv*vec2(.57,.64);
  vec2 aa = max(fwidth(grid),vec2(.0001));
  vec2 dist = abs(fract(grid+vec2(.5))-vec2(.5));
  vec2 cuts = (vec2(1.)-smoothstep(vec2(.006),vec2(.006)+aa,dist))*min(vec2(1.),vec2(.03)/aa);
  float joint = roof*cuts.x+plaza*cuts.y;
  float side = min(dist.x,dist.y)+.013*grain;
  float rim = 1.-smoothstep(.008,.057+min(.1,aa.x),side);
  float tone = fract(dot(floor(grid),vec2(.761,.231)));
  float grit = .64*grain+.28*stain+.18*streak;
  float shade = 1.-.16*rim-.18*smoothstep(.04,.26,grit)*rim+.11*(tone-.5)+.19*grain;
  float footing = (1.-roof*.76)*(1.-smoothstep(-.35,2.9,y));
  float dirt = grain*.15+stain*.19+streak*.115;
  return mix(1.,shade,plaza)+dirt-.32*joint-.36*footing;
`
export const siteFinishGLSL = /* glsl */ `
float siteFinish(vec2 uv, float y, float up, float grain, float stain, float streak) { ${site} }
`
export const siteFinishWGSL = /* wgsl */ `
fn siteFinish(uv:vec2f, y:f32, up:f32, grain:f32, stain:f32, streak:f32)->f32 { ${wgsl(site)} }
`

// Carry loose grit towards the curb. A narrow bitumen seal follows the
// edge of a resurfaced lane. Wheel wear is already present in the base.
const asphalt = /* glsl */ `
  if (amount<=0.) { return base; }
  float drift = .039*grit.w+.026*grit.x;
  float joint = abs(st.x-3.39+drift);
  float seam = 1.-smoothstep(.008,.031+min(px.x,.19),joint);
  float edge = 1.-smoothstep(.011,.078+min(px.x,.19),joint);
  float age = clamp(.43+.67*grit.w+.34*grit.x-.26*grit.z,0.,1.);
  float runoff = 1.-smoothstep(.18,.92,curb+.26*grit.w);
  float gravel = runoff*smoothstep(.023,.34,grit.w+grit.x);
  float tar = smoothstep(.40,.67,curb)*smoothstep(.22,.60,age)*(.51*seam+.16*edge);
  vec3 stone = mix(vec3(.77,.819,.91),vec3(1.19,1.105,.985),age);
  vec3 binder = base*stone*(1.-tar-.22*runoff);
  vec3 chips = mix(binder,vec3(.26,.217,.143),.78*gravel);
  return mix(base,chips,amount);
`

export const pavingFinishGLSL = /* glsl */ `
vec3 slabFinish(vec3 base, vec2 st, vec2 px, vec4 grit, float amount) { ${concrete} }
vec3 laneFinish(vec3 base, vec2 st, vec2 px, vec4 grit, float amount, float curb) { ${asphalt} }
`
export const pavingFinishWGSL = /* wgsl */ `
fn slabFinish(base:vec3f, st:vec2f, px:vec2f, grit:vec4f, amount:f32)->vec3f { ${wgsl(concrete)} }
fn laneFinish(base:vec3f, st:vec2f, px:vec2f, grit:vec4f, amount:f32, curb:f32)->vec3f { ${wgsl(asphalt)} }
`

// Keep blade height, color and the distant lawn in register. These
// long crossed waves describe 6–12 m dry patches in city coordinates.
export function dryPatch(x: number, z: number) {
  return (
    0.5 +
    0.28 * Math.sin(0.46 * x - 0.27 * z + 1.11 * Math.sin(0.53 * z)) +
    0.22 * Math.sin(0.84 * z + 0.43 * x + Math.sin(0.68 * x))
  )
}
const turf = /* glsl */ `
  float dry = .5+.28*sin(.46*p.x-.27*p.y+1.11*sin(.53*p.y))+.22*sin(.84*p.y+.43*p.x+sin(.68*p.x));
  float hay = smoothstep(.14,1.05,.5+.54*(dry-.5)+.96*(fleck-.5)+.87*(broad-.23)+.51*(stone-.23)+.76*(blade.r-blade.g));
  float stubble = smoothstep(.48,.98,hay+1.22*(blade.r-blade.g)+.49*(fold-.13));
  float blades = clamp((blade.g+fold*.43)*5.22-.531,.19,2.32);
  float thatch = smoothstep(.233,.38,.41*(blade.r-blade.g)+.64*blade.r+.37*fold);
  float swath = sin(dot(p,vec2(1.74,.48))+.56*dry)*.065;
  vec3 clover = mix(vec3(.063,.158,.048),vec3(.161,.241,.075),hay);
  vec3 meadow = mix(clover,vec3(.306,.258,.109),stubble*.48);
  vec3 stems = mix(meadow,vec3(.38,.282,.083),thatch*(.24+.24*hay));
  return stems*blades*(.99+swath+.135*dry);
`
export const turfGLSL = /* glsl */ `
vec3 turfColor(vec2 p, vec3 blade, float fold, float broad, float stone, float fleck) { ${turf} }
`
export const turfWGSL = /* wgsl */ `
fn turfColor(p:vec2f, blade:vec3f, fold:f32, broad:f32, stone:f32, fleck:f32)->vec3f { ${wgsl(turf)} }
`
