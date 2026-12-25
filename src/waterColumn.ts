import * as T from 'three'
import { random } from './world.ts'

// A periodic wave spectrum. Store two slopes, the longer swell and a
// low-frequency light field. All four channels filter together at grazing angles.
export function swell() {
  const n = 256
  const pixels = new Uint8ClampedArray(n * n * 4)
  const field = new Float32Array(pixels.length)
  const rand = random(943)
  const sinus = Float32Array.from({ length: n }, (_, i) => Math.sin((i * Math.PI * 2) / n))
  for (let j = 0; j < 65; j++) {
    const scale = 2 ** (1 + j * 0.078)
    const angle = rand() * Math.PI
    const a = Math.round(scale * Math.cos(angle))
    const b = Math.round(scale * Math.sin(angle) * 1.55)
    const phase = Math.floor(rand() * n)
    const f = 22 / (Math.hypot(a, b) * scale ** 0.14)
    for (let y = 0, k = 0; y < n; y++) {
      for (let x = 0; x < n; x++, k += 4) {
        const term = sinus[(phase + a * x + b * y) & 255]
        field[k] += term * a * f
        field[k + 1] += term * b * f
        if (j < 26) field[k + 2] += term * 14
        if (j < 12) field[k + 3] += term * 20
      }
    }
  }
  for (let i = 0; i < field.length; i++) pixels[i] = 127.5 + field[i]
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// Shared with nativeColumn. Work in metres and linear light. Intersect the
// water plane in world space so the refraction does not rotate with the head.
export const columnLight = /* glsl */ `
  vec3 ray = normalize(point-eye);
  float h = max(.08, -eye.y);
  float t = weather.x;
  float len = h / max(.025, ray.y);
  float lod = clamp(log2(max(1., len*.22)), 0., 6.);
  vec2 st = (eye.xz + ray.xz*len) * .094;
  vec2 longWave = textureLod(waves, st*.41 + vec2(-.021,.013)*t, lod).ba - .5;
  vec2 shortWave = textureLod(waves, st + longWave*.031 + vec2(.014,.042)*t, lod).rg - .5;
  vec2 chop = textureLod(waves, st.yx*2.73 - vec2(.062,.022)*t, lod+.5).rg - .5;
  vec2 grad = longWave*.32 + shortWave*.44 + chop*.225;
  vec3 normal = normalize(vec3(grad.x, 1., grad.y));

  // At the critical angle the sky gives way to total internal reflection.
  // The refracted panorama is the same sunset that appears above the Sound.
  float c = max(.0, dot(ray,normal));
  float k = 1.-1.333*1.333*(1.-c*c);
  vec3 outside = ray*1.333 - normal*(1.333*c - sqrt(max(.0,k)));
  float up = clamp(outside.y,0.,1.);
  float az = atan(outside.z,outside.x)-atan(solar.z,solar.x);
  vec2 uv = vec2(.609375 + az*.15915494, .5+asin(up)*.31830989);
  vec3 hdr = textureLod(sky,uv,0.).rgb;
  float brightness = clamp(dot(hdr,vec3(.3,.56,.14)),.02,3.);
  float sun = max(.0,dot(outside,solar));
  float fair = 1.-weather.y;
  vec3 cloud = (vec3(.15,.34,.45)+min(hdr,vec3(2.))*.55)*(.6+.54*brightness);
  vec3 glow = vec3(1.,.77,.37)*(pow(sun,18.)*.92 + pow(sun,275.)*5.6)*fair;
  float windowLight = smoothstep(-.055,.075,k)*(.47+.53*smoothstep(.0,.37,k));
  vec3 transmitted = (cloud+glow)*windowLight*(.64+.62*fair);
  float flash = smoothstep(.07,.18,grad.y+.54*grad.x);
  vec3 mirror = water*(.45+.45*flash+.76*max(.0,ray.y)+1.06*longWave.y);
  vec3 attenuation = exp(-len*vec3(.169,.069,.084))*smoothstep(.03,.23,ray.y);
  vec3 scatter = water*(.28+.72*smoothstep(-.93,-.29,ray.y)+1.25*max(.0,ray.y));
  vec3 surface = mix(scatter,transmitted+mirror,attenuation);

  // Sum light shafts along the line of sight. Sample the incident beam at
  // its origin on the wave field, with a shorter path when looking upward.
  vec2 slope = solar.xz * 1.12;
  vec2 start = (eye.xz + slope*h)*.032;
  vec2 span = (ray.xz - slope*ray.y)*min(26.,len)*.032;
  float sum = 0.;
  for (int i=0; i<8; i++) {
    float u = (float(i)+.5)*.125;
    vec2 q = start + span*u;
    vec4 field = textureLod(waves,q+vec2(.004,-.006)*t,2.);
    float focus = field.a*.65+field.b*.35;
    sum += (smoothstep(.45,.86,focus)-.25)*(.84+.32*u);
  }
  float facing = max(.0,dot(ray,normalize(vec3(slope.x,1.,slope.y))));
  float power = (.19+.31*smoothstep(-.36,.69,ray.y)+.6*facing)*smoothstep(.1,6.,len);
  // Narrow ribbons of forward scattering between the broad shafts.
  // Parallel rays meet at the apparent underwater position of the sun.
  vec2 axis = span / max(.0001,length(span));
  vec2 fan = axis*vec2(1.47,1.22) + start*.16;
  vec4 filaments = textureLod(waves,fan+vec2(-.009,.006)*t,1.3);
  float streak = smoothstep(.42,.87,filaments.a*.7+filaments.b*.3);
  float rim = smoothstep(-.27,.55,ray.y)*smoothstep(.0,.04,length(span));
  vec3 shafts = water*vec3(2.7,1.33,1.06)*(sum*.24 + (.11+streak*.94)*rim)*power*fair;
  return max(vec3(.0001),surface+shafts);
`

export type Column = (
  waves: T.Texture,
  weather: T.Vector2,
  water: T.Color,
  solar: T.Vector3,
  sky: () => T.Texture,
) => T.Material

export const column: Column = (waves, weather, water, solar, sky) => {
  return new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      waves: { value: waves },
      water: { value: water },
      solar: { value: solar },
      weather: { value: weather },
      sky: {
        get value() {
          return sky()
        },
      },
    },
    vertexShader: `varying vec3 point;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `varying vec3 point;
      uniform sampler2D waves,sky;
      uniform vec2 weather;
      uniform vec3 solar,water;
      vec3 waterLight(vec3 eye){
        ${columnLight}
      }
      void main(){
        gl_FragColor=vec4(waterLight(cameraPosition),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}
