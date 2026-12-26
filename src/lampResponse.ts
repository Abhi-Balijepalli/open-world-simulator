import { lightCells, lightPitch } from './lampField'

// Shared scalar response. The first component follows the receiver normal,
// the second the half-vector. A finite source caps brightness on close
// flybys. The cutoff leaves no light shining up through the lamp housing.
export const lobe = `
    if (source.w <= 0.) { continue; }
    vec3 delta = source.xyz - point;
    float d2 = dot(delta,delta);
    if (delta.y <= 0. || d2 >= 289.) { continue; }
    vec3 light = delta / sqrt(d2 + .001);
    float cosine = max(0., dot(n,light));
    float cone = smoothstep(.21,.71,light.y)*(1.-smoothstep(144.,289.,d2));
    float energy = cone*78./(d2+12.);
    vec3 bisector = view + light;
    float highlight = clamp(dot(n,bisector)/sqrt(dot(bisector,bisector)+.0001),0.,1.);
    float sheen = pow(highlight, 15. + 156.*gloss*gloss);
    result += vec2(cosine, sheen * smoothstep(0.,.24,cosine)) * energy;
`

export const localLighting = `
uniform highp sampler2D lampPositions;
uniform vec2 lampOrigin;
vec2 lampResponse(vec3 point, vec3 n, float gloss){
  vec3 eye=cameraPosition-point;
  float depth=length(eye);
  if(hazeQuality<.5 || depth>=108.)return vec2(0.);
  vec3 view=eye/max(.001,depth);
  ivec2 cell=ivec2((point.xz-lampOrigin)/${lightPitch}.+${lightCells / 2}.);
  vec2 result=vec2(0.);
  for(int slot=0;slot<2;slot++){
    vec4 source=texelFetch(lampPositions,ivec2(cell.x*2+slot,cell.y),0);
    ${lobe}
  }
  return result*(1.-smoothstep(76.,108.,depth))*lampPower;
}
`
