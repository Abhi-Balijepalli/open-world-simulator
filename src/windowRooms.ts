import { tilePixels } from './roomFurniture.ts'
import * as T from 'three'
import { random } from './world.ts'

// Each texel holds occupancy, lighting temperature, shade position and
// decoration. Neighbouring windows often share a room, but every pane has
// its own shade. Repeat the plan only after 256 bays in either direction.
export const planSize = 256
export function roomPlan() {
  const data = new Uint8Array(planSize * planSize * 4)
  const rng = random(1479021)
  for (let y = 0; y < planSize; y++) {
    const floor = rng()
    let remaining = 0,
      suite = 0,
      temperature = 0
    for (let x = 0; x < planSize; x++) {
      if (!remaining) {
        remaining = 2 + Math.floor(rng() * 6)
        suite = rng()
        temperature = rng()
      }
      remaining--
      const i = (y * planSize + x) * 4
      data[i] = 255 * (suite * 0.52 + floor * 0.34 + rng() * 0.14)
      data[i + 1] = 255 * (temperature * 0.87 + rng() * 0.13)
      data[i + 2] = 255 * rng()
      data[i + 3] = 255 * rng()
    }
  }
  return data
}

let plan: T.DataTexture | undefined
export function windowPlan() {
  if (!plan) {
    plan = new T.DataTexture(roomPlan(), planSize, planSize)
    plan.name = 'Window occupancy and furnishings'
    plan.wrapS = plan.wrapT = T.RepeatWrapping
    plan.needsUpdate = true
  }
  return plan
}

// Aperture in bay metres, measured from the lower left. Office jambs have
// alternating widths, accounted for in the shader. Match facade()'s painter.
export const apertures = [
  [0.06, 0.93, 1.48, 2.51],
  [0.57, 0.78, 2.86, 1.91],
  [0.113, 0.93, 1.774, 2.51],
  [0.5, 1.095, 16 / 6 - 1, 2.1],
] as const

// Return diffuse gain, emitted intensity, lamp temperature and the fraction
// screened by matte objects. The aperture, frame, room box and shade plane are at
// different depths. Everything is tied to the wall as the camera moves.
const body = /* glsl */ `
  // Evaluate before divergent glass/quality branches. Projected texel
  // size differs considerably across a tilted wall or a wide field of view.
  vec2 footprint = fwidth(st);
  if (glass<.005) { return vec4(1.,0.,0.,0.); }
  float home = step(2.4,span.x);
  float ground = step(0.,st.y)*(1.-step(span.y,st.y));
  // Offices switch on in suites. Apartments skew warmer, while the
  // first floor and lobby stay active earlier in the evening.
  float activity = plan.r + .046*home + .166*ground;
  float occupied = smoothstep(.574,.72,activity);
  float cool = mix(.48,.035,home)+.47*smoothstep(.18,.82,plan.g);
  float privacy = plan.b;
  float bright = plan.a;
  float distanceM = length(view);
  float detailM = distanceM*mix(1.55,1.,step(1.5,quality));
  float fade = smoothstep(74.,285.,detailM);
  // As the projected bay shrinks below a pixel, integrate its expected
  // light instead of flashing individual fixtures on each camera move.
  vec2 bays = footprint/span;
  float unresolved = smoothstep(.29,1.36,max(bays.x,bays.y));
  float screened = 0.;
  float matte = 0.;
  float intensity = .56;
  float ambient = .74+.42*bright;
  if (fade<1. && quality>.5) {
    vec2 pane = fract(st/span);
    float decor = fract(7.77*bright+plan.g*2.27);
    float furnishing = fract(privacy*6.19+plan.r*7.21);
    vec3 direction = normalize(view);
    vec3 along = vec3(face.z,0.,-face.x);
    vec3 ray = vec3(dot(direction,along),direction.y,max(.05,-dot(direction,face)));
    vec3 local = ray / vec3(span,3.35+1.86*bright);
    vec3 origin = vec3(pane,0.);
    vec3 safeRay = max(abs(local),vec3(.000001));
    vec3 travel = abs(step(vec3(0.),local)-origin)/safeRay;
    vec3 hit = clamp(origin+local*min(travel.x,min(travel.y,travel.z)),vec3(0.),vec3(1.));
    float ceiling = step(.999,hit.y);
    float carpet = 1.-step(.001,hit.y);
    float back = step(.999,hit.z);
    float wall = 1.-ceiling-carpet;
    float u = mix(hit.z,hit.x,back);
    float lampX = .22+.56*decor;
    vec2 delta = vec2(u-lampX,hit.y-.68);
    float wash = 1.-smoothstep(.02,.38+.19*bright,length(delta));
    float surface = (.34+.42*hit.y)*mix(.72,1.,back)*(.69+.69*wash);
    // Recessed linear office lights or a short residential ceiling fixture.
    float fixture = (1.-smoothstep(.045,.067,abs(hit.x-lampX)))*
      (1.-smoothstep(.28-home*.21,.307-home*.21,abs(hit.z-.52)));
    surface = mix(surface,.26+.16*bright+2.52*fixture,ceiling);
    surface = mix(surface,.052+.084*bright,carpet);
    // A framed picture on a side wall, or cabinets of varying widths.
    vec2 frame = abs(vec2(u-.31-decor*.26,hit.y-.53));
    float edge = max(frame.x-.15,frame.y-.102);
    float picture = (1.-smoothstep(-.006,.006,edge))*step(.49,decor)*wall*abs(back-step(.55,bright));
    float artwork = .13+.49*(1.-step(-.013,edge))+.29*step(.024,frame.y);
    surface *= 1.-picture*(1.-artwork);
    float cabinet = (1.-step(.18+.11*decor,hit.y))*step(.19,hit.z)*wall*step(.36,bright);
    surface *= 1.-.79*cabinet;
    // Project a second, shallower plane through the opening. Clip it to
    // the room box before sampling so side walls can hide the furniture.
    float deskDepth = .075+.096*decor;
    float accent = 0.;
    float silhouette = 0.;
    if (detailM<102. && hit.z>deskDepth) {
      vec2 desk = pane + local.xy*(deskDepth/local.z);
      // Canvas rows from the top are desks, lobbies, living rooms, studies.
      float row = 2.*home+step(.73-.43*ground,decor);
      vec2 tile = vec2(floor(4.*furnishing),3.-row);
      vec2 pixels = footprint/span*${tilePixels}.;
      float texels = clamp(max(pixels.x,pixels.y),1.,8.);
      // Explicit LOD is valid in non-uniform control flow. Keep both
      // trilinear taps inside this tile, including at grazing angles.
      float pad = texels/${tilePixels}.;
      vec2 uv = (tile+clamp(desk,vec2(pad),vec2(1.-pad)))*.25;
      vec4 prop = textureLod(interiors,uv,log2(texels));
      float opacity = prop.a*(1.-smoothstep(48.,102.,detailM));
      // Retain the shadow side of an object through the sunset reflection.
      // At full coverage brighten the luminaires and dim reflected light
      // only a little over the matte shapes, never across the whole pane.
      float litProp = 2.6*prop.r*min(1.,.09+prop.r*2.);
      surface = mix(surface,litProp,opacity);
      silhouette = opacity*(1.-smoothstep(.08,.29,prop.r));
      accent = (prop.g-.502)*1.53*opacity;
    }
    // Work in the true clear opening. The recess is shallow enough that a
    // gathered drape only shifts a few centimetres with the observer.
    float inset = (1.-step(.5,fract(.5*floor(st.x/span.x))))*
      (1.-step(.01,abs(span.x-2.)))*.097;
    vec2 aperture = apertureSize.zw-vec2(2.*inset,0.);
    vec2 opening = pane*span-apertureSize.xy-vec2(inset,0.);
    vec2 cloth = clamp((opening+ray.xy*(.094/ray.z))/aperture,vec2(0.),vec2(1.));
    float vertical = cloth.y;
    float horizontal = cloth.x;
    float fabric = step(.853-.63*home,decor);
    float shade = .52;
    if (fabric>.5) {
      // Folds gather off-centre and pull in at the tieback. Fully drawn
      // fabric has a dark overlapping seam and a line of light at the hem.
      float gather = .5+.24*(bright-.5);
      float drapeX = abs(horizontal-gather);
      float tie = (1.-smoothstep(0.,.54,abs(vertical-.36)))*(1.-step(.76,privacy))*step(.29,furnishing);
      float curtainEdge = .45-.53*privacy*privacy+.061*tie;
      screened = smoothstep(curtainEdge-.009,curtainEdge+.011,drapeX);
      float pleat = .63;
      if (footprint.x<.095) {
        float phase = (drapeX-.052*tie+.021*vertical)*aperture.x*36.;
        float fine = 1.-smoothstep(.015,.04,footprint.x);
        float wave = cos(phase+.31*cos(phase*.52+vertical));
        pleat += (.245*wave+.073*cos(phase*2.2+.38)*fine)*(1.-smoothstep(.044,.095,footprint.x));
      }
      shade = pleat*(.46+.52*bright);
      shade *= .62+.38*smoothstep(.0,.15,1.-vertical);
      shade *= .62+.38*smoothstep(.0,.019,abs(drapeX-max(.0,curtainEdge)));
      shade += .16*(1.-smoothstep(.0,.017,vertical));
    } else {
      // Some offices have louvres drawn from one side. Otherwise the
      // shade descends from a top cassette with a stiff weighted rail.
      float sideways = (1.-home)*step(.61,decor);
      float run = mix(vertical,horizontal,sideways);
      float extent = mix(aperture.y,aperture.x,sideways);
      float pixel = mix(footprint.y,footprint.x,sideways);
      float hem = clamp(1.23-privacy*1.35,-.05,1.1);
      float depth = (run-hem)*extent;
      float aa = max(.005,pixel*.56);
      screened = smoothstep(-aa,aa,depth);
      shade = (.38+.29*bright)*(.73+.27*vertical);
      float pitchM = mix(.069,.119,sideways);
      if (pixel<pitchM*.55 && decor>.22) {
        float phase = depth/pitchM;
        float slat = fract(phase);
        float edge = min(slat,1.-slat);
        float gap = 1.-smoothstep(.0,.112+aa/pitchM*.45,edge);
        float detail = 1.-smoothstep(.16,.55,pixel/pitchM);
        shade *= 1.+(.19-.29*slat-.66*gap)*detail;
        screened *= 1.-gap*.55*detail;
      }
      shade *= .4+.6*smoothstep(.0,.042+aa,abs(depth));
    }
    cool = clamp(cool+accent*(1.-screened),0.,1.);
    float reveal = min(min(horizontal,1.-horizontal),min(vertical,1.-vertical));
    surface = mix(surface,shade,screened)*(.61+.39*smoothstep(.0,.073,reveal));
    intensity = mix(surface,.56,fade);
    ambient *= mix(.29+surface*.58+screened*.81,1.,fade);
    matte = max(screened,.77*silhouette)*(1.-fade);
    screened *= 1.-fade;
  }
  // Integrated over the repeating room plan, 24% of office lights are on.
  // Apartments add eight percentage points and street floors add thirty.
  float lit = mix(occupied,.24+.08*home+.30*ground,unresolved);
  // Keep ceiling fixtures and curtains legible nearby. A distant floor
  // reads as the area average of walls, desks and a few light sources.
  float level = mix(.52+bright*1.14,1.09,unresolved);
  float lamp = (level+.27*ground)*intensity*lit*mix(1.05,.57,fade);
  float clothLight = (.029+.079*intensity)*screened*(1.-lit);
  cool = mix(cool,.71-.44*home,unresolved);
  return vec4(mix(ambient,.95,unresolved),lamp+clothLight,mix(cool,.72,screened*(1.-lit)),matte);
`

// This arithmetic uses only built-ins shared by both shader languages.
// Adapt the sampling call, local declarations and vector
// constructors, so a lighting or parallax edit always reaches both backends.
export const roomGLSL = /* glsl */ `
vec4 windowRoom(vec2 st, vec2 span, vec4 apertureSize, vec4 plan, float glass,
                vec3 view, vec3 face, float quality, sampler2D interiors) {
  ${body}
}
`
export const roomWGSL = /* wgsl */ `
fn windowRoom(st:vec2f,span:vec2f,apertureSize:vec4f,plan:vec4f,glass:f32,
              view:vec3f,face:vec3f,quality:f32,interiors:texture_2d<f32>,
              interiorSampler:sampler)->vec4f {
  ${body
    .replace('textureLod(interiors,', 'textureSampleLevel(interiors,interiorSampler,')
    .replace(/\b(float|vec[234]) (\w+) =/g, 'var $2 =')
    .replace(/\bvec([234])\(/g, 'vec$1f(')}
}
`
