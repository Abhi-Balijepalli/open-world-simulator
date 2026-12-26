// The nearby reflection pass can read the roof atlas and the sky HDR.
// Past its range the towers still need to reflect the horizon. Keep the
// low western light directional and let the cool cloud deck show on other
// faces. All calculations are in scene-linear space, before tone mapping.
const reflection = /* glsl */ `
  if (pane < .01) { return vec3(0.); }
  float rangeM = length(view);
  if (rangeM < 60.) { return vec3(0.); }
  float farSky = smoothstep(840.,1820.,rangeM);
  float exposed = smoothstep(12.,106.,height)*smoothstep(.2,1.,transmission);
  float clear = 1.-smoothstep(0.,.48,mist);
  vec3 incident = view/max(rangeM,.001);
  vec3 ray = reflect(incident,face);
  float cosine = clamp(-dot(incident,face),0.,1.);
  float incidence = 1.-cosine;
  float fresnel = .145+.53*incidence*incidence*incidence*incidence*incidence;
  float skyline = smoothstep(-.145,.066,ray.y);
  float west = max(0.,dot(ray,sun));
  float facing = max(0.,dot(face,sun));
  float horizon = 1.-smoothstep(.015,.26,abs(ray.y-sun.y));
  vec3 upper = mix(vec3(.107,.27,.53),vec3(.32,.49,.58),horizon);
  float day = smoothstep(.07,.44,sun.y);
  vec3 highlight = mix(vec3(1.48,.66,.29),vec3(1.54,1.17,.872),day);
  vec3 band = mix(upper,highlight,smoothstep(.68,1.,west)*horizon*clear*exposed);
  vec3 sky = mix(vec3(.062,.095,.139),band,skyline);
  // A narrow, view-dependent reflection of the solar disk. Its shoulder
  // catches the sun in banks of windows, never on the reverse face.
  float disk = smoothstep(.9962,.99992,west);
  float flare = smoothstep(.942,.9998,west);
  vec3 solar = mix(vec3(1.,.59,.195),vec3(1.,.84,.623),day)*(disk*3.9+flare*flare*.72);
  float visible = clear*exposed*smoothstep(.05,.8,facing);
  float daylight = smoothstep(60.,215.,rangeM);
  vec3 edge = vec3(.09,.037,.019)*facing*facing;
  return pane*(fresnel*farSky*sky + daylight*visible*(solar+edge));
`

export const eveningGLSL = /* glsl */ `
vec3 eveningGlass(vec3 view, vec3 face, vec3 sun, float height, float mist, float pane, float transmission){
  ${reflection}
}
`
export const eveningWGSL = /* wgsl */ `
fn eveningGlass(view:vec3f, face:vec3f, sun:vec3f, height:f32, mist:f32, pane:f32, transmission:f32)->vec3f {
  ${reflection.replace(/\b(float|vec3) (\w+) =/g, 'let $2 =').replace(/\bvec3\(/g, 'vec3f(')}
}
`
