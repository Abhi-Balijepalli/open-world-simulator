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
        remaining = 1 + Math.floor(rng() * 4)
        suite = rng()
        temperature = rng()
      }
      remaining--
      const i = (y * planSize + x) * 4
      data[i] = 255 * (suite * 0.52 + floor * 0.19 + rng() * 0.29)
      data[i + 1] = 255 * (temperature * 0.77 + rng() * 0.23)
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
// screened by fabric. The aperture, frame, room box and shade plane are at
// different depths. Everything is tied to the wall as the camera moves.
const body = /* glsl */ `
  // Evaluate before divergent glass/quality branches. Projected texel
  // size differs considerably across a tilted wall or a wide field of view.
  vec2 footprint = fwidth(st);
  if (glass<.005) { return vec4(1.,0.,0.,0.); }
  vec2 pane = fract(st/span);
  float home = step(2.4,span.x);
  float ground = step(0.,st.y)*(1.-step(span.y,st.y));
  float activity = plan.r + .077*home + .10*ground;
  float occupied = smoothstep(.462,.595,activity);
  float cool = smoothstep(.32,.68,plan.g-.16*home);
  float privacy = plan.b;
  float bright = plan.a;
  float decor = fract(7.77*bright+plan.g*2.27);
  float furnishing = fract(privacy*6.19+plan.r*7.21);
  float distanceM = length(view);
  float fade = smoothstep(74.,285.,distanceM*mix(1.55,1.,step(1.5,quality)));
  float distant = smoothstep(320.,1900.,distanceM);
  float screened = 0.;
  float intensity = .56;
  float ambient = .74+.42*bright;
  if (fade<1. && quality>.5) {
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
    // Furniture on a second plane casts a silhouette against the back wall.
    // Use a separate seed so the lamp choice isn't tied to the curtains.
    float deskDepth = .16+.19*decor;
    if (hit.z>deskDepth) {
      vec2 desk = pane + local.xy*deskDepth/local.z;
      float top = .22+.06*bright;
      float reach = abs(desk.x-.36-.28*furnishing);
      float table = step(desk.y,top)*step(reach,.32)*step(.19,furnishing);
      surface *= 1.-.81*table;
      if (home>.5) {
        if (furnishing>.70) {
          float pendant = step(.90,furnishing);
          vec2 bulb = vec2(desk.x-.27-.45*bright,desk.y-.41-.13*privacy-.18*pendant);
          float shadeW = .049+(1.-pendant)*(.012-bulb.y*.45);
          float lampshade = (1.-smoothstep(shadeW-.004,shadeW+.004,abs(bulb.x)))*
            (1.-smoothstep(.036,.044,abs(bulb.y)));
          float support = mix(step(top,desk.y)*step(bulb.y,0.),step(0.,bulb.y),pendant);
          surface += .54*(1.-smoothstep(.04,.21,length(bulb)));
          surface *= 1.-.86*support*(1.-smoothstep(.003,.007,abs(bulb.x)));
          surface = mix(surface,1.21+.53*bright-6.*abs(bulb.x),lampshade);
        }
      } else if (furnishing>.41) {
        float screen = step(.037,desk.y-top)*step(desk.y-top,.137)*step(reach,.126);
        float stand = step(0.,desk.y-top)*step(desk.y-top,.037)*step(reach,.012);
        surface = mix(surface,.045+.16*decor,max(screen,stand));
      }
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
      float hem = clamp(1.23-privacy*1.35,-.05,1.1);
      screened = smoothstep(hem-.006,hem+.006,vertical);
      float slats = cos((vertical-hem)*aperture.y*123.);
      float slatDetail = 1.-smoothstep(.012,.027,footprint.y);
      shade = (.47+.19*bright)*(.83+.17*vertical);
      shade *= 1.+slats*slatDetail*.265*step(.28,decor);
      shade *= .48+.52*smoothstep(.0,.024,abs(vertical-hem));
    }
    float reveal = min(min(horizontal,1.-horizontal),min(vertical,1.-vertical));
    surface = mix(surface,shade,screened)*(.61+.39*smoothstep(.0,.073,reveal));
    intensity = mix(surface,.56,fade);
    ambient *= mix(.29+surface*.58+screened*.81,1.,fade);
    screened *= 1.-fade;
  }
  float lit = mix(occupied,.21,distant*.56);
  float lamp = (.53+bright*1.24+.25*ground)*intensity*lit;
  float clothLight = (.029+.073*intensity)*screened*(1.-lit);
  return vec4(ambient,lamp+clothLight,mix(cool,.72,screened*(1.-lit)),screened);
`

// This arithmetic uses only built-ins shared by both shader languages.
// Adapt the two syntactic differences in local declarations and vector
// constructors, so a lighting or parallax edit always reaches both backends.
export const roomGLSL = /* glsl */ `
vec4 windowRoom(vec2 st, vec2 span, vec4 apertureSize, vec4 plan, float glass,
                vec3 view, vec3 face, float quality) {
  ${body}
}
`
export const roomWGSL = /* wgsl */ `
fn windowRoom(st:vec2f,span:vec2f,apertureSize:vec4f,plan:vec4f,glass:f32,
              view:vec3f,face:vec3f,quality:f32)->vec4f {
  ${body.replace(/\b(float|vec[234]) (\w+) =/g, 'var $2 =').replace(/\bvec([234])\(/g, 'vec$1f(')}
}
`
