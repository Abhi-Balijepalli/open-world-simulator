// Smooth arcs on the unit sphere keep the aurora continuous through a 360°
// bank. Reuse the sky's cloud samples for occlusion, including in the Sound.
const ribbons = /* glsl */ `
  if (aurora > .001 && d.y > .025) {
    float arc = 3.8*d.x+2.35*d.z+.021*t;
    float fold = sin(arc)+.26*sin(2.8*arc-.052*t);
    float lower = .235+.073*fold+.033*(bend.x-.5);
    float y = h-lower;
    float ray = .84+.10*sin(78.*arc+5.*fold)+.06*sin(131.*arc);
    float veil = smoothstep(-.029,.024,y)*exp(-9.*abs(y))*ray;
    float arc2 = y-.118-.066*sin(1.42*arc-.035*t);
    float fringe = exp(-25.*abs(arc2))*(.72+.28*ray);
    float gap = smoothstep(.026,.139,h)*(1.-smoothstep(.46,.92,h))*(1.-.69*bank);
    vec3 glow = mix(vec3(.058,.62,.55),vec3(.4,.22,.72),smoothstep(.004,.183,y));
    vec3 twilight = vec3(.027,.081,.168)+vec3(.37,.108,.08)*exp(-h*12.);
    light = mix(light,light*vec3(.52,.73,.98)+twilight*.38+glow*veil+vec3(.28,.16,.41)*fringe,aurora*gap);
  }
`
export const auroraGLSL = ribbons.replace(/\blight\b/g, 'L').replace(/\bt\b/g, 'time')
export const auroraWGSL = ribbons
  .replace(/\b(float|vec3) (\w+) =/g, 'let $2 =')
  .replace(/\bvec3\(/g, 'vec3f(')
