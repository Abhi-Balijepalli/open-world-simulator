// Distant DEM tiles sit above most of the marine layer. A flat FogExp2
// makes Rainier disappear into the same color as sea-level terrain.
// Fade from the city fog to a thinner column over the higher ridgelines.
const light = /* glsl */ `
  float path = max(0.,depth)*density;
  float slope = smoothstep(175.,2590.,height);
  float snow = smoothstep(1300.,2350.,height);
  float clear = 1.-smoothstep(.10,.39,cloud);
  float highSun = smoothstep(.08,.25,sunY);
  float illuminated = clear*highSun;
  float thinning = min(1.,density*6500.);
  float distant = smoothstep(3400.,15800.,depth);
  float marine = .72+.14*smoothstep(13500.,43000.,depth)-.35*slope+.46*cloud;
  float opacity = clamp(mix(1.-exp(-path*.76),marine*thinning,distant),0.,1.);
  vec3 air = haze*mix(vec3(.73,.79,.96),vec3(.72,.87,1.13),slope);
  vec3 ridge = surface+snow*illuminated*vec3(.4,.239,.138);
  return mix(ridge,mix(haze,air,clear*distant),opacity);
`

export const ridgeGLSL = /* glsl */ `
vec3 ridgeColor(vec3 surface, vec3 haze, float depth, float height, float density, float cloud, float sunY) {
  ${light}
}
`
export const ridgeWGSL = /* wgsl */ `
fn ridgeColor(surface:vec3f, haze:vec3f, depth:f32, height:f32, density:f32, cloud:f32, sunY:f32)->vec3f {
  ${light.replace(/\b(float|vec3) (\w+) =/g, 'let $2 =').replace(/\bvec3\(/g, 'vec3f(')}
}
`
