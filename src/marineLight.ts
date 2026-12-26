// Integrate the low marine layer along the view ray. The two sample heights
// avoid the hard cutoff of a single midpoint at rooftop level. Work in linear
// light before tone mapping on both renderers, with no additional texture reads.
const gold = 'sun.y > .12 && sun.y < .32 && altitude > 0.'
const layer = /* glsl */ `
  if (!(${gold})) { return vec4(sky,1.-exp(-tau*tau)); }
  float rangeM = max(length(ray),.01);
  float ahead = clamp(dot(ray,sun)/rangeM,0.,1.);
  float lobe = ahead*ahead*ahead*ahead;
  float scatter = lobe*(.58+.42*lobe);
  float lower = 1.-smoothstep(7.,225.,altitude+ray.y*.211325);
  float upper = 1.-smoothstep(7.,225.,altitude+ray.y*.788675);
  float column = .5*(lower+upper);
  float path = clamp(rangeM-18.,0.,3100.)*(1.-smoothstep(375.,1850.,altitude));
  float optical = path*(.000031+.000082*column)*(1.+scatter*.58);
  float opacity = 1.-exp(-tau*tau-optical);
  vec3 cool = sky*vec3(.71,.89,1.086);
  vec3 warm = vec3(.915,.485,.237);
  vec3 air = mix(cool,warm,scatter);
  float boundary = smoothstep(.00032,.0015,density);
  return vec4(mix(air,sky,boundary),opacity);
`

export const goldenAir = gold
  .replaceAll('sun.y', 'lowSun.y')
  .replace('altitude', 'cameraPosition.y')
export const airGLSL = /* glsl */ `
vec4 marineAir(vec3 ray, float altitude, vec3 sun, vec3 sky, float density, float tau) {
  ${layer}
}
`
export const airWGSL = /* wgsl */ `
fn marineAir(ray:vec3f, altitude:f32, sun:vec3f, sky:vec3f, density:f32, tau:f32)->vec4f {
  ${layer.replace(/\b(float|vec3) (\w+) =/g, 'let $2 =').replace(/\bvec([34])\(/g, 'vec$1f(')}
}
`
