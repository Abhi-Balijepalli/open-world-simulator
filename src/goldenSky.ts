// A higher sun leaves the long path through the warmest air at the
// horizon. Share radiance between the visible sky and its water reflection.
const golden = /* glsl */ `
  if (solar.y > .10) {
    float afternoon = smoothstep(.107,.51,solar.y);
    float ahead = pow(west,3.);
    float evening = 1.-smoothstep(.23,.44,solar.y);
    float back = evening*(1.-ahead);
    float horizonPath = exp(-h*8.5);
    vec3 zenith = mix(vec3(.012,.066,.224),vec3(.048,.236,.574),afternoon);
    vec3 clearSky = mix(zenith,vec3(.34,.51,.88),exp(-h*4.7))*mix(vec3(1.),vec3(.67,.86,1.04),back);
    vec3 peach = mix(vec3(1.22,.34,.062),vec3(1.3,.948,.64),afternoon);
    vec3 gold = mix(vec3(1.,.493,.18),vec3(1.,.828,.615),afternoon);
    vec3 airLight = mix(clearSky,peach,horizonPath*(.22+.745*ahead));
    float ice = smoothstep(.13,1.6,lum);
    float fieldDensity = .49*marine+.36*wool+.15*ice-.067*ahead-.022*back;
    float coverage = smoothstep(.401,.598,fieldDensity)*smoothstep(.01,.15,h);
    float crest = smoothstep(.436,.732,wool+.09*ice);
    vec3 shadeBase = mix(vec3(.086,.103,.209),vec3(.28,.319,.492),ice)*(1.-.41*evening);
    vec3 bright = mix(vec3(1.07,.712,.558),peach*(1.16+.25*ahead),.1+.9*ahead);
    float lining = exp(-abs(fieldDensity-.481)*23.)*smoothstep(.19,.72,ice);
    vec3 cloudLight = mix(shadeBase,bright,.21+.46*crest+.21*ice-.125*back)+gold*lining*(.31+1.24*ahead);
    vec3 rose = vec3(.176,.042,.018)*exp(-14.*abs(h-.115))*(1.-west);
    vec3 scatter = rose+mix(airLight,cloudLight,coverage*.96)+gold*(.27*pow(sun,11.)+.394*pow(sun,87.));
    float glare = (1.-.65*coverage)*(1.-storm);
    float core = smoothstep(.999973,.999995,sun);
    vec3 color = scatter+gold*glare*(1.15*pow(sun,218.)+2.7*pow(sun,2530.)+34.*core);
    vec3 marineSky = mix(color,haze,storm*(1.-smoothstep(.06,.52,h)));
    vec3 daylightSky = mix(mix(haze,peach,.92*ahead),marineSky,smoothstep(-.026,.078,h));
    return mix(daylightSky,vec3(.009,.021,.067),clamp(altitude/18000.,0.,1.)*(.44+.54*smoothstep(.02,.45,h)));
  }
`
export const goldenGLSL = golden
  .replace(/\bhaze\b/g, 'horizon')
  .replace(/\baltitude\b/g, 'cameraPosition.y')
export const goldenWGSL = golden
  .replace(/\b(float|vec3) (\w+) =/g, 'let $2 =')
  .replace(/\bvec3\(/g, 'vec3f(')
